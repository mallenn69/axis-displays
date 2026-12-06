import {requestIP,parseIP} from './network.mjs';
import {readFunnel,saveFunnelConversion} from './funnel.mjs';
import { buildMetaEvent, sendMetaEvent } from './meta.mjs';
import { readAttribution, readBooking, notificationPayload } from './booking.mjs';
import { createClient } from 'npm:@supabase/supabase-js@2';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const allowed=new Set(['https://axisledwalls.com','https://www.axisledwalls.com']);
const MAX=8*1024*1024;
const roles=['owner','admin','sales','viewer'];
function hookUrl(value:string){const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='hooks.zapier.com'||u.port||u.username||u.password||u.search||u.hash||!/^\/hooks\/catch\/\d+\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))throw new Error('Use a valid HTTPS Zapier Catch Hook URL.');return u.href;}
function text(data:FormData,key:string,min:number,max:number){const value=data.get(key);if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw new Error(`Invalid ${key}.`);return value.trim();}
async function settings(role:string){const {data,error}=await db.from('axis_crm_settings').select('*').eq('id',true).single();if(error)throw error;return {enabled:data.enabled,configured:!!data.webhook_url,destination:data.webhook_url?'hooks.zapier.com':null,role};}
async function deliver(id:string){
 const {data:cfg,error:cfgError}=await db.from('axis_crm_settings').select('*').eq('id',true).single();if(cfgError||!cfg?.webhook_url)return {message:'Connect Zapier first.',sent:false};
 const {error:queueError}=await db.from('axis_crm_deliveries').upsert({lead_id:id},{onConflict:'lead_id',ignoreDuplicates:true});if(queueError)throw queueError;
 const {data:claimed,error:claimError}=await db.rpc('axis_claim_delivery',{target:id});if(claimError)throw claimError;const event=claimed?.[0];if(!event)return {message:'Already sent or currently sending.',sent:false};
 const {data:lead,error}=await db.from('church_leads').select('*').eq('id',id).single();
 try {
  if(error||!lead)throw new Error('Lead unavailable');
  const response=await fetch(hookUrl(cfg.webhook_url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','Idempotency-Key':event.event_id},body:JSON.stringify({event:'lead.created',event_id:event.event_id,lead_id:lead.id,created_at:lead.created_at,...notificationPayload({name:lead.name,phone:lead.phone,email:lead.email,state:lead.state,church_name:lead.church_name,description:lead.description,source:lead.source,has_photo:!!lead.photo_path},lead.attribution??{},lead.booking_stage,lead.booking_details)})});
  if(!response.ok)throw new Error(`Webhook returned ${response.status}`);
  const {error:saveError}=await db.from('axis_crm_deliveries').update({status:'delivered',delivered_at:new Date().toISOString(),last_error:null}).eq('lead_id',id);if(saveError)throw saveError;
  return {message:'Accepted by Zapier. Check the Zap task history for CRM delivery.',sent:true};
 } catch {
  await db.from('axis_crm_deliveries').update({status:'failed',last_error:'Delivery was not confirmed. Check Zapier, then retry using the same event ID.'}).eq('lead_id',id);
  return {message:'Delivery was not confirmed. The lead is saved. You can retry from the inbox.',sent:false};
 }
}
async function notifyRecord(table:'church_leads'|'axis_book_events',id:string){
 const {data:cfg}=await db.from('axis_crm_settings').select('email_webhook_url').eq('id',true).single();if(!cfg?.email_webhook_url)return;
 const key=table==='church_leads'?'id':'event_id';
 const {data:record}=await db.from(table).update({email_notification_status:'sending'}).eq(key,id).in('email_notification_status',['pending','failed']).select('*').maybeSingle();if(!record)return;
 let status='failed';try{
  const lead=table==='church_leads'?record:record.lead_payload;
  const payload=notificationPayload(lead,record.attribution??{},record.booking_stage||record.event_name,record.booking_details);
  const response=await fetch(hookUrl(cfg.email_webhook_url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','Idempotency-Key':'email-'+id},body:JSON.stringify({event:'lead.notification',event_id:'email-'+id,created_at:record.created_at,...payload})});status=response.ok?'delivered':'failed';
 }catch{/* Log only status, never webhook URL or lead details. */}
 await db.from(table).update({email_notification_status:status}).eq(key,id);
 console.info('axis_email_delivery',JSON.stringify({record_id:id,status}));
}
async function dispatchBooking(eventId:string){
 const notify=notifyRecord('axis_book_events',eventId).catch(()=>console.warn('axis_email_delivery_failed'));
 EdgeRuntime.waitUntil(notify);
 const {data:claimed}=await db.from('axis_book_events').update({meta_status:'sending'}).eq('event_id',eventId).in('meta_status',['pending','failed','not_configured']).select('*').maybeSingle();
 if(claimed){
  const result=await sendMetaEvent(claimed.meta_payload,Deno.env.get('META_CAPI_TOKEN')||Deno.env.get('META_CONVERSIONS_ACCESS_TOKEN'),Deno.env.get('META_TEST_EVENT_CODE'));
  const status=['accepted','skipped','not_configured'].includes(result.status)?result.status:'failed';
  const {error}=await db.from('axis_book_events').update({meta_status:status,meta_result:result}).eq('event_id',eventId);
  console.info('axis_meta_delivery',JSON.stringify({event_id:eventId,event_name:claimed.event_name,...result,persisted:!error}));
 }
 const {data:contact}=await db.from('axis_book_events').update({crm_status:'sending'}).eq('event_id',eventId).eq('event_name','Lead').in('crm_status',['pending','failed']).select('*').maybeSingle();
 if(contact){
  const {data:cfg}=await db.from('axis_crm_settings').select('*').eq('id',true).single();let status='skipped';
  if(cfg?.enabled&&cfg.webhook_url){try{
   const response=await fetch(hookUrl(cfg.webhook_url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','Idempotency-Key':contact.event_id},body:JSON.stringify({event:'lead.created',event_id:contact.event_id,lead_id:contact.submission_id,created_at:contact.created_at,...notificationPayload(contact.lead_payload,contact.attribution,'Lead',contact.booking_details)})});status=response.ok?'delivered':'failed';
  }catch{status='failed'}}
  await db.from('axis_book_events').update({crm_status:status}).eq('event_id',eventId);
 }
}
async function queueBooking(data:FormData,req:Request,booking:any,lead:any,attribution:any){
 const event=await buildMetaEvent(data,req,booking,lead,attribution);
 const {error}=await db.from('axis_book_events').upsert({event_id:booking.event_id,submission_id:lead.submission_id,event_name:booking.stage,lead_payload:lead,attribution,booking_details:booking.details,meta_payload:event,meta_status:event?'pending':'skipped',crm_status:booking.stage==='Lead'?'pending':'skipped',email_notification_status:booking.stage==='Lead'?'pending':'skipped'},{onConflict:'event_id',ignoreDuplicates:true});
 if(error)throw error;
 await saveFunnelConversion(db,data,booking.stage,lead.submission_id);
 if(data.get('funnel_measurement')==='allowed')await saveNetwork(req,lead.submission_id);
 EdgeRuntime.waitUntil(dispatchBooking(booking.event_id).catch(()=>console.warn('axis_booking_delivery_failed')));
}
async function saveNetwork(req:Request,sessionId:string){
 const ip=requestIP(req);if(!ip||req.headers.get('sec-gpc')==='1')return;
 try{const {error}=await db.rpc('axis_record_booking_network',{target:sessionId,address:ip});if(error)console.warn('axis_network_capture_failed');}catch{console.warn('axis_network_capture_failed')}
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin');const cors={'Access-Control-Allow-Origin':origin&&allowed.has(origin)?origin:'https://axisledwalls.com','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PATCH, PUT, OPTIONS','Vary':'Origin'};
 const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(origin&&!allowed.has(origin))return json({error:'Origin not allowed.'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 const parts=new URL(req.url).pathname.split('/axis-leads')[1]?.split('/').filter(Boolean)??[];
 try {
 if(parts[0]==='funnel'&&req.method==='POST'){
  if(!origin||!allowed.has(origin))return json({error:'Origin not allowed.'},403);
  if(Number(req.headers.get('content-length'))>8192)return json({error:'Event too large.'},413);
  const reader=req.body?.getReader();if(!reader)return json({error:'Missing event.'},400);let raw='';const decoder=new TextDecoder();let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return json({error:'Event too large.'},413)}raw+=decoder.decode(value,{stream:true});}
  let event;try{event=readFunnel(JSON.parse(raw+decoder.decode()))}catch{return json({error:'Invalid funnel event.'},400)}
  const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('funnel:'+ip+Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')));
  const key=Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('');
  const {data:ok,error}=await db.rpc('axis_record_booking_funnel',{record:event,key_hash:key});if(error)throw error;
  if(ok)await saveNetwork(req,event.session_id);
  return json({success:!!ok},ok?200:429);
 }
 if(!parts.length&&req.method==='POST'){
  if(Number(req.headers.get('content-length'))>MAX+32768)return json({error:'Upload too large.'},413);
  // Bound streamed request before parsing multipart data.
  const reader=req.body?.getReader();if(!reader)return json({error:'Missing request.'},400);const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX+32768){await reader.cancel();return json({error:'Upload too large.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let off=0;for(const chunk of chunks){bytes.set(chunk,off);off+=chunk.length;}
  const data=await new Response(bytes,{headers:{'Content-Type':req.headers.get('content-type')??''}}).formData();
  if(data.get('website'))return json({success:true});
  const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()??'unknown';
  const hashed=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip+Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')));const key=Array.from(new Uint8Array(hashed)).map(x=>x.toString(16).padStart(2,'0')).join('');
  const {data:rate,error:rateError}=await db.rpc('axis_check_intake',{key_hash:key});if(rateError)throw rateError;if(!rate)return json({error:'Too many attempts. Please try again later.'},429);
  const submission_id=text(data,'submission_id',36,36);if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(submission_id))return json({error:'Invalid request ID.'},400);
  const attribution=readAttribution(data);const booking=readBooking(data,submission_id);
  const lead={submission_id,name:text(data,'name',1,100),phone:text(data,'phone',7,40),email:text(data,'email',booking?0:3,254),church_name:text(data,'church_name',1,150),state:text(data,'state',2,100),description:text(data,'description',1,3000),source:data.get('inquiry_type')==='rental'?'rental':'facebook'};
  if(((!booking||lead.email)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email))||lead.phone.replace(/\D/g,'').length<7)return json({error:'Check your email and phone number.'},400);
  if(booking&&(!/^1?\d{10}$/.test(lead.phone.replace(/\D/g,''))))return json({error:'Invalid booking phone.'},400);
  if(booking?.stage==='Lead'){await queueBooking(data,req,booking,lead,attribution);return json({success:true,event_id:booking.event_id});}
  const {data:existing,error:existingError}=await db.from('church_leads').select('id').eq('submission_id',submission_id).maybeSingle();if(existingError)throw existingError;if(existing){if(booking)await queueBooking(data,req,booking,lead,attribution);return json({success:true,...(booking?{event_id:booking.event_id,custom_data:booking.custom_data}:{})});}
  const photo=data.get('photo');let photo_path:string|null=null;
  if(photo instanceof File&&photo.size){
   if(photo.size>MAX)return json({error:'Photo must be smaller than 8 MB.'},400);
   const b=new Uint8Array(await photo.arrayBuffer());
   const type=b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71?'image/png':new TextDecoder().decode(b.slice(0,4))==='RIFF'&&new TextDecoder().decode(b.slice(8,12))==='WEBP'?'image/webp':null;
   if(!type||type!==photo.type)return json({error:'Please choose a JPG, PNG or WebP photo.'},400);
   photo_path=`${crypto.randomUUID()}.${type.split('/')[1]}`;
   const {error}=await db.storage.from('sanctuary-photos').upload(photo_path,b,{contentType:type,upsert:false});if(error)throw error;
  }
  const {data:saved,error}=await db.from('church_leads').insert({...lead,photo_path,attribution,...(booking?{booking_stage:booking.stage,booking_details:booking.details}:{})}).select('id').single();
  if(error){if(photo_path)await db.storage.from('sanctuary-photos').remove([photo_path]);if(error.code==='23505'){if(booking)await queueBooking(data,req,booking,lead,attribution);return json({success:true,...(booking?{custom_data:booking.custom_data}:{})});}throw error;}
  EdgeRuntime.waitUntil(notifyRecord('church_leads',saved.id).catch(()=>console.warn('axis_email_delivery_failed')));
  if(booking)await queueBooking(data,req,booking,lead,attribution);
  // A failed webhook never prevents a saved lead from appearing in the inbox.
  const {data:cfg}=await db.from('axis_crm_settings').select('enabled').eq('id',true).single();
  if(cfg?.enabled){await db.from('axis_crm_deliveries').upsert({lead_id:saved.id},{onConflict:'lead_id',ignoreDuplicates:true});try{await deliver(saved.id);}catch{/* retry is available in admin */}}
  return json({success:true,...(booking?{event_id:booking.event_id,custom_data:booking.custom_data}:{})});
 }
 const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)return json({error:'Sign in required.'},401);
 const {data:user,error:authError}=await db.auth.getUser(token);if(authError||!user.user)return json({error:'Sign in required.'},401);
 const {data:member,error:memberError}=await db.from('axis_staff_members').select('role').eq('user_id',user.user.id).maybeSingle();if(memberError||!member||!roles.includes(member.role))return json({error:'Your account has not been granted workspace access.'},403);
 const role=member.role;const edit=role!=='viewer';const owner=['owner','admin'].includes(role);
 if(parts[0]==='internal-networks'&&req.method==='POST'){
  if(!owner)return json({error:'Owner or admin access required.'},403);
  const body=await req.json();
  if(!['add','add_current','remove'].includes(body.action))return json({error:'Invalid action.'},400);
  const ip=body.action==='add_current'?requestIP(req):parseIP(body.ip);
  if(!ip)return json({error:'Invalid IP address. Use one public IPv4 or IPv6 address, without a port or range.'},400);
  if(body.action==='remove'){
   const {error}=await db.from('axis_internal_networks').delete().eq('ip',ip);if(error)throw error;
  }else{
   const label=body.action==='add_current'?'My network':String(body.label||'Testing bot').trim();
   if(!label||label.length>100)return json({error:'Invalid label.'},400);
   const {error}=await db.from('axis_internal_networks').upsert({ip,label},{onConflict:'ip'});if(error)throw error;
  }
  return json({success:true});
 }
 if(parts[0]==='funnel'&&req.method==='GET'){
  const p=new URL(req.url).searchParams;const days=Number(p.get('days')||30);
  if(![7,30,90].includes(days))return json({error:'Invalid date range.'},400);
  const {data,error}=await db.rpc('axis_booking_funnel_summary',{range_days:days,device_filter:p.get('device')||'all',source_filter:p.get('source')||'all',include_internal:p.get('include_internal')==='true'});if(error)throw error;
  const {data:partials,error:partialError}=await db.rpc('axis_booking_partials',{range_days:days,device_filter:p.get('device')||'all',source_filter:p.get('source')||'all',include_internal:p.get('include_internal')==='true'});if(partialError)throw partialError;
  const networks=owner?await db.from('axis_internal_networks').select('ip,label').order('created_at'):null;
  if(networks?.error)throw networks.error;
  return json({...data,partials,can_manage_internal:owner,current_ip:owner?requestIP(req):null,internal_networks:networks?.data||[]});
 }
 if(parts[0]==='admin'&&req.method==='GET'){
  const {data,error}=await db.from('church_leads').select('*,axis_crm_deliveries(status,attempts,delivered_at,last_error)').order('created_at',{ascending:false}).limit(500);if(error)throw error;
  return json({leads:data.map(({axis_crm_deliveries,...lead})=>({...lead,delivery:axis_crm_deliveries})),settings:await settings(role)});
 }
 if(parts[0]==='photo'&&req.method==='GET'){
  const {data,error}=await db.from('church_leads').select('photo_path').eq('id',parts[1]).single();if(error||!data.photo_path)return json({error:'Photo not found.'},404);
  const signed=await db.storage.from('sanctuary-photos').createSignedUrl(data.photo_path,300);if(signed.error)throw signed.error;return json({url:signed.data.signedUrl});
 }
 if(parts[0]==='lead'&&req.method==='PATCH'){
  if(!edit)return json({error:'Read-only access.'},403);
  const body=await req.json();const patch:Record<string,unknown>={updated_at:new Date().toISOString()};
  if(body.status!==undefined){if(!['new','contacted','qualified','closed'].includes(body.status))return json({error:'Invalid status.'},400);patch.status=body.status;}
  if(body.notes!==undefined){if(typeof body.notes!=='string'||body.notes.length>5000)return json({error:'Notes are too long.'},400);patch.notes=body.notes;}
  if(typeof body.updated_at!=='string')return json({error:'Reload this lead before editing.'},400);
  const {data,error}=await db.from('church_leads').update(patch).eq('id',parts[1]).eq('updated_at',body.updated_at).select().maybeSingle();if(error)throw error;if(!data)return json({error:'This lead changed. Refresh the inbox before saving.'},409);return json(data);
 }
 if(parts[0]==='settings'&&req.method==='PUT'){
  if(!owner)return json({error:'Owner or admin access required.'},403);const body=await req.json();if(typeof body.enabled!=='boolean')return json({error:'Invalid setting.'},400);
  let url:string|undefined;if(body.url!==undefined)url=hookUrl(body.url);
  const prior=await settings(role);if(body.enabled&&!url&&!prior.configured)return json({error:'Add a Zapier Catch Hook first.'},400);
  const {error}=await db.from('axis_crm_settings').update({enabled:body.enabled,...(url?{webhook_url:url}:{}),updated_at:new Date().toISOString()}).eq('id',true);if(error)throw error;return json(await settings(role));
 }
 if(parts[0]==='sync'&&req.method==='POST'){if(!edit)return json({error:'Read-only access.'},403);return json(await deliver(parts[1]));}
 if(parts[0]==='test'&&req.method==='POST'){
  if(!owner)return json({error:'Owner or admin access required.'},403);const {data}=await db.from('axis_crm_settings').select('webhook_url').eq('id',true).single();if(!data?.webhook_url)return json({error:'Save a connection first.'},400);
  const response=await fetch(hookUrl(data.webhook_url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'lead.created',test:true,event_id:crypto.randomUUID(),lead_id:crypto.randomUUID(),created_at:new Date().toISOString(),name:'Sample contact',phone:'202-555-0100',email:'sample@example.com',church_name:'Sample church',state:'Arizona',description:'Test event from Axis Displays. This is not a real lead.',source:'facebook',has_photo:false})});if(!response.ok)return json({error:'Zapier did not accept the test.'},502);return json({success:true});
 }
 return json({error:'Not found.'},404);
 }catch(e){const msg=e instanceof Error?e.message:'';const safe=/^(Invalid |Use a valid)/.test(msg);return json({error:safe?msg:'Unable to complete the request. Please try again.'},safe?400:500);}
});

// Server-only: secrets are supplied by the Edge Function runtime, never the client.
const endpoint='https://graph.facebook.com/v21.0/1135493235533163/events';
export async function sha256(value){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')}
export async function buildMetaEvent(data,req,booking,lead,attribution,time=Math.floor(Date.now()/1000)){
 if(!booking||data.get('meta_measurement')!=='allowed'||req.headers.get('sec-gpc')==='1')return null;
 if(!['https://axisledwalls.com','https://www.axisledwalls.com'].includes(req.headers.get('origin')))return null;
 const user_data={};
 const values={em:lead.email.trim().toLowerCase(),ph:lead.phone.replace(/\D/g,''),fn:lead.name.trim().toLowerCase().split(/\s+/)[0].replace(/[^\p{L}\p{N}]/gu,''),country:'us'};
 if(values.ph.length===10)values.ph='1'+values.ph;
 if(booking.details.city&&booking.details.city!=='Outside the Valley')values.st='az';
 if(booking.details.city&&!['Other Valley city','Outside the Valley'].includes(booking.details.city))values.ct=booking.details.city.toLowerCase().replace(/[^a-z]/g,'');
 for(const [key,value] of Object.entries(values)){if(value)user_data[key]=[await sha256(value)]}
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();if(ip&&ip.length<=45&&/^[\da-f:.]+$/i.test(ip))user_data.client_ip_address=ip;
 const ua=req.headers.get('user-agent');if(ua)user_data.client_user_agent=ua.slice(0,1024);
 for(const key of ['fbp','fbc']){const value=data.get('meta_'+key);if(typeof value==='string'&&value.length<=550&&/^fb\.\d+\.\d+\.[A-Za-z0-9_-]+$/.test(value))user_data[key]=value}
 if(!user_data.fbc&&/^[A-Za-z0-9_-]{1,500}$/.test(attribution.fbclid||'')&&attribution.captured_at)user_data.fbc=`fb.1.${attribution.captured_at}.${attribution.fbclid}`;
 let url='https://axisledwalls.com/book/';try{const page=new URL(String(data.get('event_source_url')));if(['https://axisledwalls.com','https://www.axisledwalls.com'].includes(page.origin)&&/^\/book\/?$/.test(page.pathname))url=page.origin+page.pathname}catch{}
 return {event_name:booking.stage,event_id:booking.event_id,event_time:time,action_source:'website',event_source_url:url,user_data,...(booking.stage==='Schedule'?{custom_data:booking.custom_data}:{})};
}
export async function sendMetaEvent(event,token,testCode,request=fetch){
 if(!event)return {status:'skipped'};if(!token)return {status:'not_configured'};
 const body=JSON.stringify({data:[event],...(testCode?{test_event_code:testCode}:{})});let failure={status:'failed'};
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await request(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body});
   const result=await response.json();
   if(response.ok&&result.events_received===1)return {status:'accepted',http_status:response.status,events_received:1,attempts:attempt+1};
   // Allowlist diagnostic fields. No raw response text, request body or token in logs.
   failure={status:'rejected',http_status:response.status,error_code:Number(result.error?.code)||0,error_subcode:Number(result.error?.error_subcode)||0,attempts:attempt+1};
   if(response.status<500&&response.status!==429&&!result.error?.is_transient)return failure;
  }catch{failure={status:'failed',reason:'network_or_invalid_response',attempts:attempt+1}}
  if(attempt<2)await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
 }
 return failure;
}

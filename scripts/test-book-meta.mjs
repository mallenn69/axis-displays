import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {buildMetaEvent,sendMetaEvent} from '../supabase/functions/axis-leads/meta.mjs';
import {readBooking,readAttribution,notificationPayload} from '../supabase/functions/axis-leads/booking.mjs';
import {packages,price} from '../public/book/pricing.mjs';
const id='7d508147-cedc-4052-a660-15d5d1fae240';
const lead={name:'  Jane Doe ',email:' TEST@Example.com ',phone:'(602) 555-0100',description:'Private notes'};
const details={date:'2026-12-20',days:1,event_type:'Wedding',guests:'medium',city:'Scottsdale',setting:'Indoor',power:'',package:'Medium',tech:true,venue:'Test',notes:'Private'};
const data=new FormData();
for(const [k,v] of Object.entries({meta_measurement:'allowed',form_page:'book',inquiry_type:'rental',booking_stage:'Schedule',event_id:id+'Schedule',booking_details:JSON.stringify(details),attribution:JSON.stringify({utm_source:'facebook',ad:'holiday',fbclid:'ABC123',captured_at:1700000000000}),meta_fbp:'fb.1.1700000000000.123456',event_source_url:'https://axisledwalls.com/book/?email=private'}))data.set(k,v);
const req=new Request('https://example.com',{headers:{origin:'https://axisledwalls.com','user-agent':'Test browser','x-forwarded-for':'192.0.2.1'}});
const hash=v=>createHash('sha256').update(v).digest('hex');
const a=readAttribution(data);const b=readBooking(data,id);const event=await buildMetaEvent(data,req,b,lead,a,1700000000);
assert.equal(event.event_id,id+'Schedule');assert.equal(event.event_time,1700000000);
for(const [key,value] of Object.entries({em:'test@example.com',ph:'16025550100',fn:'jane',ct:'scottsdale',st:'az',country:'us'}))assert.deepEqual(event.user_data[key],[hash(value)]);
assert.equal(event.user_data.fbc,'fb.1.1700000000000.ABC123');assert(!JSON.stringify(event).includes('Private'));assert.equal(event.event_source_url,'https://axisledwalls.com/book/');assert.deepEqual(event.custom_data,{value:4700,currency:'USD',content_name:'Medium'});
for(const p of packages)for(const days of [1,2,3])for(const date of ['2026-12-20','2026-12-19'])for(const tech of [true,false])for(const city of ['Phoenix','Other Valley city']){
 data.set('booking_details',JSON.stringify({...details,package:p.name,days,date,tech,city}));assert.equal(readBooking(data,id).details.total,price(p,date,days,tech,city).total);
}
data.set('booking_details',JSON.stringify({...details,days:'3+'}));
assert.equal(readBooking(data,id).details.days,'3+');assert.equal(readBooking(data,id).details.price_basis_days,3);assert.equal(readBooking(data,id).details.total,price(packages[1],details.date,3,true,details.city).total);
data.set('booking_details',JSON.stringify({...details,days:'4+'}));assert.throws(()=>readBooking(data,id));
data.set('booking_details',JSON.stringify({...details,city:'Outside the Valley'}));const outside=await buildMetaEvent(data,req,readBooking(data,id),lead,a);assert(!outside.user_data.st);assert(!outside.user_data.ct);assert(!('value' in outside.custom_data));
data.set('booking_details',JSON.stringify(details));data.set('booking_stage','Lead');data.set('event_id',id+'Lead');const leadEvent=await buildMetaEvent(data,req,readBooking(data,id),lead,a);assert.equal(leadEvent.event_name,'Lead');assert(!leadEvent.custom_data);
data.set('event_id','bad');assert.throws(()=>readBooking(data,id));data.set('event_id',id+'Lead');
assert.equal(await buildMetaEvent(data,new Request(req,{headers:{...Object.fromEntries(req.headers),'sec-gpc':'1'}}),b,lead,a),null);
data.set('meta_measurement','declined');assert.equal(await buildMetaEvent(data,req,b,lead,a),null);data.set('meta_measurement','allowed');
assert.deepEqual(await sendMetaEvent(event,undefined),{status:'not_configured'});
let calls=0;const result=await sendMetaEvent(event,'FAKE-TOKEN','TEST123',async(url,options)=>{
 calls++;assert(url.includes('/v21.0/1135493235533163/events'));assert(!url.includes('FAKE'));assert.equal(options.headers.Authorization,'Bearer FAKE-TOKEN');const body=JSON.parse(options.body);assert.equal(body.test_event_code,'TEST123');assert.equal(body.data[0].event_id,event.event_id);
 if(calls===1)return Response.json({error:{message:'SECRET'}},{status:503});return Response.json({events_received:1});
});assert.equal(calls,2);assert.equal(result.status,'accepted');
const failure=await sendMetaEvent(event,'FAKE',undefined,async(url,options)=>{assert(!JSON.parse(options.body).test_event_code);return Response.json({error:{code:190,message:'SECRET'}},{status:400})});assert.equal(failure.error_code,190);assert(!JSON.stringify(failure).includes('SECRET'));
const notification=notificationPayload(lead,a,'Schedule',details);assert.equal(notification.utm_source,'facebook');assert(notification.alert_text.includes('utm_source: facebook'));assert(notification.description.includes('ad: holiday'));
const pixelSource=readFileSync(new URL('../public/book/meta-pixel.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replaceAll('export function','function');
const attrSource=readFileSync(new URL('../public/book/attribution.mjs',import.meta.url),'utf8').replaceAll('export const','const').replaceAll('export function','function');
function browser({gpc=false,choice=null,hostname='axisledwalls.com',search='?utm_source=facebook&ad=holiday&fbclid=ABC123',storage=new Map()}={}){
 const calls=[];const context=vm.createContext({isTestMode:()=>false,URLSearchParams,Date,META_ENABLED:true,META_PIXEL_ID:'1135493235533163',navigator:{globalPrivacyControl:gpc},location:{hostname,pathname:'/book/',search},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},localStorage:{getItem:()=>choice},window:{fbq:(...args)=>calls.push(args)},document:{cookie:'_fbp=fb.1.1700000000000.123456'}});vm.runInContext(attrSource+'\n'+pixelSource+'\nstartPixel();startPixel();',context);return {context,calls,storage};
}
const normal=browser();assert.equal(vm.runInContext('attribution().utm_source',normal.context),'facebook');assert(vm.runInContext('offerText()',normal.context).startsWith('Holiday'));assert(vm.runInContext('bookingMeasurement().meta_fbc',normal.context).endsWith('.ABC123'));
vm.runInContext(`trackBookingEvent('Lead','${id}Lead');trackBookingEvent('Lead','${id}Lead');trackBookingEvent('Schedule','${id}Schedule',{value:4700,currency:'USD',content_name:'Medium'});trackBookingEvent('Purchase','no')`,normal.context);assert.equal(normal.calls.filter(x=>x[1]==='Lead').length,1);assert.equal(normal.calls.find(x=>x[1]==='Schedule')[3].eventID,event.event_id);assert(!normal.calls.some(x=>x[1]==='Purchase'));
assert.equal(normal.calls.filter(x=>x[0]==='track'&&x[1]==='PageView').length,1);assert.equal(normal.calls.filter(x=>x[0]==='track'&&['Lead','Schedule'].includes(x[1])).length,2);assert(!normal.calls.some(x=>x[0]==='trackCustom'&&['PageView','Lead','Schedule'].includes(x[1])));vm.runInContext("trackFunnelStart('start-1');trackFunnelStart('start-1')",normal.context);assert.equal(normal.calls.filter(x=>x[0]==='trackCustom'&&x[1]==='funnel_start').length,1);
const resumed=browser({search:'',storage:normal.storage});assert.equal(vm.runInContext('attribution().ad',resumed.context),'holiday');assert.equal(vm.runInContext('offerText()',browser({search:'?ad=slides'}).context),'Free slide design included with every booking');
for(const config of [{gpc:true},{choice:'declined'},{hostname:'localhost'}]){const x=browser(config);assert.equal(vm.runInContext('Object.keys(bookingMeasurement()).length',x.context),0);assert.equal(x.calls.length,0)}
console.log('PASS: Lead/Schedule payloads, SHA-256 normalization, 72 price combinations, dedup IDs, URL minimization, UTMs/session persistence, banners, opt-outs, test mode, retries, safe logs and alert payloads.');

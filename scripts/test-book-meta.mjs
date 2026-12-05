import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildScheduleEvent,sendMetaEvent} from '../supabase/functions/axis-leads/meta.mjs';
const data=new FormData();
for(const [k,v] of Object.entries({meta_measurement:'allowed',form_page:'book',inquiry_type:'rental',meta_fbp:'fb.1.1700000000000.123456',email:'private@example.com',phone:'+16235550100',description:'Private notes'}))data.set(k,v);
const req=new Request('https://example.com',{headers:{origin:'https://axisledwalls.com','user-agent':'Test browser','x-forwarded-for':'192.0.2.1'}});
const event=buildScheduleEvent(data,req,'id',1700000000);
assert.equal(event.event_id,'idSchedule');
assert.equal(event.event_time,1700000000);
assert.equal(event.user_data.fbp,'fb.1.1700000000000.123456');
assert(!JSON.stringify(event).includes('private'));
assert(!('email' in event.user_data));
assert.equal(buildScheduleEvent(data,new Request(req,{headers:{...Object.fromEntries(req.headers),'sec-gpc':'1'}}),'id'),null);
data.set('meta_measurement','declined');assert.equal(buildScheduleEvent(data,req,'id'),null);
data.set('meta_measurement','allowed');
assert.equal(buildScheduleEvent(data,new Request('https://example.com'),'id'),null);
assert.deepEqual(await sendMetaEvent(event,undefined),{status:'not_configured'});
let calls=0;
const result=await sendMetaEvent(event,'FAKE-TEST-TOKEN',undefined,async(url,options)=>{
 calls++; assert(!url.includes('FAKE')); assert.equal(options.headers.Authorization,'Bearer FAKE-TEST-TOKEN');
 const body=JSON.parse(options.body);assert.equal(body.data[0].event_id,'idSchedule');assert(!body.test_event_code);
 if(calls===1)return Response.json({error:{message:'secret text'}},{status:503});
 return Response.json({events_received:1});
});
assert.equal(calls,2);assert.equal(result.status,'accepted');
assert.deepEqual(await sendMetaEvent(event,'FAKE',undefined,async()=>Response.json({error:{code:190,message:'SECRET'}},{status:400})),{status:'rejected',http_status:400,error_code:190});
const source=readFileSync(new URL('../public/book/meta-pixel.mjs',import.meta.url),'utf8').replace(/^import .*\n/,'const META_ENABLED=true,META_PIXEL_ID="1135493235533163";\n').replaceAll('export function','function');
function browser({gpc=false,choice=null,hostname='axisledwalls.com'}={}){
 const calls=[];const context=vm.createContext({navigator:{globalPrivacyControl:gpc},location:{hostname,pathname:'/book/'},localStorage:{getItem:()=>choice},window:{fbq:(...args)=>calls.push(args)},document:{cookie:'_fbp=fb.1.1700000000000.123456; personal=private'}});
 vm.runInContext(source,context);return {context,calls};
}
const normal=browser();assert.equal(vm.runInContext('bookingMeasurement().meta_fbp',normal.context),'fb.1.1700000000000.123456');
vm.runInContext('trackBookingEvent("Schedule","id");trackBookingEvent("Schedule","id");trackBookingEvent("Purchase","id")',normal.context);
assert.equal(normal.calls.filter(x=>x[2]==='Schedule').length,1);assert.equal(normal.calls.find(x=>x[2]==='Schedule')[4].eventID,event.event_id);assert(!normal.calls.some(x=>x[2]==='Purchase'));
for(const config of [{gpc:true},{choice:'declined'},{hostname:'localhost'}]){const b=browser(config);assert.equal(vm.runInContext('Object.keys(bookingMeasurement()).length',b.context),0);assert.equal(b.calls.length,0);}
console.log('PASS: consent, GPC, production-only measurement, privacy minimization, browser/server deduplication, secret isolation, retries and safe errors.');

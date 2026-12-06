import {minimumBookingDate} from './booking-date.mjs';
const cities=['Phoenix','Scottsdale','Tempe','Chandler','Gilbert','Mesa','Glendale','Other Valley city','Outside the Valley'];
const names=['Small','Medium','Large'];
export function readAttribution(data){
 let input={};try{input=JSON.parse(String(data.get('attribution')||'{}'))}catch{}
 const result={};for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad','fbclid']){if(typeof input?.[key]==='string')result[key]=input[key].replace(/[\x00-\x1f\x7f]/g,'').slice(0,500)}
 if(Number.isSafeInteger(input?.captured_at)&&input.captured_at>0&&input.captured_at<=Date.now()+60000)result.captured_at=input.captured_at;
 return result;
}
export function readBooking(data,id,now=new Date()){
 const stage=data.get('booking_stage');if(stage===null)return null;
 if(!['Lead','Schedule'].includes(stage)||data.get('form_page')!=='book'||data.get('inquiry_type')!=='rental'||data.get('event_id')!==id+stage)throw new Error('Invalid booking event.');
 let b;try{b=JSON.parse(String(data.get('booking_details')))}catch{throw new Error('Invalid booking details.')}
 if(!b||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date+'T12:00:00Z'))||new Date(b.date+'T12:00:00Z').toISOString().slice(0,10)!==b.date||![1,2,3,'3+'].includes(b.days)||!['',...cities].includes(b.city)||!names.includes(b.package)||typeof b.tech!=='boolean'||!['','Indoor','Outdoor'].includes(b.setting)||!['','small','medium','large'].includes(b.guests))throw new Error('Invalid booking details.');
 if(b.date<minimumBookingDate(now))throw new Error('Invalid booking date. Choose a date at least three days from today.');
 if(!['Wedding','Quinceañera','Corporate','Church / Conference','School','Party / Other'].includes(b.event_type))throw new Error('Invalid event type.');
 const clean={date:b.date,days:b.days,city:b.city,package:b.package,tech:b.tech,setting:b.setting,guests:b.guests};
 for(const [k,max] of [['event_type',80],['power',30],['venue',150],['notes',1000]]){if(typeof b[k]!=='string'||b[k].length>max)throw new Error('Invalid booking details.');clean[k]=b[k]}
 const days=b.days==='3+'?3:b.days;
 const weekend=[5,6].includes(new Date(b.date+'T12:00:00Z').getUTCDay());const i=names.indexOf(b.package);
 const wall=([3300,4700,5600][i]+(weekend?[300,800,700][i]:0)-1100)*(1+.5*(days-1));
 const total=b.city==='Outside the Valley'?null:wall+(b.city==='Other Valley city'?500:400)+(b.tech?700*days:0);
 return {stage,event_id:id+stage,details:{...clean,total,...(b.days==='3+'?{price_basis_days:3,estimate_type:'starting'}:{})},custom_data:{content_name:b.package,...(total===null?{}:{value:total,currency:'USD'})}};
}
export function attributionSummary(a){return Object.entries(a).filter(([key])=>key!=='captured_at').map(([key,value])=>`${key}: ${value}`).join('\n')}
export function notificationPayload(lead,a,stage,details){
 const summary=attributionSummary(a);
 const description=lead.description+(summary?'\n\nAD ATTRIBUTION\n'+summary:'');
 return {...lead,subject:`Axis Displays — ${stage==='Schedule'?'Date request':'New lead'}: ${lead.name}`,description,attribution:a,...a,booking_stage:stage,booking_details:details,alert_text:[lead.name,lead.phone,lead.email,description].join('\n')};
}

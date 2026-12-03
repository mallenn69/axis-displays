import { rentalPackages } from '../config/rentals/packages.mjs';
/** Uses the existing validated intake contract without creating a separate public data store. */
export function rentalPayload({data,id,page,search='',referrer=''}:{data:FormData;id:string;page:string;search?:string;referrer?:string}) {
 const text=(key:string)=>String(data.get(key)||'').trim();
 if(!text('name') || !text('city') || !text('date') || !text('end_date') || !text('operator') || !text('setting')) throw new Error('Complete the required fields.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text('email')) || text('phone').replace(/\D/g,'').length<7) throw new Error('Check contact details.');
 const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!validDate(text('date'))||!validDate(text('end_date'))||text('end_date')<text('date'))throw new Error('Check the rental dates.');
 if(!['help','custom'].includes(text('size_mode')))throw new Error('Choose a wall size option.');
 if(!['Yes, include an operator','Our team will run it','Help me decide'].includes(text('operator')))throw new Error('Choose operator support.');
 if(!['Indoors','Outdoors','Not sure yet'].includes(text('setting')))throw new Error('Choose a setting.');
 if(text('size_mode')==='custom'&&(!text('width')||!text('height')||!Number.isFinite(Number(text('width')))||!Number.isFinite(Number(text('height')))||Number(text('width'))<1||Number(text('width'))>200||Number(text('height'))<1||Number(text('height'))>100))throw new Error('Check your approximate dimensions.');
 const selectedPackage=rentalPackages.find(pkg=>pkg.id===text('package')&&text('size_mode')==='custom'&&pkg.width===Number(text('width'))&&pkg.height===Number(text('height')));
 const params=new URLSearchParams(search);
 const attribution=['utm_source','utm_medium','utm_campaign'].map(k=>params.get(k)?`${k}: ${params.get(k)!.slice(0,100)}`:'').filter(Boolean);
 let referringHost='';try {referringHost=referrer?new URL(referrer).hostname:'';}catch{/* Invalid referrers are omitted. */}
 const payload=new FormData();
 for(const key of ['name','email','phone','website'])payload.set(key,text(key));
 payload.set('inquiry_type','rental');payload.set('submission_id',id);payload.set('church_name',`[Rental] ${text('organization')||text('venue')||text('name')}`.slice(0,150));payload.set('state','Arizona');
 payload.set('description',[
 'LED WALL RENTAL INQUIRY',...(selectedPackage?[`Package: ${selectedPackage.name} — starting at $${selectedPackage.price.toLocaleString('en-US')} per day`]:[]),`Page: /rentals/${page==='overview'?'':page+'/'}`,`Event: ${text('event')||'Not specified'}`,`City: ${text('city')}`,`Dates: ${text('date')} to ${text('end_date')}`,`Venue: ${text('venue')||'Not confirmed'}`,`Approximate size: ${text('size_mode')==='custom'?text('width')+' x '+text('height')+' ft':'Help me choose'}`,`Operator: ${text('operator')}`,`Setting: ${text('setting')}`,...attribution,...(referringHost?[`Referrer: ${referringHost}`]:[]),`Notes: ${text('details')||'None'}`,
 ].join('\n').slice(0,3000));return payload;
}
export async function submitRental({endpoint,...input}:Parameters<typeof rentalPayload>[0]&{endpoint:string|undefined}){
 if(!endpoint)throw new Error('Intake unavailable');
 const response=await fetch(endpoint,{method:'POST',body:rentalPayload(input),signal:AbortSignal.timeout(20000)});
 const result=await response.json();if(!response.ok||result.success!==true)throw new Error('Submission not confirmed');
}

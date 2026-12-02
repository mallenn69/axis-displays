/** Uses the existing validated intake contract without creating a separate public data store. */
export function rentalPayload({data,id,page,search='',referrer=''}:{data:FormData;id:string;page:string;search?:string;referrer?:string}) {
 const text=(key:string)=>String(data.get(key)||'').trim();
 if(!text('name') || !text('organization') || !text('city') || !text('date') || !text('event') || !text('setting') || !text('details')) throw new Error('Complete the required fields.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text('email')) || text('phone').replace(/\D/g,'').length<7) throw new Error('Check contact details.');
 const params=new URLSearchParams(search);
 const attribution=['utm_source','utm_medium','utm_campaign'].map(k=>params.get(k)?`${k}: ${params.get(k)!.slice(0,100)}`:'').filter(Boolean);
 let referringHost='';try {referringHost=referrer?new URL(referrer).hostname:'';}catch{/* Invalid referrers are omitted. */}
 const payload=new FormData();
 for(const key of ['name','email','phone','website'])payload.set(key,text(key));
 payload.set('submission_id',id);payload.set('church_name',`[Rental] ${text('organization')}`.slice(0,150));payload.set('state','Arizona');
 payload.set('description',[
 'LED WALL RENTAL INQUIRY',`Page: /rentals/${page==='overview'?'':page+'/'}`,`Event: ${text('event')}`,`City: ${text('city')}`,`Date: ${text('date')}`,`Setting: ${text('setting')}`,...attribution,...(referringHost?[`Referrer: ${referringHost}`]:[]),`Details: ${text('details')}`,
 ].join('\n').slice(0,3000));return payload;
}
export async function submitRental({endpoint,...input}:Parameters<typeof rentalPayload>[0]&{endpoint:string|undefined}){
 if(!endpoint)throw new Error('Intake unavailable');
 const response=await fetch(endpoint,{method:'POST',body:rentalPayload(input),signal:AbortSignal.timeout(20000)});
 const result=await response.json();if(!response.ok||result.success!==true)throw new Error('Submission not confirmed');
}

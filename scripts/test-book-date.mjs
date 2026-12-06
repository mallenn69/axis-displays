import assert from 'node:assert/strict';
import {minimumBookingDate} from '../src/config/booking-date.mjs';
import {readBooking} from '../supabase/functions/axis-leads/booking.mjs';
import {buildMetaEvent} from '../supabase/functions/axis-leads/meta.mjs';
const now=new Date('2026-12-06T16:00:00Z');
assert.equal(minimumBookingDate(now),'2026-12-09');
assert.equal(minimumBookingDate(new Date('2026-12-07T02:00:00Z')),'2026-12-09');
assert.equal(minimumBookingDate(new Date('2026-12-31T16:00:00Z')),'2027-01-03');
const id='00000000-0000-4000-8000-000000000001';const data=new FormData();
for(const [k,v] of Object.entries({booking_stage:'Lead',form_page:'book',inquiry_type:'rental',event_id:id+'Lead',meta_measurement:'allowed'}))data.set(k,v);
const details={date:'2026-12-09',event_type:'Wedding',city:'',guests:'',setting:'',power:'',days:1,package:'Medium',tech:true,venue:'',notes:''};
for(const date of ['2026-12-06','2026-12-07','2026-12-08']){data.set('booking_details',JSON.stringify({...details,date}));assert.throws(()=>readBooking(data,id,now),/three days/);}
data.set('booking_details',JSON.stringify(details));const booking=readBooking(data,id,now);assert.equal(booking.details.total,4700);
const event=await buildMetaEvent(data,new Request('https://example.com',{headers:{origin:'https://axisledwalls.com'}}),booking,{name:'Test',email:'',phone:'+16025550100'},{});
assert(!event.user_data.em);assert(!event.user_data.ct);assert(!event.user_data.st);assert(event.user_data.ph);
console.log('PASS: Phoenix notice window, month/year rollover, backend date enforcement, optional email/location omitted from Meta matching.');

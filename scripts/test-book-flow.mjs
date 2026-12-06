import {variants,heroCopy,landingContent,funnelFormCopy} from '../src/config/booking-landing.mjs';
import assert from 'node:assert/strict';
import {DATE_COPY,minimumBookingDate} from '../src/config/booking-date.mjs';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {packages,price} from '../public/book/pricing.mjs';
import {phoneDigits,phoneDisplay,phoneSMS} from '../public/book/phone.mjs';
import {readBooking} from '../supabase/functions/axis-leads/booking.mjs';
for(const refine of [false,true]){
 const dom=new JSDOM('<a id="home"></a><main id="app"></main>',{url:'https://axisledwalls.com/book/',runScripts:'outside-only'});
 const w=dom.window,requests=[],events=[],funnelEvents=[],partialAnswers=[],starts=[];let release,pickDate,calendarMin;
 Object.assign(w,{isTestMode:()=>false,showTestNotice:()=>{},variants,heroCopy,landingContent,funnelFormCopy,minimumBookingDate,startPixel:()=>starts.push('pixel'),startClarity:()=>starts.push('clarity'),trackFunnelStart:id=>starts.push(id),clarityEvent:()=>{},clarityStep:()=>{},DATE_COPY,createFunnel:(_id,getAnswers)=>({answers:()=>partialAnswers.push(getAnswers()),view:step=>{funnelEvents.push(['view',step]);partialAnswers.push(getAnswers())},event:(...args)=>funnelEvents.push(args),measurement:()=>({funnel_measurement:'allowed'})}),AbortSignal,packages,price,phoneDigits,phoneDisplay,phoneSMS,CHECKOUT_MODE:'request',BUSINESS:{name:'Marcus',phone:'+16233773272'},REQUEST_ENDPOINT:'https://test.invalid',trackBookingEvent:(...args)=>events.push(args),bookingMeasurement:()=>({meta_measurement:'allowed'}),attribution:()=>({utm_source:'facebook',ad:'slides'}),offerText:()=>'',openCalendar:({onSelect,min})=>{pickDate=onSelect;calendarMin=min},scrollTo:()=>{},fetch:async(url,options)=>{
  requests.push(options.body);const booking=readBooking(options.body,options.body.get('submission_id'));
  await new Promise(r=>release=r);return {ok:true,json:async()=>({success:true,custom_data:booking.custom_data})};
 }});
 const source=readFileSync(new URL('../public/book/app.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'');w.eval(source+`;window.testState={getStep:()=>step};`);
 const click=selector=>w.document.querySelector(selector).click();const submit=()=>w.document.querySelector('#flow').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 assert.deepEqual(starts,['pixel','clarity']);click('[data-start]');assert.equal(calendarMin,minimumBookingDate());assert.equal(w.testState.getStep(),0);click('[data-start]');assert.equal(starts.filter(x=>x.endsWith('funnel_start')).length,1);
 pickDate('2000-01-01');assert.equal(w.testState.getStep(),0);pickDate(minimumBookingDate());assert.equal(w.testState.getStep(),2);assert(w.document.querySelector('h2').textContent.includes('occasion'));
 click('[data-key=event][data-value=Wedding]');assert.equal(w.testState.getStep(),5);assert.equal(w.document.querySelector('h2').textContent,funnelFormCopy.contactTitle);
 assert.equal(w.document.querySelector('[name=email]').required,false);assert.equal(w.document.querySelector('[name=phone]').required,true);assert.equal(w.document.querySelector('[data-key=days]'),null);
 w.document.querySelector('[name=name]').value='TEST';w.document.querySelector('[name=phone]').value='+1 (602) 555-0100';
 w.document.querySelector('[name=email]').value='bad';submit();assert.equal(requests.length,0);w.document.querySelector('[name=email]').value=refine?'test@example.com':'';
 submit();submit();assert.equal(requests.length,1);assert.equal(requests[0].get('booking_stage'),'Lead');assert.equal(requests[0].get('email'),refine?'test@example.com':'');assert.equal(requests[0].get('phone'),'+16025550100');
 const first=JSON.parse(requests[0].get('booking_details'));assert.equal(first.city,'');assert.equal(first.guests,'');assert.equal(first.setting,'');assert(!partialAnswers.some(a=>a.name||a.phone||a.email));
 release();await new Promise(r=>setTimeout(r,0));assert.equal(w.testState.getStep(),6);assert.equal(events[0][0],'Lead');assert.equal(events[0][1],requests[0].get('event_id'));
 assert.deepEqual(funnelEvents.filter(x=>x[0]==='view').map(x=>x[1]),[0,2,5,6]);
 if(refine){w.document.querySelector('#refinements').open=true;click('[data-key=days][data-value="3"]');click('[data-key=guests][data-value=large]');click('[data-key=city][data-value="Other Valley city"]');click('[data-key=setting][data-value=Outdoor]');assert.equal(w.testState.getStep(),6);assert.equal(w.document.querySelector('#refinements').open,true);assert.equal(partialAnswers.at(-1).days,'3+');}
 click('#checkout');assert.equal(w.testState.getStep(),7);const notes=w.document.querySelector('[name=notes]');notes.value='Test request only';notes.dispatchEvent(new w.Event('input'));notes.dispatchEvent(new w.Event('change'));assert.equal(partialAnswers.at(-1).notes,'Test request only');
 submit();submit();assert.equal(requests.length,2);assert.equal(requests[1].get('booking_stage'),'Schedule');const final=JSON.parse(requests[1].get('booking_details'));assert.equal(final.days,refine?'3+':1);assert.equal(final.city,refine?'Other Valley city':'');
 release();await new Promise(r=>setTimeout(r,0));assert.equal(w.testState.getStep(),8);assert.equal(events[1][0],'Schedule');assert.equal(events[1][1],requests[1].get('event_id'));assert.equal(funnelEvents.filter(x=>x[0]==='submit_attempt'&&x[1]===5).length,1);assert.equal(funnelEvents.filter(x=>x[0]==='submit_attempt'&&x[1]===7).length,1);
 dom.window.close();
}
console.log('PASS: date → occasion → contact → price → request; optional email and refinements, server-compatible payloads, shared event IDs, no duplicate submits.');

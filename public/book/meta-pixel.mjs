import {isTestMode} from './test-mode.mjs?v=20261206-testing';
import {attribution} from './attribution.mjs?v=20261206-testing';
import {META_ENABLED,META_PIXEL_ID} from './config.mjs?v=20261206-testing';
let initialized=false;
const sent=new Set();
function allowed(){if(isTestMode())return false;
 if(!META_ENABLED||navigator.globalPrivacyControl)return false;
 if(!['axisledwalls.com','www.axisledwalls.com'].includes(location.hostname)||!/^\/book\/?$/.test(location.pathname))return false;
 try{const choice=localStorage.getItem('axis-ad-measurement');return choice===null||choice==='allowed'}catch{return false}
}
export function bookingMeasurement(){
 try{
  if(!allowed())return {};
  const result={meta_measurement:'allowed',form_page:'book'};
  for(const name of ['fbp','fbc']){
   const raw=document.cookie.split('; ').find(part=>part.startsWith('_'+name+'='))?.split('=').slice(1).join('=');
   if(raw&&/^fb\.\d+\.\d+\.[A-Za-z0-9_-]+$/.test(raw)&&raw.length<=512)result['meta_'+name]=raw;
  }
  const a=attribution();
  if(!result.meta_fbc&&/^[A-Za-z0-9_-]{1,500}$/.test(a.fbclid||'')&&Number.isFinite(a.captured_at))result.meta_fbc=`fb.1.${a.captured_at}.${a.fbclid}`;
  return result;
 }catch{return {}}
}
export function startPixel(){
 try{
  if(!allowed()||initialized)return;
  if(!window.fbq){
   const pixel=function(...args){pixel.callMethod?pixel.callMethod(...args):pixel.queue.push(args)};
   pixel.queue=[];pixel.push=pixel;pixel.loaded=true;pixel.version='2.0';window.fbq=pixel;window._fbq=pixel;
   const script=document.createElement('script');script.async=true;script.src='https://connect.facebook.net/en_US/fbevents.js';document.head.appendChild(script);
  }
  // Explicit events only; do not auto-capture form/contact fields.
  window.fbq('set','autoConfig',false,META_PIXEL_ID);
  window.fbq('init',META_PIXEL_ID);
  window.fbq('track','PageView');
  initialized=true;
 }catch{/* Measurement must not interrupt the booking flow. */}
}
export function trackBookingEvent(event,eventId,customData={content_name:'Axis rental date request'}){
 try{
  if(!allowed()||!['Lead','Schedule'].includes(event))return;
  startPixel();const key=eventId;
  if(!initialized||sent.has(key))return;
  window.fbq('track',event,customData,{eventID:key});sent.add(key);
 }catch{/* Measurement must not interrupt the booking flow. */}
}
export function trackFunnelStart(eventId){
 try{
  if(!allowed())return;
  startPixel();
  if(!initialized||sent.has(eventId))return;
  window.fbq('trackCustom','funnel_start',{}, {eventID:eventId});sent.add(eventId);
 }catch{/* Measurement must not interrupt the booking flow. */}
}

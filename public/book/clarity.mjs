import {isTestMode} from './test-mode.mjs?v=20261206-testing';
const landingAd=new URLSearchParams(location.search).get('ad');
export const CLARITY_PROJECT_ID='zonrhrxxsv';
function allowed(){if(isTestMode())return false;try{return ['axisledwalls.com','www.axisledwalls.com'].includes(location.hostname)&&/^\/book\/?$/.test(location.pathname)&&!navigator.globalPrivacyControl&&localStorage.getItem('axis-traffic-consent-v1')!=='no'&&[null,'allowed'].includes(localStorage.getItem('axis-ad-measurement'))}catch{return false}}
export function clarityEvent(name){if(allowed()&&['funnel_start','contact_submitted','date_request_submitted'].includes(name))window.clarity?.('event',name)}
export function clarityStep(step){if(allowed())window.clarity?.('set','booking_step',String(step))}
let initialized=false;
export function startClarity(){
 try{
 if(!allowed()||initialized)return;
 window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)};
 // Cookieless unless the visitor separately grants consent. An ad click is not consent.
 window.clarity('consentv2',{ad_Storage:'denied',analytics_Storage:'denied'});
 window.clarity('set','environment','production');
 window.clarity('set','ad_variant',['wedding','vs','holiday','slides'].includes(landingAd)?landingAd:'quote');
 const script=document.createElement('script');script.async=true;script.src='https://www.clarity.ms/tag/'+CLARITY_PROJECT_ID;document.head.appendChild(script);
 initialized=true;
 }catch{/* Measurement must not interrupt the booking flow. */}
}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const source=name=>readFileSync(new URL('../public/book/'+name,import.meta.url),'utf8').replace(/^import .*\n/gm,'').replaceAll('export function','function').replaceAll('export const','const');
for(const optedOut of [false,true]){
 const dom=new JSDOM('<head></head><body></body>',{url:'https://axisledwalls.com/book/?ad=quote',runScripts:'outside-only'});
 const w=dom.window;
 if(optedOut)w.localStorage.setItem('axis-ad-measurement','declined');
 Object.assign(w,{isTestMode:()=>false,showTestNotice:()=>{},META_ENABLED:true,META_PIXEL_ID:'1135493235533163',attribution:()=>({})});
 w.eval(source('meta-pixel.mjs')+'\nstartPixel();startPixel();trackFunnelStart("one-start");trackFunnelStart("one-start");');
 w.eval(source('clarity.mjs')+'\nstartClarity();startClarity();');
 assert.equal(w.document.querySelectorAll('script[src*="fbevents.js"]').length,optedOut?0:1);
 assert.equal(w.document.querySelectorAll('script[src*="clarity.ms/tag/"]').length,optedOut?0:1);
 if(!optedOut){assert.equal(typeof w.fbq,'function');assert.equal(typeof w.clarity,'function');assert.equal(w.fbq.queue.filter(x=>x[0]==='track'&&x[1]==='PageView').length,1);assert.equal(w.fbq.queue.filter(x=>x[1]==='funnel_start').length,1);}
 dom.window.close();
}
console.log('PASS: explicit Meta/Clarity startup creates globals and scripts once, PageView and start fire once, saved opt-outs remain respected.');

import { rentalPackages } from '../../src/config/rentals/packages.mjs';
import { initRentalMeasurement } from './measurement';
import { trackTraffic } from '../../src/lib/traffic';
import { trackSavedLead } from '../../src/lib/meta-pixel';
import { submitRental } from '../../src/lib/rental-inquiry';
initRentalMeasurement();
const form = document.querySelector<HTMLFormElement>('#rental-form');
if (form) {
 const button=form.querySelector<HTMLButtonElement>('button[type=submit]')!,back=form.querySelector<HTMLButtonElement>('#r-back')!,status=form.querySelector<HTMLElement>('#form-status')!,heading=form.querySelector<HTMLElement>('#step-heading')!;
 const panels=Array.from(form.querySelectorAll<HTMLFieldSetElement>('[data-step]'));
 const endpoint=import.meta.env['VITE_LEADS_ENDPOINT'];
 const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
 const start=field('date'),end=field('end_date');
 const now=new Date();const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 start.min=today;end.min=today;
 let step=0,busy=false,saved=false;const id=crypto.randomUUID();
 button.disabled=!endpoint;button.textContent='Continue';
 if(!endpoint)status.textContent='The request form is temporarily unavailable. Please try again later.';
 function syncDates(){end.min=start.value||today;end.setCustomValidity(end.value&&start.value&&end.value<start.value?'Choose a last day on or after the first day.':'');}
 start.addEventListener('change',()=>{if(!end.value)end.value=start.value;syncDates();});end.addEventListener('change',syncDates);
 function syncSize(){
  const custom=(form!.elements.namedItem('size_mode') as RadioNodeList).value==='custom';
  form!.querySelector<HTMLElement>('#dimensions')!.hidden=!custom;
  for(const name of ['width','height']){field(name).disabled=!custom;field(name).required=custom;}
 }
 function clearPackage(){field('package').value='';form!.querySelector<HTMLElement>('#package-selection')!.hidden=true;}
 form.querySelectorAll<HTMLInputElement>('[name=size_mode]').forEach(radio=>radio.addEventListener('change',()=>{syncSize();clearPackage();}));
 for(const name of ['width','height'])field(name).addEventListener('input',clearPackage);
 document.querySelectorAll<HTMLAnchorElement>('[data-package]').forEach(link=>link.addEventListener('click',event=>{
  if(busy||saved){event.preventDefault();return;}
  const pkg=rentalPackages.find(item=>item.id===link.dataset['package']);if(!pkg)return;
  field('package').value=pkg.id;
  form!.querySelector<HTMLInputElement>('[name=size_mode][value=custom]')!.checked=true;
  field('width').value=String(pkg.width);field('height').value=String(pkg.height);syncSize();
  const selection=form!.querySelector<HTMLElement>('#package-selection')!;
  selection.textContent=`${pkg.name}: ${pkg.width} × ${pkg.height} ft · Starting at $${pkg.price.toLocaleString('en-US')} per day`;selection.hidden=false;
  show(0);
 }));
 function show(next:number){step=next;panels.forEach((panel,i)=>panel.hidden=i!==step);heading.textContent=panels[step]!.dataset['title']!;form!.querySelector('#step-count')!.textContent=`Step ${step+1} of 3`;form!.querySelectorAll<HTMLElement>('[data-indicator]').forEach((el,i)=>{if(i===step)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});back.hidden=step===0;button.textContent=step===2?button.dataset['submitLabel']!:'Continue';status.textContent='';heading.focus();
  if(step===2){const d=new FormData(form!);const size=d.get('size_mode')==='custom'?`${d.get('width')} × ${d.get('height')} ft`:'Size: help me choose';form!.querySelector('#request-summary')!.textContent=`${d.get('date')} – ${d.get('end_date')} · ${d.get('city')} · ${size} · ${d.get('operator')}`;}
 }
 back.addEventListener('click',()=>{if(!busy&&!saved)show(Math.max(0,step-1));});
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||saved)return;syncDates();
  const controls=Array.from(panels[step]!.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea'));
  const invalid=controls.find(control=>!control.disabled&&!control.checkValidity());if(invalid){invalid.reportValidity();return;}
  if(step<2){show(step+1);return;}
  busy=true;button.disabled=true;back.disabled=true;button.textContent='Sending…';status.textContent='';status.dataset['error']='false';
  try{await submitRental({endpoint,data:new FormData(form),id,page:form.dataset['page']||'overview',search:window.location.search,referrer:document.referrer});saved=true;void trackTraffic('quote_submitted',id);trackSavedLead(id);panels.forEach(panel=>panel.hidden=true);heading.textContent='You’re on our list.';heading.focus();status.textContent='Your request is in. We’ll follow up with availability and a quote.';button.textContent='Request received';back.hidden=true;}
  catch{status.dataset['error']='true';status.textContent='Your request could not be confirmed. Your answers are still here—please try again.';button.textContent='Try again';}
  finally{busy=false;button.disabled=saved;back.disabled=false;}
 });
}

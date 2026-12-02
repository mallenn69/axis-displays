import { submitRental } from '../../src/lib/rental-inquiry';
const form = document.querySelector<HTMLFormElement>('#rental-form');
if (form) {
 const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
 const status = document.querySelector<HTMLElement>('#form-status')!;
 const endpoint = import.meta.env['VITE_LEADS_ENDPOINT'];
 const date = form.elements.namedItem('date') as HTMLInputElement;
 const now = new Date(); date.min = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 let busy = false; let saved = false; const id = crypto.randomUUID();
 button.disabled = !endpoint; button.textContent = 'Request rental availability';
 if (!endpoint) status.textContent = 'The request form is temporarily unavailable. Please try again later.';
 form.addEventListener('submit', async event => {
  event.preventDefault(); if (busy || saved || !form.reportValidity()) return;
  busy = true; button.disabled = true; button.textContent = 'Sending your request…'; status.textContent=''; status.dataset.error='false';
  try {
   await submitRental({endpoint, data:new FormData(form), id, page:form.dataset.page || 'overview', search:window.location.search, referrer:document.referrer});
   saved=true; status.textContent='Your rental inquiry has been received. The Axis team will follow up to discuss availability and your event. Your date is not reserved until the booking is confirmed.'; button.textContent='Request received';
  } catch {
   status.dataset.error='true';status.textContent='Your request could not be confirmed. Your details are still here. Please try again.';button.textContent='Try again';
  } finally {busy=false;button.disabled=saved;}
 });
}

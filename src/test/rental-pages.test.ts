import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { rentalPayload } from '../lib/rental-inquiry';
import { rentalPackages } from '../config/rentals/packages.mjs';
const submit = vi.hoisted(() => vi.fn());
vi.mock('../lib/rental-inquiry', async original => ({...await original<typeof import('../lib/rental-inquiry')>(),submitRental:submit}));
vi.mock('../../preview/rental-assets/measurement',()=>({initRentalMeasurement:vi.fn()}));
vi.mock('../lib/traffic',()=>({trackTraffic:vi.fn()}));
vi.mock('../lib/meta-pixel',()=>({trackSavedLead:vi.fn()}));
execFileSync(process.execPath,['scripts/generate-rentals.mjs']);
const paths=['',...readdirSync('preview/rentals',{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name)];
async function mount(path:string){
 vi.resetModules();vi.stubEnv('VITE_LEADS_ENDPOINT','https://example.com/intake');
 document.body.innerHTML=readFileSync(`preview/rentals/${path?path+'/':''}index.html`,'utf8').split('<body>')[1]!.split('</body>')[0]!;
 await import('../../preview/rental-assets/main');
 return document.querySelector<HTMLFormElement>('#rental-form')!;
}
function fill(form:HTMLFormElement,name:string,value:string){(form.elements.namedItem(name) as HTMLInputElement).value=value;}
function complete(form:HTMLFormElement){
 for(const [k,v] of Object.entries({date:'2099-05-01',end_date:'2099-05-02',city:'Phoenix'}))fill(form,k,v);
 fireEvent.submit(form);
 for(const name of ['operator','setting'])fireEvent.click(form.querySelector<HTMLInputElement>(`[name=${name}]`)!);
 fireEvent.submit(form);
 for(const [k,v] of Object.entries({name:'QA Planner',email:'qa@example.com',phone:'6025550100'}))fill(form,k,v);
 fireEvent.submit(form);
}
afterEach(()=>{document.body.innerHTML='';vi.unstubAllEnvs();submit.mockReset();});
describe('Rental landing page submissions',()=>{
 it.each(paths)('submits the selected package from /rentals/%s with page attribution',async path=>{
  submit.mockResolvedValue(undefined);
  const form=await mount(path);
  fireEvent.click(document.querySelector('[data-package=medium]')!);
  expect((form.elements.namedItem('width') as HTMLInputElement).value).toBe('14.8');
  complete(form);
  await vi.waitFor(()=>expect(submit).toHaveBeenCalledTimes(1));
  const input=submit.mock.calls[0]![0];const payload=rentalPayload(input);
  expect(input.endpoint).toBe('https://example.com/intake');
  expect(payload.get('description')).toContain(`Page: /rentals/${path?path+'/':''}`);
  expect(payload.get('description')).toContain('Medium wall — starting at $4,000 per day');
  expect(payload.get('description')).toContain('14.8 x 8.2 ft');
  await vi.waitFor(()=>expect(document.querySelector('#form-status')?.textContent).toContain('Your request is in.'));
 } );
 it.each(rentalPackages)('accepts exact decimal dimensions for $name',async pkg=>{
  const form=await mount('');fireEvent.click(document.querySelector(`[data-package=${pkg.id}]`)!);
  expect((form.elements.namedItem('width') as HTMLInputElement).checkValidity()).toBe(true);
  expect((form.elements.namedItem('height') as HTMLInputElement).checkValidity()).toBe(true);
 });
 it('keeps answers and submission ID after an error, then blocks duplicate submissions',async()=>{
  submit.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const form=await mount('');fireEvent.click(document.querySelector('[data-package=small]')!);complete(form);
  await vi.waitFor(()=>expect(document.querySelector('#form-status')?.textContent).toContain('could not be confirmed'));
  expect((form.elements.namedItem('email') as HTMLInputElement).value).toBe('qa@example.com');
  fireEvent.submit(form);await vi.waitFor(()=>expect(document.querySelector('#form-status')?.textContent).toContain('Your request is in.'));
  expect(submit.mock.calls[0]![0].id).toBe(submit.mock.calls[1]![0].id);
  fireEvent.submit(form);expect(submit).toHaveBeenCalledTimes(2);
 });
 it('clears the package association when custom dimensions are edited',async()=>{
  const form=await mount('');fireEvent.click(document.querySelector('[data-package=large]')!);
  fireEvent.input(form.elements.namedItem('width') as HTMLInputElement,{target:{value:'12'}});
  expect((form.elements.namedItem('package') as HTMLInputElement).value).toBe('');
 });
});

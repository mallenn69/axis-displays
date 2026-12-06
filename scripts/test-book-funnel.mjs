import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {readFunnel,readAnswers,saveFunnelConversion} from '../supabase/functions/axis-leads/funnel.mjs';
assert.equal(readAnswers({days:'3+'}).days,'3+');
const session='00000000-0000-4000-8000-000000000001';
const valid={id:session,session_id:session,event:'step_view',step:0,seq:1,device:'Mobile',source:'facebook',campaign:'december',ad:'quote'};
assert.equal(readFunnel({...valid,email:'private@example.com'}).email,undefined);
for(const patch of [{event:'request_saved'},{event:'contact_saved'},{event:'Purchase'},{step:9},{session_id:'bad'},{seq:-1},{event:'validation_error',detail:'private@example.com'},{event:'submit_error',step:1}])assert.throws(()=>readFunnel({...valid,...patch}));
assert.deepEqual(readAnswers({date:'2026-12-20',days:2,event_type:'Wedding',city:'Mesa',setting:'Indoor',tech:false,notes:'Keep the stage clear',name:'DO NOT STORE',email:'private@example.com',phone:'6025550100'}),{event_type:'Wedding',city:'Mesa',setting:'Indoor',date:'2026-12-20',days:2,tech:false,notes:'Keep the stage clear'});
for(const a of [{date:'2026-02-30'},{days:0},{days:1.5},{city:'Unknown'},{tech:'false'},{notes:'a'.repeat(1001)}])assert.throws(()=>readAnswers(a));
assert.equal(readFunnel({...valid,event:'step_view',answers:{notes:'not captured'}}).answers,undefined);
assert.throws(()=>readFunnel({...valid,event:'answers_saved',answers:{days:1}}));
assert.equal(readFunnel({...valid,event:'answers_saved',step:1,answers:{days:2,email:'never saved'}}).answers.email,undefined);
assert.equal(readFunnel({...valid,event:'funnel_start',step:1}).event,'funnel_start');assert.throws(()=>readFunnel({...valid,event:'funnel_start',step:0}));
const upserts=[];const mock={from:t=>({upsert:async(b,o)=>{upserts.push({t,b,o});return {error:null}}})};
await saveFunnelConversion(mock,new Map(),'Lead',session);assert.equal(upserts.length,0);
await saveFunnelConversion(mock,new Map([['funnel_measurement','allowed'],['funnel_context','{"device":"Mobile","email":"private@example.com"}']]),'Schedule',session);
assert.equal(upserts[0].b.id,session+':request_saved');assert.equal(upserts[0].b.email,undefined);assert.equal(upserts[0].o.ignoreDuplicates,true);
const browserCode=readFileSync(new URL('../public/book/funnel.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export function','function');
for(const opt of ['allowed','declined','gpc','traffic-no','blocked-storage']){
 const dom=new JSDOM('',{url:'https://axisledwalls.com/book/',runScripts:'outside-only'});const w=dom.window,calls=[];
 w.isTestMode=()=>false;Object.defineProperty(w,'crypto',{value:webcrypto});w.matchMedia=()=>({matches:true});w.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));return {ok:true}};w.AbortSignal=AbortSignal;w.REQUEST_ENDPOINT='https://example.com/api';w.attribution=()=>({utm_source:'facebook',utm_campaign:'December',ad:'quote',fbclid:'not-stored'});
 if(opt==='declined')w.localStorage.setItem('axis-ad-measurement','declined');if(opt==='traffic-no')w.localStorage.setItem('axis-traffic-consent-v1','no');if(opt==='gpc')Object.defineProperty(w.navigator,'globalPrivacyControl',{value:true});if(opt==='blocked-storage')Object.defineProperty(w,'localStorage',{get(){throw Error('blocked')}});
 w.eval(browserCode+`;const f=createFunnel('${session}');f.view(0);f.view(0);f.view(1);f.view(0);f.event('validation_error',5,'email');window.m=f.measurement();window.f=f;`);
 const before=calls.length;
 w.eval(`const d=createFunnel('${session}',()=>({city:'Mesa',days:2,email:'private@example.com',phone:'6025550100',notes:'Stage on the left'}));d.view(1);d.view(1);d.answers();`);
 if(opt==='allowed'){assert.equal(calls.length-before,2);assert.equal(calls.at(-1).event,'answers_saved');assert.equal(calls.at(-1).answers.email,undefined);assert.equal(calls.at(-1).answers.phone,undefined);assert.equal(calls.at(-1).answers.notes,'Stage on the left');calls.splice(before)}
 if(opt==='allowed'){assert.equal(calls.length,4);assert.deepEqual(calls.map(x=>x.seq),[1,2,3,4]);assert.equal(calls[0].fbclid,undefined);assert.equal(w.m.funnel_measurement,'allowed')}else{assert.equal(calls.length,0);assert.deepEqual(Object.keys(w.m),[])}dom.window.close();
}
const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.axis_intake_limits(key text primary key,window_start timestamptz,attempts integer);grant all on public.axis_intake_limits to service_role;`);
await db.exec(readFileSync(new URL('../supabase/migrations/20261205234211_booking_funnel_analytics.sql',import.meta.url),'utf8'));
await db.exec(`create table axis_book_events(event_id text primary key,submission_id uuid,event_name text,lead_payload jsonb);grant all on axis_book_events to service_role;`);
await db.exec(readFileSync(new URL('../supabase/migrations/20261205235343_booking_partial_answers.sql',import.meta.url),'utf8'));

await db.exec(readFileSync(new URL('../supabase/migrations/20261206051852_booking_start_tracking.sql',import.meta.url),'utf8'));
await db.exec("create table church_leads(email text not null constraint church_leads_email_check check(length(email) between 3 and 254),source text,booking_stage text)");
await db.exec(readFileSync(new URL('../supabase/migrations/20261206163216_booking_contact_first.sql',import.meta.url),'utf8'));
await db.exec("insert into church_leads values ('','rental','Schedule')");
await assert.rejects(db.exec("insert into church_leads values ('','facebook',null)"));
await assert.rejects(db.exec("insert into church_leads values ('','rental',null)"));
const insert=async(s,step,event='step_view',seq=step+1,mins=60)=>db.query(`insert into axis_booking_funnel(id,session_id,event,step,seq,device,source,created_at) values($1,$2,$3,$4,$5,'Mobile','facebook',now()-make_interval(mins=>$6))`,[crypto.randomUUID(),s,event,step,seq,mins]);
const stopped='00000000-0000-4000-8000-000000000002',active='00000000-0000-4000-8000-000000000003';
for(const step of [0,1,2,3,4,5,7,8])await insert(session,step); // Outside-Valley path skips pricing.
await insert(session,1,'funnel_start');
await insert(session,5,'contact_saved');await insert(session,7,'request_saved');
await insert(stopped,0);await insert(stopped,1);await insert(stopped,1,'step_view',3);await insert(stopped,1,'validation_error',4);await insert(stopped,0,'step_view',5,65); // Later sequence arrived earlier: last step must use sequence.
await insert(active,0,'step_view',1,2);await insert(active,1,'step_view',2,1);
let stats=(await db.query('select axis_booking_funnel_summary() as s')).rows[0].s;
assert.equal(stats.visits,3);assert.equal(stats.requests,1);assert.equal(stats.contacts,1);assert.equal(stats.stopped,1);assert.equal(stats.active,1);assert.equal(stats.steps[0].stopped,1);assert.equal(stats.steps[1].visits,3);assert.equal(stats.steps[6].visits,0);assert.equal(stats.error_visits,1);
assert.equal((await db.query("select axis_booking_funnel_summary(7,'Desktop','all') as s")).rows[0].s.visits,0);
await db.exec('set role anon');await assert.rejects(db.query('select * from axis_booking_funnel'));await assert.rejects(db.query('select axis_booking_funnel_summary()'));await assert.rejects(db.query(`select axis_record_booking_funnel('{}','test')`));await db.exec('reset role;set role service_role');
await db.query('select axis_record_booking_funnel($1,$2)',[JSON.stringify(readFunnel({...valid,id:'00000000-0000-4000-8000-000000000009'})),'test']);await db.query('select axis_record_booking_funnel($1,$2)',[JSON.stringify(readFunnel({...valid,id:'00000000-0000-4000-8000-000000000009'})),'test']);
assert.equal((await db.query("select count(*)::int as n from axis_booking_funnel where id='00000000-0000-4000-8000-000000000009'")).rows[0].n,1);
await db.exec('reset role');
const draft=async(s,seq,answers)=>db.query('select axis_record_booking_funnel($1,$2)',[JSON.stringify(readFunnel({...valid,id:crypto.randomUUID(),session_id:s,event:'answers_saved',step:5,seq,answers})),'partial-test']);
await draft(stopped,10,{date:'2026-12-20',days:2,city:'Mesa',notes:'Latest answer'});
await draft(stopped,9,{date:'2026-12-20',days:1,city:'Phoenix',notes:'Stale answer'});
await draft(session,20,{days:1}); // Completed visit must never be listed as partial.
let partial=(await db.query('select axis_booking_partials() as p')).rows[0].p;
assert.equal(partial.total,1);assert.equal(partial.items[0].answers.city,'Mesa');assert.equal(partial.items[0].contact,null);
await db.query(`insert into axis_book_events values($1,$2,'Lead',$3)`,[stopped+'Lead',stopped,JSON.stringify({name:'Submitted',email:'submitted@example.com',phone:'+16025550100',description:'Private description'})]);
partial=(await db.query('select axis_booking_partials() as p')).rows[0].p;
assert.equal(partial.items[0].contact.name,'Submitted');assert.equal(partial.items[0].contact.description,undefined);
assert.equal((await db.query("select axis_booking_partials(7,'Desktop','all') as p")).rows[0].p.total,0);
assert.equal((await db.query("select axis_booking_partials(7,'all','google') as p")).rows[0].p.total,0);
await db.query(`insert into axis_book_events values($1,$2,'Schedule','{}')`,[stopped+'Schedule',stopped]);
assert.equal((await db.query('select axis_booking_partials() as p')).rows[0].p.total,0);
await db.exec('set role anon');await assert.rejects(db.query('select axis_booking_partials()'));await db.exec('reset role;set role authenticated');await assert.rejects(db.query('select axis_booking_partials()'));await assert.rejects(db.query('select answers from axis_booking_funnel'));await db.exec('reset role');
// IP exclusions affect every cohort metric and partials, without deleting original records.
await db.exec(readFileSync(new URL('../supabase/migrations/20261206172108_booking_internal_traffic.sql',import.meta.url),'utf8'));
const baseline=(await db.query('select axis_booking_funnel_summary() as s')).rows[0].s;
await db.query("delete from axis_book_events where submission_id=$1 and event_name='Schedule'",[stopped]);
await db.query("select axis_record_booking_network($1,'203.0.113.8')",[stopped]);
await db.query("select axis_record_booking_network($1,'203.0.113.8')",[session]);
await db.exec("insert into axis_internal_networks(ip,label) values('203.0.113.8','Office')");
let filtered=(await db.query('select axis_booking_funnel_summary() as s')).rows[0].s;
assert.equal(filtered.visits,baseline.visits-2);assert.equal(filtered.internal_excluded,2);assert.equal(filtered.requests,0);
assert.equal((await db.query('select axis_booking_partials() as p')).rows[0].p.total,0);
assert.equal((await db.query("select axis_booking_partials(30,'all','all',true) as p")).rows[0].p.total,1);
const included=(await db.query("select axis_booking_funnel_summary(30,'all','all',true) as s")).rows[0].s;
assert.equal(included.visits,baseline.visits);assert.equal(included.recent.filter(r=>r.internal).length,2);
await db.exec("delete from axis_internal_networks where ip='203.0.113.8'");
assert.equal((await db.query('select axis_booking_funnel_summary() as s')).rows[0].s.visits,baseline.visits);
await db.query("select axis_record_booking_network($1,'2001:db8:0:0:0:0:0:1')",[session]);
await db.exec("insert into axis_internal_networks(ip,label) values('2001:db8::1','IPv6 test')");
assert.equal((await db.query('select axis_booking_funnel_summary() as s')).rows[0].s.internal_excluded,1);
await db.exec("update axis_booking_networks set last_seen=now()-interval '91 days'");
assert.equal((await db.query('select axis_booking_funnel_summary() as s')).rows[0].s.internal_excluded,0);
await db.query("select axis_record_booking_network($1,'203.0.113.9')",[active]);
assert.equal((await db.query('select count(*)::int as n from axis_booking_networks')).rows[0].n,1);
for(const role of ['anon','authenticated']){
 await db.exec('set role '+role);
 await assert.rejects(db.query('select * from axis_booking_networks'));
 await assert.rejects(db.query('select * from axis_internal_networks'));
 await assert.rejects(db.query('select axis_booking_is_internal($1)',[session]));
 await assert.rejects(db.query('select axis_booking_funnel_summary()'));
 await assert.rejects(db.query("select axis_record_booking_network($1,'203.0.113.9')",[active]));
 await db.exec('reset role');
}
console.log('PASS: IP exclusion/reversal, shared networks, IPv6 normalization, unclassified historical visits, retention, metrics/partials consistency and private-only access.');
await db.close();console.log('PASS: funnel validation, spoofed-completion rejection, strict partial-answer projection, no unsent contact capture, latest-answer ordering, contact linkage and completed-request exclusion, opt-outs, view dedup, ordered transitions, cohort/drop-off math, skipped pricing, recent activity, filters, private access and idempotent writes.');

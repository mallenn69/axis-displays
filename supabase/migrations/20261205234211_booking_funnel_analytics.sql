-- Dedicated /book/ analytics. No contact fields, raw URLs, cookies or IP addresses.
create table public.axis_booking_funnel (
 id text primary key,
 session_id uuid not null,
 created_at timestamptz not null default now(),
 event text not null check(event in ('step_view','validation_error','submit_attempt','submit_error','page_hidden','contact_saved','request_saved')),
 step smallint not null check(step between 0 and 8),
 seq integer not null default 0 check(seq between 0 and 10000),
 detail text not null default '' check(length(detail)<=30),
 device text not null check(device in ('Mobile','Desktop','Unknown')),
 source text not null default 'direct' check(length(source)<=100),
 campaign text not null default '' check(length(campaign)<=100),
 ad text not null default '' check(length(ad)<=100)
);
create index axis_booking_funnel_session on public.axis_booking_funnel(session_id,created_at);
create index axis_booking_funnel_created on public.axis_booking_funnel(created_at);
alter table public.axis_booking_funnel enable row level security;
revoke all on public.axis_booking_funnel from public,anon,authenticated;
grant all on public.axis_booking_funnel to service_role;

-- Only callable by the validated Edge Function. Uses a separate namespace from lead limits.
create function public.axis_record_booking_funnel(record jsonb,key_hash text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare total integer;
begin
 delete from public.axis_intake_limits where window_start<now()-interval '1 day';
 insert into public.axis_intake_limits(key,window_start,attempts) values('funnel:'||key_hash,now(),1)
 on conflict(key) do update set
 attempts=case when axis_intake_limits.window_start<now()-interval '1 hour' then 1 else axis_intake_limits.attempts+1 end,
 window_start=case when axis_intake_limits.window_start<now()-interval '1 hour' then now() else axis_intake_limits.window_start end
 returning attempts into total;
 if total>300 then return false; end if;
 insert into public.axis_booking_funnel(id,session_id,event,step,seq,detail,device,source,campaign,ad)
 values(record->>'id',(record->>'session_id')::uuid,record->>'event',(record->>'step')::smallint,(record->>'seq')::integer,record->>'detail',record->>'device',record->>'source',record->>'campaign',record->>'ad') on conflict(id) do nothing;
 return true;
end $$;
revoke all on function public.axis_record_booking_funnel(jsonb,text) from public,anon,authenticated;
grant execute on function public.axis_record_booking_funnel(jsonb,text) to service_role;

create function public.axis_booking_funnel_summary(range_days integer default 30,device_filter text default 'all',source_filter text default 'all') returns jsonb
language sql stable security invoker set search_path='' as $$
with starts as (
 select distinct on(session_id) session_id,created_at as started_at,device,source,campaign,ad
 from public.axis_booking_funnel where event='step_view' and step=0 order by session_id,created_at
), cohort as (
 select * from starts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90))
 and (device_filter='all' or device=device_filter) and (source_filter='all' or source=source_filter)
), events as (
 select e.* from public.axis_booking_funnel e join cohort c using(session_id)
), sessions as (
 select c.*,max(e.created_at) as last_seen,
 (array_agg(e.step order by e.seq desc,e.created_at desc) filter(where e.event in ('step_view','page_hidden')))[1] as last_step,
 bool_or(e.event='contact_saved') as contact_saved,bool_or(e.event='request_saved') as request_saved,
 count(*) filter(where e.event in ('validation_error','submit_error')) as errors
 from cohort c join events e using(session_id) group by c.session_id,c.started_at,c.device,c.source,c.campaign,c.ad
), stages as (
 select n as step,(select count(distinct session_id) from events where event='step_view' and step=n) as visits,
 (select count(*) from sessions where not request_saved and last_seen<now()-interval '30 minutes' and last_step=n) as stopped
 from generate_series(0,8) n
), sources as (
 select source as label,count(*) as visits,count(*) filter(where request_saved) as completed from sessions group by source
), campaigns as (
 select case when campaign='' then '(not tagged)' else campaign end as label,count(*) as visits,count(*) filter(where request_saved) as completed from sessions group by campaign
), errors as (
 select step,event,detail,count(*) as occurrences,count(distinct session_id) as visits from events where event in ('validation_error','submit_error') group by step,event,detail
)
select jsonb_build_object(
 'generated_at',now(), 'days',range_days,
 'visits',(select count(*) from sessions),
 'started',(select count(distinct session_id) from events where event='step_view' and step=1),
 'contacts',(select count(*) from sessions where contact_saved),
 'requests',(select count(*) from sessions where request_saved),
 'active',(select count(*) from sessions where not request_saved and last_seen>=now()-interval '30 minutes'),
 'stopped',(select count(*) from sessions where not request_saved and last_seen<now()-interval '30 minutes'),
 'error_visits',(select count(*) from sessions where errors>0),
 'steps',(select coalesce(jsonb_agg(to_jsonb(stages) order by step),'[]'::jsonb) from stages),
 'sources',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select * from sources order by visits desc,label limit 20)t),
 'campaigns',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select * from campaigns order by visits desc,label limit 20)t),
 'source_options',(select coalesce(jsonb_agg(source order by source),'[]'::jsonb) from(select distinct source from starts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90)))t),
 'errors',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select * from errors order by occurrences desc limit 30)t),
 'recent',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select session_id,started_at,last_seen,last_step,device,source,campaign,ad,errors,case when request_saved then 'Completed' when last_seen>=now()-interval '30 minutes' then 'In progress' else 'Stopped' end as status from sessions order by started_at desc limit 30)t)
);
$$;
revoke all on function public.axis_booking_funnel_summary(integer,text,text) from public,anon,authenticated;
grant execute on function public.axis_booking_funnel_summary(integer,text,text) to service_role;

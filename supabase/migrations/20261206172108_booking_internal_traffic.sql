-- Private IP matching for internal-traffic filtering. No public read or write access.
create table public.axis_booking_networks (
 session_id uuid not null,
 ip inet not null,
 last_seen timestamptz not null default now(),
 primary key(session_id,ip)
);
create index axis_booking_networks_ip on public.axis_booking_networks(ip);
create table public.axis_internal_networks (
 ip inet primary key,
 label text not null check(length(label) between 1 and 100),
 created_at timestamptz not null default now()
);
alter table public.axis_booking_networks enable row level security;
alter table public.axis_internal_networks enable row level security;
revoke all on public.axis_booking_networks,public.axis_internal_networks from public,anon,authenticated;
grant all on public.axis_booking_networks,public.axis_internal_networks to service_role;

create function public.axis_record_booking_network(target uuid,address inet) returns void
language plpgsql security invoker set search_path='' as $$
begin
 delete from public.axis_booking_networks where last_seen<now()-interval '90 days';
 insert into public.axis_booking_networks(session_id,ip) values(target,address)
 on conflict(session_id,ip) do update set last_seen=now();
end $$;
revoke all on function public.axis_record_booking_network(uuid,inet) from public,anon,authenticated;
grant execute on function public.axis_record_booking_network(uuid,inet) to service_role;
create function public.axis_booking_is_internal(target uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.axis_booking_networks n join public.axis_internal_networks i using(ip) where n.session_id=target and n.last_seen>=now()-interval '90 days');
$$;
revoke all on function public.axis_booking_is_internal(uuid) from public,anon,authenticated;
grant execute on function public.axis_booking_is_internal(uuid) to service_role;

drop function public.axis_booking_funnel_summary(integer,text,text);
create or replace function public.axis_booking_funnel_summary(range_days integer default 30,device_filter text default 'all',source_filter text default 'all',include_internal boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
with starts as (
 select distinct on(session_id) session_id,created_at as started_at,device,source,campaign,ad
 from public.axis_booking_funnel where event='step_view' and step=0 order by session_id,created_at
), cohort as (
 select * from starts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90))
 and (device_filter='all' or device=device_filter) and (source_filter='all' or source=source_filter)
 and (include_internal or not public.axis_booking_is_internal(session_id))
), events as (
 select e.* from public.axis_booking_funnel e join cohort c using(session_id)
), sessions as (
 select c.*,max(e.created_at) as last_seen,
 (array_agg(e.step order by e.seq desc,e.created_at desc) filter(where e.event in ('step_view','page_hidden')))[1] as last_step,
 bool_or(e.event='contact_saved') as contact_saved,bool_or(e.event='request_saved') as request_saved,
 count(*) filter(where e.event in ('validation_error','submit_error')) as errors
 from cohort c join events e using(session_id) group by c.session_id,c.started_at,c.device,c.source,c.campaign,c.ad
), stages as (
 select n as step,(select count(distinct session_id) from events where (event='step_view' and step=n) or (n=1 and event='funnel_start')) as visits,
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
 'internal_excluded',(select count(*) from starts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90)) and (device_filter='all' or device=device_filter) and (source_filter='all' or source=source_filter) and public.axis_booking_is_internal(session_id)),
 'generated_at',now(), 'days',range_days,
 'visits',(select count(*) from sessions),
 'started',(select count(distinct session_id) from events where event='funnel_start' or (event='step_view' and step in (1,2))),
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
 'recent',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select session_id,public.axis_booking_is_internal(session_id) as internal,started_at,last_seen,last_step,device,source,campaign,ad,errors,case when request_saved then 'Completed' when last_seen>=now()-interval '30 minutes' then 'In progress' else 'Stopped' end as status from sessions order by started_at desc limit 30)t)
);
$$;
revoke all on function public.axis_booking_funnel_summary(integer,text,text,boolean) from public,anon,authenticated;
grant execute on function public.axis_booking_funnel_summary(integer,text,text,boolean) to service_role;


drop function public.axis_booking_partials(integer,text,text);
create function public.axis_booking_partials(range_days integer default 30,device_filter text default 'all',source_filter text default 'all',include_internal boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
with firsts as (
 select distinct on(session_id) session_id,created_at as started_at,device,source,campaign,ad
 from public.axis_booking_funnel order by session_id,created_at
), cohort as (
 select * from firsts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90))
 and (device_filter='all' or device=device_filter) and (source_filter='all' or source=source_filter)
 and (include_internal or not public.axis_booking_is_internal(session_id))
), drafts as (
 select distinct on(e.session_id) e.session_id,e.answers,e.created_at as saved_at
 from public.axis_booking_funnel e join cohort c using(session_id)
 where e.event='answers_saved' and e.answers is not null and e.answers<>'{}'::jsonb
 order by e.session_id,e.seq desc,e.created_at desc
), activity as (
 select e.session_id,max(e.created_at) as last_seen,
 (array_agg(e.step order by e.seq desc,e.created_at desc) filter(where e.event in('step_view','page_hidden','answers_saved')))[1] as last_step,
 bool_or(e.event='request_saved') as completed
 from public.axis_booking_funnel e join drafts d using(session_id) group by e.session_id
), partials as (
 select c.*,d.answers,d.saved_at,a.last_seen,a.last_step,
 case when a.last_seen>=now()-interval '30 minutes' then 'In progress' else 'Incomplete' end as status,
 case when b.event_id is not null then jsonb_build_object('name',b.lead_payload->>'name','email',b.lead_payload->>'email','phone',b.lead_payload->>'phone') else null end as contact
 from cohort c join drafts d using(session_id) join activity a using(session_id)
 left join public.axis_book_events b on b.submission_id=c.session_id and b.event_name='Lead'
 where not a.completed and not exists(select 1 from public.axis_book_events done where done.submission_id=c.session_id and done.event_name='Schedule')
)
select jsonb_build_object('total',(select count(*) from partials),'items',
 (select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select * from partials order by last_seen desc limit 100)t));
$$;
revoke all on function public.axis_booking_partials(integer,text,text,boolean) from public,anon,authenticated;
grant execute on function public.axis_booking_partials(integer,text,text,boolean) to service_role;


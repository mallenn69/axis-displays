-- Partial answers remain private; public callers only append validated snapshots through the Edge Function.
alter table public.axis_booking_funnel add column answers jsonb;
alter table public.axis_booking_funnel add constraint axis_booking_funnel_answers_check check(answers is null or (event='answers_saved' and jsonb_typeof(answers)='object' and octet_length(answers::text)<=8192));
alter table public.axis_booking_funnel drop constraint axis_booking_funnel_event_check;
alter table public.axis_booking_funnel add constraint axis_booking_funnel_event_check check(event in ('step_view','validation_error','submit_attempt','submit_error','page_hidden','contact_saved','request_saved','answers_saved'));
create index axis_booking_funnel_answers on public.axis_booking_funnel(session_id,seq desc) where event='answers_saved';
create or replace function public.axis_record_booking_funnel(record jsonb,key_hash text) returns boolean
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
 insert into public.axis_booking_funnel(id,session_id,event,step,seq,detail,device,source,campaign,ad,answers)
 values(record->>'id',(record->>'session_id')::uuid,record->>'event',(record->>'step')::smallint,(record->>'seq')::integer,record->>'detail',record->>'device',record->>'source',record->>'campaign',record->>'ad',case when record->>'event'='answers_saved' then record->'answers' else null end) on conflict(id) do nothing;
 return true;
end $$;
revoke all on function public.axis_record_booking_funnel(jsonb,text) from public,anon,authenticated;
grant execute on function public.axis_record_booking_funnel(jsonb,text) to service_role;


create function public.axis_booking_partials(range_days integer default 30,device_filter text default 'all',source_filter text default 'all') returns jsonb
language sql stable security invoker set search_path='' as $$
with firsts as (
 select distinct on(session_id) session_id,created_at as started_at,device,source,campaign,ad
 from public.axis_booking_funnel order by session_id,created_at
), cohort as (
 select * from firsts where started_at>=now()-make_interval(days=>least(greatest(range_days,1),90))
 and (device_filter='all' or device=device_filter) and (source_filter='all' or source=source_filter)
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
revoke all on function public.axis_booking_partials(integer,text,text) from public,anon,authenticated;
grant execute on function public.axis_booking_partials(integer,text,text) to service_role;

alter table public.axis_traffic drop constraint axis_traffic_page_check;
alter table public.axis_traffic add constraint axis_traffic_page_check check (page in ('/','/build/','/start/') or page ~ '^/rentals/([a-z0-9-]{1,80}/)?$');
create or replace function public.axis_track_event(event_id uuid, visit_id uuid, page_path text, event_name text, traffic_source text, device_type text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb; country_code text;
begin
 if coalesce(h->>'origin','') not in ('https://axisledwalls.com','https://www.axisledwalls.com') then raise exception 'Origin not allowed'; end if;
 if event_id is null or visit_id is null then raise exception 'Missing identifier'; end if;
 if (page_path not in ('/','/build/','/start/') and page_path !~ '^/rentals/([a-z0-9-]{1,80}/)?$') or event_name not in ('page_view','quote_submitted') or traffic_source not in ('Direct','Facebook','Instagram','Google','Other') or device_type not in ('Mobile','Desktop') then raise exception 'Invalid event'; end if;
 perform pg_advisory_xact_lock(hashtext(visit_id::text));
 if (select count(*) from axis_traffic where visit=visit_id and created_at>now()-interval '1 day') >= 100 then return; end if;
 country_code := upper(coalesce(h->>'cf-ipcountry',''));
 if country_code !~ '^[A-Z]{2}$' or country_code in ('XX','T1') then country_code := 'Unknown'; end if;
 insert into axis_traffic(id,visit,page,event,source,device,country) values(event_id,visit_id,page_path,event_name,traffic_source,device_type,country_code) on conflict(id) do nothing;
end $$;
revoke all on function public.axis_track_event(uuid,uuid,text,text,text,text) from public;
grant execute on function public.axis_track_event(uuid,uuid,text,text,text,text) to anon, authenticated;

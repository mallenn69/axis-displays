alter table public.church_leads add column if not exists attribution jsonb not null default '{}'::jsonb;
alter table public.church_leads add column if not exists booking_details jsonb not null default '{}'::jsonb;
alter table public.church_leads add column if not exists booking_stage text;
create table public.axis_book_events (
 event_id text primary key,
 submission_id uuid not null,
 event_name text not null check (event_name in ('Lead','Schedule')),
 created_at timestamptz not null default now(),
 lead_payload jsonb not null,
 attribution jsonb not null default '{}'::jsonb,
 booking_details jsonb not null default '{}'::jsonb,
 meta_payload jsonb,
 meta_status text not null default 'pending',
 meta_result jsonb,
 crm_status text not null default 'pending',
 unique (submission_id,event_name)
);
alter table public.axis_book_events enable row level security;
revoke all on public.axis_book_events from public,anon,authenticated;
grant all on public.axis_book_events to service_role;

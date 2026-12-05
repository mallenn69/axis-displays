alter table public.axis_crm_settings add column if not exists email_webhook_url text;
alter table public.church_leads add column if not exists email_notification_status text not null default 'pending';
alter table public.axis_book_events add column if not exists email_notification_status text not null default 'pending';

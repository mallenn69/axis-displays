alter table public.axis_booking_funnel drop constraint axis_booking_funnel_event_check;
alter table public.axis_booking_funnel add constraint axis_booking_funnel_event_check check(event in ('step_view','funnel_start','validation_error','submit_attempt','submit_error','page_hidden','contact_saved','request_saved','answers_saved'));

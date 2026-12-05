# Booking funnel analytics

Admin: `/admin/#booking-funnel` (Booking funnel in the sidebar). This is a separate authenticated report, not a merger with `axis_traffic` or the general rental pages.

## What is measured

The static `/book/` app creates an anonymous attempt ID per page load (the same UUID used for submit deduplication). The client sends only step views, page-hidden activity, validation categories and submit attempts/failures. Every transition has a sequence number so delayed network delivery cannot reorder the last step. Rerendering a package or selecting a date within the same step does not create another view.

The backend records `contact_saved` and `request_saved` only after successfully saving the actual Lead or Schedule record. Public analytics requests cannot forge these event types. Deterministic IDs deduplicate conversion retries. Measurement failures never reject a quote submission.

No typed contact fields, notes, raw URLs, Meta cookies, click IDs or IP addresses are stored in the analytics table. Device is a viewport category; source/campaign/ad are bounded tags. GPC, the advertising-measurement opt-out and the existing traffic opt-out suppress this additional measurement. Localhost and demo visits are excluded. This does not add Meta custom events or change the existing Lead/Schedule pixel flow.

## Reading the report

- Date range selects attempts whose first recorded landing view occurred within the last 7/30/90 days.
- Visits = page-load attempts, not unique people. Reloading creates another attempt.
- Reached = distinct attempts that viewed each step, even if they went back and forth.
- Completed = a server-confirmed date request, not merely a confirmation page render.
- In progress = no date request yet, with activity in the last 30 minutes.
- Stopped = no date request and no activity for 30 minutes. The report assigns the stop to the latest client sequence, not the furthest step ever visited. A resumed attempt can move out of this category.
- Outside-Valley inquiries intentionally skip package pricing. Do not interpret the difference between adjacent rows as abandonment; use Stopped here.
- Error counts show field/category only, not entered values. They include recovered errors.
- Recent visits shows 30 attempts; totals aggregate the entire selected cohort without a client row limit.
- Missing measurements (opt-outs, blockers, connection failures) are not backfilled or guessed. Historical visits before deployment cannot be reconstructed. The lead inbox remains the complete submission record.

## Security and implementation

`axis_booking_funnel` has RLS and no anonymous/authenticated table privileges. Only service_role can use its table and aggregate/write functions. The existing axis-leads endpoint checks authenticated staff membership before returning GET `/funnel`. POST `/funnel` validates bounded inputs, requires an approved origin, enforces a 4 KB body cap and a separate 300-event/hour hashed-IP rate limit. It does not consume the quote submission rate limit. Raw IPs are not retained.

Client: `public/book/funnel.mjs`. Server: `supabase/functions/axis-leads/funnel.mjs`, plus endpoint routing. Display and copy: `src/components/command/booking-funnel-dashboard.tsx` and `src/config/booking-funnel.ts`.

Validation: `node scripts/test-book-funnel.mjs`, `node scripts/test-book-flow.mjs`, `node scripts/test-book-meta.mjs`, existing admin/security tests, production preview build and rental-page checks. The funnel test runs real SQL in PGlite, including role restrictions, cohort filters, backtracking, delayed event order, skipped pricing, recent visitors and deduplicated writes.

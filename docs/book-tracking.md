# Booking conversion tracking and lead emails

The static /book/ page posts validated contact and final requests to axis-leads. No Meta access token or Zapier webhook is shipped in the browser build.

## Backend secrets

- META_CAPI_TOKEN: preferred server-side Meta token.
- META_CONVERSIONS_ACCESS_TOKEN: existing secret, used only when META_CAPI_TOKEN is absent so rotation does not interrupt tracking.
- META_TEST_EVENT_CODE: optional Events Manager test code. Remove after testing.

Supabase uses Deno.env.get rather than Node's process.env. The requested Graph endpoint is v21.0 / dataset 1135493235533163. When upgrading Graph API, change only the server module endpoint and test again.

## Events and storage

- Contact submit saves a private axis_book_events Lead record before browser tracking and sends a server Lead event.
- Final submit saves church_leads (the existing admin inbox) plus an axis_book_events Schedule record.
- Both use submission UUID + event name for their event ID. The browser sends this explicit event_id to the backend and to fbq's eventID option. Retries preserve the ID. Database uniqueness and conditional delivery claims prevent concurrent resubmissions from dispatching twice.
- Name/email/phone/location matching values are normalized and SHA-256 hashed on the server. Event payloads exclude descriptions, venue names, notes and query strings. Known Valley cities get AZ/US; unspecified/outside-Valley cities are not invented. Outside-Valley requests have no numeric price until a custom quote exists.
- Prices are recomputed on the server. Package totals must stay in sync with public/book/pricing.mjs; scripts/test-book-meta.mjs checks all package/day/tech/core-city combinations.
- UTMs, ad and fbclid are captured in sessionStorage and stored on both event records and final requests. A new tagged landing replaces the prior campaign. Meta cookies are included only when measurement is allowed; a valid captured fbclid is a fallback for fbc.
- Global Privacy Control and the saved axis-ad-measurement opt-out suppress both browser and server measurement. Form saves and notifications remain available.

## Alerts

The existing HubSpot Zap stays at axis_crm_settings.webhook_url. Email alerts have a separate email_webhook_url; this is backend-only. New contact-stage records and final/general website requests each send one notification. The email payload includes subject, alert_text, reply email, booking stage, all original contact/event fields and attribution. Email delivery status means Zapier accepted the webhook, not confirmed mailbox delivery; inspect Zap history for the send action result.

Email delivery limits depend on the Zapier account and action used. Confirm the paid account before publishing the notification Zap. Contact and final submissions each count as an email.

## Verification

1. Save META_TEST_EVENT_CODE in the Axis Displays Edge Function Secrets; keep the token private.
2. Open https://axisledwalls.com/book/?utm_source=facebook&utm_medium=paid_social&utm_campaign=capi_test&utm_content=creative_a&utm_term=test&ad=holiday and verify the holiday offer. Check ?ad=slides separately.
3. Submit contact details once. Events Manager should show browser/server Lead with the same event ID.
4. Pick a package and submit Lock In My Date once. Check Schedule's matching event IDs, package name, total value and USD currency. Do not expect Purchase in request mode.
5. Check axis_book_events for one Lead and one Schedule with matching submission_id; meta_status accepted, meta_result.events_received = 1. Check the final request in the admin inbox. Attribution should be present in records and the alert email.
6. Use Back/re-submit or double-click: no additional rows for the same event IDs. Reloading starts a new form session.
7. Remove META_TEST_EVENT_CODE afterward. It is omitted from production requests when unset.

Logs use axis_meta_delivery and axis_email_delivery with IDs and allowlisted response fields only. Meta errors report HTTP status, code and subcode without raw response text or personal data. Transient Meta failures get three bounded attempts with the same event ID; failures remain recorded for investigation.

Local checks: node scripts/test-book-meta.mjs; node scripts/test-book-flow.mjs; npm test -- --run src/test/lead-service-security.test.ts src/test/admin-security.test.ts; build:preview followed by check:rentals.

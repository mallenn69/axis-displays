# Arizona rental section

Production: https://axisledwalls.com/rentals/

The existing GitHub Pages workflow publishes the rental section with the sales website. No new hosting service or domain is used.

## Content and build

- `src/config/rentals/content.mjs` owns event, city and guide copy; `flow.mjs` owns the shared quote-flow copy.
- The blue rental layout puts the introduction and quote link first, then three daily package cards, then the shared three-step quote flow: date range/location, approximate dimensions/operator/setting, then contact details. Three support cards and FAQs follow the form; full planning copy remains visible further down, with location links in expandable footer groups.
- `scripts/generate-rentals.mjs` generates 33 static HTML pages before `build:preview`, plus the public sitemap.
- `preview/rental-assets/` contains the shared responsive style and form behavior.
- Generated `preview/rentals/` is ignored; `npm run build:preview` regenerates it before Vite reads its inputs.
- `npm run check:rentals` verifies the built pages, metadata, structured data, forms and internal links. It also runs in the publication workflow.
- Core Phoenix-area service pages and regional travel inquiries are distinguished. No local branch, venue partnership, outdoor specification or inventory availability is invented. User-approved daily starting prices are in `src/config/rentals/packages.mjs`: 11.5 × 6.6 ft at $2,400, 14.8 × 8.2 ft at $4,000, and 16.4 × 9.8 ft at $5,000.

## Lead intake

Forms use the existing `VITE_LEADS_ENDPOINT` and server validation. The current intake expects a `church_name` field, so rental inquiries are labeled `[Rental] <organization/event>` and their description starts `LED WALL RENTAL INQUIRY`. Date range, dimensions or sizing help, operator support, city, type, setting, page and optional UTM attribution are preserved in the description. Package cards prefill exact decimal dimensions and preserve the package and daily starting price in the inquiry description. Editing dimensions clears the package association. Rental submissions send `inquiry_type=rental`, and the intake saves source `rental`. Marketing-source attribution remains in the description. The existing Zapier delivery uses the same saved lead.

Production test leads require explicit approval because Zapier automations may run. Success/error behavior and the existing field contract are covered by `src/test/rental-inquiry.test.ts`; actual inbox delivery should be checked on the first genuine rental inquiry.

## Search

Rental pages contain indexable HTML, unique titles/descriptions, canonical URLs, social metadata, Organization/Service/Breadcrumb structured data and visible FAQs. Public sitemap: https://axisledwalls.com/sitemap.xml . Homepage noindex has been removed and homepage navigation links to rentals. Other pre-existing campaign/admin route indexing settings remain unchanged.

Search Console verification, sitemap submission and ranking/indexing monitoring require access to the relevant Search Console property; this release does not claim those steps are complete. Google Business Profile, local citations, backlinks, customer reviews and paid campaigns are separate from this on-site implementation.

## Rental measurement

Rental pages share the opt-in website analytics system and send page_view plus confirmed quote_submitted events to the staff-only traffic report. The database route validation includes rental paths. Separate ad measurement consent enables the existing Meta pixel with PageView and a deduplicated Lead only after a successful submission. Form answers are not sent to either measurement system. Global Privacy Control and saved opt-outs are honored. Historic untracked visits cannot be reconstructed.

Package/form integration tests cover every generated rental page, all three decimal sizes, retry with the same submission ID, and duplicate suppression. Live database verification on December 3, 2026 found an existing rental inquiry and enabled/configured CRM delivery; no synthetic production inquiry was sent.

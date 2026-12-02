# Arizona rental section

Production: https://axisledwalls.com/rentals/

The existing GitHub Pages workflow publishes the rental section with the sales website. No new hosting service or domain is used.

## Content and build

- `src/config/rentals/content.mjs` owns event, city and guide copy; `flow.mjs` owns the shared quote-flow copy.
- The blue rental layout puts a three-step quote flow first: date range/location, approximate dimensions/operator/setting, then contact details. Three support cards and FAQs follow the form; full planning copy remains visible further down, with location links in expandable footer groups.
- `scripts/generate-rentals.mjs` generates 33 static HTML pages before `build:preview`, plus the public sitemap.
- `preview/rental-assets/` contains the shared responsive style and form behavior.
- Generated `preview/rentals/` is ignored; `npm run build:preview` regenerates it before Vite reads its inputs.
- `npm run check:rentals` verifies the built pages, metadata, structured data, forms and internal links. It also runs in the publication workflow.
- Core Phoenix-area service pages and regional travel inquiries are distinguished. No local branch, venue partnership, outdoor specification, pricing or inventory availability is invented.

## Lead intake

Forms use the existing `VITE_LEADS_ENDPOINT` and server validation. The current intake expects a `church_name` field, so rental inquiries are labeled `[Rental] <organization/event>` and their description starts `LED WALL RENTAL INQUIRY`. Date range, dimensions or sizing help, operator support, city, type, setting, page and optional UTM attribution are preserved in the description. The existing backend source field is hard-coded to `facebook`; this change does not alter that backend or treat it as reliable rental attribution. Filter by the rental prefix and use the captured description instead.

No test lead was added to production. Success/error behavior and the existing field contract are covered by `src/test/rental-inquiry.test.ts`; actual inbox delivery should be checked on the first genuine rental inquiry.

## Search

Rental pages contain indexable HTML, unique titles/descriptions, canonical URLs, social metadata, Organization/Service/Breadcrumb structured data and visible FAQs. Public sitemap: https://axisledwalls.com/sitemap.xml . Homepage noindex has been removed and homepage navigation links to rentals. Other pre-existing campaign/admin route indexing settings remain unchanged.

Search Console verification, sitemap submission and ranking/indexing monitoring require access to the relevant Search Console property; this release does not claim those steps are complete. Google Business Profile, local citations, backlinks, customer reviews and paid campaigns are separate from this on-site implementation.

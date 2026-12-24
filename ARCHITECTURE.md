# Masail-e-Pakistan (Saaf Karachi Challenge) · System Architecture

## Delivery & Navigation

The responsive **Next.js 15 (App Router)** web application serves **Masail-e-Pakistan** nationwide across Pakistan (`Karachi`, `Lahore`, `Islamabad`, `Rawalpindi`, `Faisalabad`, `Multan`, `Peshawar`, `Quetta`, `Hyderabad`, `Sialkot`, `Gujranwala`, `Bahawalpur`, `Sargodha`, `Sukkur`, `Abbottabad`, `Mardan`, `Gwadar`, `Muzaffarabad`, `Gilgit`, plus any custom city/town via explicit search or Manual Entry):
- **Home (`/`)** — City & local preset area filter + explicit street search (`AreaSearchBox`), Auto GPS detection, city/area-scoped report board, 100 m live duplicate sighting confirmation (excluding `Sample` demo fixtures from live evidence), waste-only volunteer cleanup claiming, live free **Open-Meteo** model weather forecast following selected city/area coordinates (with CC BY 4.0 attribution and non-official disclaimer) + city-isolated sample Water/Shade fixtures, Light/Dark theme toggle, User Profile modal, and 1-tap **Emergency Help** (preview-only dialler).
- **Officer Desk (`/desk`)** — Server-signed `HttpOnly` demo workspace sign-in (`/api/desk-session`) with verified department scope (`sanitation`, `water`, `emergency`, `admin -> all`), City/Area/Team/Status ticket inbox, side-by-side Before/After evidence comparison (including compact 2-up comparison + stacked toggle on `320px` mobile screens), SHA-256 photo-reuse detection, Request New Photo workflow, Resolution confirmation (leaving nearby linked water tickets open), Organization Registration, and Platform Admin approvals + proof-gated report deletion.

See [DESIGN-ARCHITECTURE.md](DESIGN-ARCHITECTURE.md) for screen specifications and closure rules, and [PROJECT-PLAN.md](PROJECT-PLAN.md) for hackathon scope and rollout phases.

```mermaid
flowchart TD
  Web["Next.js App Router Client (320px+ Responsive, Focus-Trapped Modals)"] --> Home["Home (/) · Nationwide City & Area Scoped"]
  Web --> Desk["Officer Desk (/desk) · Signed HttpOnly Role Session"]
  Home --> Geo["/api/places (Explicit Search & Reverse Lookup, Local Queue + 24h Cache)"]
  Home --> Weather["/api/weather (Open-Meteo Free Forecast · CC BY 4.0 · 15m Cache)"]
  Home --> New["Report Modal (Corroborated City Inheritance, Overlap Confirmation)"]
  Home --> Help["1-Tap Emergency Help (Independent of Login, GPS, Photo & AI)"]
  Desk --> Auth["/api/desk-session (HMAC-Signed HttpOnly saaf_desk_role Cookie)"]
  Desk --> Org["/api/orgs (Register Org · Admin-Only Approve/Reject)"]
  Desk --> Inbox["Officer Evidence Review & Admin Proof-Gated Delete"]
  New --> API["/api/reports & /api/verify-photo"]
  Inbox --> API
  API --> Local["Local Persistent Store (.saaf-data/*.json — Active Default)"]
  API -. "Requires manual review of schema.sql + SUPABASE_SERVICE_ROLE_KEY" .-> DB["Supabase Postgres + Private Storage Bucket (report-photos)"]
```

## Provider Compliance, Privacy & Production Gaps

1. **OSMF Nominatim Policy & Geocoding Provenance (`/api/places`, `src/lib/places.ts`):**
   - **No Autocomplete:** Typing in `AreaSearchBox` filters local built-in neighbourhoods only (`0` network calls). Remote lookup requires explicit user submission (`Enter` or `Find` button -> `explicit=1`; non-explicit forward calls are rejected with `400`).
   - **Rate Limit, Cache & Attribution:** Server enforces a local process-wide serialized queue (`>= 1100 ms` spacing), a 24-hour TTL cache, identifying `User-Agent`, and visible `© OpenStreetMap contributors (ODbL) · Search via Nominatim` attribution. **Production release prerequisite:** Module-local state cannot enforce OSMF's application-wide `1 req/sec` limit across serverless or multi-instance deployments; a shared/centralized rate limiter (e.g., Redis) and production contact `User-Agent` are required before claiming production compliance.
   - **Coordinate & Scope Validation:** Invalid coordinate ranges (`|lat| > 90` or `|lon| > 180`, e.g. `999,999`) return `400`. Out-of-Pakistan coordinates (e.g. `0,0`) return `source: "out_of_scope"` with `city: null` and zero Nominatim traffic. Overlapping metropolitan boundaries (e.g. `Islamabad` vs `Rawalpindi`) return `ambiguousCities` and require explicit user confirmation rather than guessing by radius.
   - **Google Maps Status:** Code paths for Google Maps JS & Geocoding API are implemented when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is provided, but remain unverified in this environment because no Google API key is configured.
2. **Open-Meteo Weather Integration (`/api/weather`, `src/lib/weather.ts`):**
   - Uses Open-Meteo's free non-commercial forecast API (`https://api.open-meteo.com/v1/forecast`, no API key) with documented snake_case parameters (`temperature_unit`, `wind_speed_unit`, `forecast_days`, `timezone=auto`).
   - Displays CC BY 4.0 credit & license links (`Open-Meteo`, `CC BY 4.0`, and display-rounding change note) directly beside displayed weather data, plus an explicit **"Model forecast — not an official alert"** disclaimer.
   - Conserves non-commercial quota (Open-Meteo asks apps exceeding `10,000 req/day` to contact them) via 2-decimal coordinate rounding and a 15-minute cache TTL, with clearly labeled stale fallback on transient outages. Unrecognized cities without explicit coordinates return `available: false` rather than mislabeling Pakistan's geographic center.
3. **Gemini Photo Triage (`/api/verify-photo`, `src/lib/photoVerify.ts`):**
   - Replaced deprecated `gemini-2.0-flash` (shutdown June 1, 2026) with `gemini-3.5-flash-lite` default (configurable via `GEMINI_PHOTO_MODEL`, e.g. `gemini-3.6-flash`) to fit free-tier quota (`15 RPM / 500 RPD` vs `5 RPM / 20 RPD`).
   - Server-side only (`x-goog-api-key` header), SHA-256 photo-hash cache, 60-second `429` cooldown, and graceful `Pending review` fallback when unconfigured or rate-limited. **Unverified live:** No API key is configured in this workspace; mocked tests verify request/fallback behavior only and do not prove real-world photo accuracy.
4. **PII Privacy, Department Scope & Production Gaps (`src/lib/auth.ts`, `src/lib/store.ts`, `supabase/schema.sql`):**
   - **API PII Stripping:** Public/resident responses (`viewerRole === 'public'`) strip `reporterPhone`, `claimantPhone`, `reporterName`, `claimantName`, `beforeHash`, `afterHash`, `fakeReasons`, and organization `contact` emails, and sanitize `history[].actorRole` to generic role titles (`Resident`, `Volunteer`, `Sanitation Officer`, `Platform Admin`).
   - **Server Role & Department Enforcement:** Privileged mutations (`assign`, `request_evidence`, `resolve`, `submit_evidence`, `admin_delete`, and org `approve`/`reject`) ignore client JSON flags and require a verified HMAC-signed `HttpOnly` `saaf_desk_role` cookie (`403` for anonymous/resident callers; `403` for officers acting on out-of-department ticket types, e.g., Water Officer attempting to resolve/assign a Garbage pile; `403` for officers attempting admin-only actions). **Scope distinction:** Current demo enforces coarse department-scoped officer workspaces, whereas the proposed production model in `DESIGN-ARCHITECTURE.md` (approved organization staff seeing only their organization's assigned tickets) requires Supabase Auth (`@supabase/ssr`) and per-org membership tables.
   - **Emergency Dialler (`tel:`):** `EmergencyModal` opens the device's native phone dialler via `tel:16`, `tel:1122`, and `tel:115` links (with an explicit note that web incident tickets do not auto-dispatch vehicles). Production release should still verify province-specific helpline numbers.
   - **Local Supabase Schema Draft (`supabase/schema.sql` — Not Yet Production-Verified):** The linked Supabase project's `main` branch is `PRODUCTION` with an empty `public` schema. No migrations have been applied remotely. Locally, `supabase/schema.sql` revokes direct `anon`/`authenticated` table grants on `public.reports`, `public.report_confirmations`, and `public.organizations`, exposes only PII-free projection views (`public.public_reports`, `public.public_organizations`), and configures `report-photos` as a **private** bucket (`public = false`). **Important gap:** This SQL draft has not yet been tested against a live staging Postgres instance; before production use, verify actual Supabase Data API default privileges, replace `/api/desk-session` demo login with **Supabase Auth (`@supabase/ssr`)** checking verified `raw_app_meta_data` roles (never `user_metadata`), and add server-side image re-encoding to strip EXIF metadata on upload.

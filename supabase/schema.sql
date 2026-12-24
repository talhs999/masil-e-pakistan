-- ============================================================================
-- Masail-e-Pakistan — Local Supabase Schema, Column-Privacy Projections & RLS
-- DRAFTED LOCALLY FOR SECURITY REVIEW ONLY. DO NOT APPLY TO PRODUCTION WITHOUT:
--   1. Verifying Data API auto-grant settings in Supabase Dashboard
--   2. Wiring Supabase Auth (@supabase/ssr) with verified app_metadata roles
--   3. Enabling server-side EXIF stripping & signed Storage URLs
-- ============================================================================

-- 1. Base Tables (PII & internal hashes live here; base tables are NOT granted to anon/authenticated!)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in (
    'Garbage pile',
    'Standing water',
    'Water leak',
    'Fire incident',
    'Ambulance request'
  )),
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '',
  city text not null default 'Karachi' check (char_length(city) between 1 and 60),
  area text not null check (char_length(area) between 1 and 80),
  place text not null check (char_length(place) between 1 and 140),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  stage text not null default 'Open' check (stage in ('Open', 'In progress', 'Under review', 'Resolved')),
  assigned_team text default null,
  -- Private session & contact PII (must NEVER be exposed to public/anon SELECT)
  reporter_id text not null,
  reporter_name text not null default '',
  reporter_phone text not null default '',
  claimant_id text default null,
  claimant_name text not null default '',
  claimant_phone text not null default '',
  -- Evidence object paths & SHA-256 hashes
  before_photo text not null default '',
  before_hash text not null default '',
  after_photo text not null default '',
  after_hash text not null default '',
  after_uploaded_by text default null,
  after_uploaded_at timestamptz default null,
  review_note text not null default '',
  reuse_flagged boolean not null default false,
  fake_flags integer not null default 0 check (fake_flags >= 0),
  fake_reasons jsonb not null default '[]'::jsonb,
  ai_verdict text not null default 'Pending review',
  ai_reason text not null default '',
  recycling_tip text not null default '',
  sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reports_city_stage on public.reports (city, stage, created_at desc);
create index if not exists idx_reports_before_hash on public.reports (before_hash) where before_hash <> '';
create index if not exists idx_reports_after_hash on public.reports (after_hash) where after_hash <> '';

-- 2. Sighting Confirmations (contains session_id — kept private from public Data API)
create table if not exists public.report_confirmations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  session_id text not null,
  created_at timestamptz not null default now(),
  unique (report_id, session_id)
);

-- 3. Public-safe Audit & Review History (store role labels only, NEVER raw phone numbers or emails in actor_role/note!)
create table if not exists public.report_status_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  stage text not null,
  actor_role text not null check (actor_role in ('Resident', 'Volunteer', 'Officer', 'Sanitation Officer', 'Water Officer', 'Platform Admin', 'Resident (Sample)')),
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists idx_report_history_report_id on public.report_status_history (report_id, created_at asc);

-- 4. Partner / Municipal Organizations (`contact` email/phone is private to Admin)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  service text not null check (service in ('Sanitation', 'Water', 'Emergency support')),
  area text not null check (char_length(area) between 1 and 80),
  contact text not null check (char_length(contact) between 3 and 120),
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 5. Defense-in-Depth Access Control:
--    RLS is row-level only, so `GRANT SELECT ON public.reports TO anon` would leak
--    `reporter_phone`, `claimant_phone`, and `reporter_id`!
--    Therefore we REVOKE direct access to PII base tables from `PUBLIC, anon, authenticated`
--    (even when "Grant API access to new tables automatically" was checked in Project Settings!)
-- ============================================================================
alter table public.reports enable row level security;
alter table public.report_confirmations enable row level security;
alter table public.report_status_history enable row level security;
alter table public.organizations enable row level security;

revoke all on table public.reports from public, anon, authenticated;
revoke all on table public.report_confirmations from public, anon, authenticated;
revoke all on table public.report_status_history from public, anon, authenticated;
revoke all on table public.organizations from public, anon, authenticated;

-- Allow public read ONLY on non-PII status history rows (still subject to RLS)
grant select (id, report_id, stage, actor_role, note, created_at)
  on table public.report_status_history
  to anon, authenticated;

drop policy if exists "Public can read status history" on public.report_status_history;
create policy "Public can read status history"
  on public.report_status_history for select
  to anon, authenticated
  using (true);

-- Deliberately limited public projection for civic reports (physically excludes phones, names, session IDs, hashes & raw flag notes)
create or replace view public.public_reports as
select
  r.id,
  r.type,
  r.title,
  r.description,
  r.city,
  r.area,
  r.place,
  r.lat,
  r.lon,
  r.stage,
  r.assigned_team,
  r.before_photo,
  r.after_photo,
  r.after_uploaded_by,
  r.after_uploaded_at,
  r.review_note,
  r.reuse_flagged,
  r.fake_flags,
  r.ai_verdict,
  r.ai_reason,
  r.recycling_tip,
  r.sample,
  r.created_at,
  r.updated_at,
  (
    select count(*)::int
    from public.report_confirmations rc
    where rc.report_id = r.id
  ) as confirmations
from public.reports r;

revoke all on table public.public_reports from public;
grant select on table public.public_reports to anon, authenticated;

-- Deliberately limited public projection for approved organizations (excludes `contact` email/phone & pending/rejected apps)
create or replace view public.public_organizations as
select
  o.id,
  o.name,
  o.service,
  o.area,
  o.status,
  o.created_at
from public.organizations o
where o.status = 'Approved';

revoke all on table public.public_organizations from public;
grant select on table public.public_organizations to anon, authenticated;

-- ============================================================================
-- 6. Storage Bucket for Evidence Photos (PRIVATE by default for metadata/privacy review!)
--    Why `public = false`: Raw smartphone uploads can carry EXIF GPS/device serials or bystanders.
--    Server Route Handlers re-encode images (stripping EXIF via canvas/sharp) and mint short-lived
--    signed URLs for authorized viewers rather than exposing an enumerable public bucket.
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos',
  'report-photos',
  false,
  2621440,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

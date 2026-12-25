# Masail-e-Pakistan — Saaf Karachi Challenge

Live: https://masil-e-pakistan.vercel.app  ## Demo Video Watch the 2-minute demo (report to resolution, officer desk, AI bot, admin approval): [Masail-e-Pakistan Demo Video](https://github.com/talhs999/masil-e-pakistan/blob/main/382c6aaaae17313e040ed3ce86347d1325a76a75b6f7781bcf6aadffac4059df.mp4)

Citizens report garbage, water leaks, standing water, sewerage and emergencies with a photo and map pin. Officers verify before/after evidence from the Officer Desk; a Platform Admin moderates reports and approves organizations. Built for the Saylani Hackathon (Task 4: Saaf Karachi).

## Features
- Report with photo, Current GPS / Map Pin / Manual Entry location, duplicate warning
- Ticket tracking, confirmations (tasdeeq), volunteer safai claim, fake-report flagging
- AI Report Bot (Roman Urdu + English), photo check with officer manual review fallback
- Area search, live weather/heat panel, emergency helpline modal (15, 1122, 16, 115, 1020, 1021)
- Officer Desk: passcode login, assignment, status, before/after evidence review
- Platform Admin: moderation/delete with proof, organization approvals
- Organization registration, dark/light theme, user profile

## Tech Stack
Next.js 15, React 19, Supabase (Postgres + Storage), Leaflet/OpenStreetMap, Open-Meteo, Vercel.

## Demo
1. Open the live URL, tap Report karein, choose a category, add photo + location, submit.
2. Track the ticket from the reports list; confirm or claim a garbage ticket.
3. Officer Desk at /desk — demo passcodes are shared with judges separately (never in this README).

## Local Setup
npm install
cp .env.example .env.local  (fill values)
npm run dev

## Environment Variables (names only)
NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DESK_PASSCODE, ADMIN_PASSCODE, DESK_SESSION_SECRET, NEXT_PUBLIC_GOOGLE_MAPS_API_KEY (optional), GEMINI_API_KEY (optional, fallback works without it)

## Database
Run supabase/schema.sql in the Supabase SQL Editor, then align columns with src/lib/store.ts if the schema is older than the code. Tables: reports, report_confirmations, report_status_history, organizations; storage bucket: report-photos (private, signed URLs).

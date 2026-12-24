# Masail-e-Pakistan · Officer Desk, Admin & Demo Access Sheet

> **Security Note:** Never commit `.env.local` or raw API keys to GitHub. Set secrets only in local `.env.local` or Vercel **Project Settings → Environment Variables**.

## 1. Officer Desk & Platform Admin Access (`/desk`)

| Role | Workspace Scope | Default Local Mode (no `DESK_PASSCODE`) | Protected Mode (with `DESK_PASSCODE` set) |
| --- | --- | --- | --- |
| **Sanitation Officer** | Can inspect all tickets; can assign, request new photo, and resolve **Garbage pile** tickets only (`403` on Water tickets) | 1-click sign-in on `/desk` (no passcode needed) | Enter your configured `DESK_PASSCODE`, then click **Sanitation Officer** |
| **Water Officer** | Auto-selects Water tickets; can assign, request new photo, and resolve **Water leak / Standing water** tickets only (`403` on Garbage tickets) | 1-click sign-in on `/desk` (no passcode needed) | Enter your configured `DESK_PASSCODE`, then click **Water Officer** |
| **Platform Admin** | Full moderation: proof-gated report deletion (`>= 5` char proof required), organization Approve/Reject, and cross-department review | 1-click sign-in on `/desk` (no passcode needed) | Enter your configured `DESK_PASSCODE`, then click **Platform Admin** |

### How to Enable a Passcode (Local or Vercel)
Add these environment variables in `.env.local` (local) or Vercel Project Settings (production):
```env
DESK_PASSCODE=choose-your-own-passcode-here
DESK_SESSION_SECRET=choose-a-random-32-char-secret-here
```
- When `DESK_PASSCODE` is set, `/desk` automatically displays the password box and rejects wrong/empty passcodes with `HTTP 401`.
- `DESK_SESSION_SECRET` keeps signed `HttpOnly` `saaf_desk_role` cookies valid across Vercel serverless instances.

---

## 2. Environment Variables Checklist for Vercel Deployment

| Variable | Required? | Purpose |
| --- | --- | --- |
| `DESK_SESSION_SECRET` | **Recommended on Vercel** | Stable HMAC signing key for `/desk` `HttpOnly` session cookies across serverless instances |
| `DESK_PASSCODE` | Optional (Recommended for public URL) | Protects demo Officer & Platform Admin sign-in on `/desk` |
| `NEXT_PUBLIC_SUPABASE_URL` | Required for persistent DB on Vercel | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required for persistent DB on Vercel | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for persistent DB on Vercel (server-only) | Server-side store writes & private bucket uploads |
| `GEMINI_API_KEY` | Optional (Free Tier) | Server-side civic photo triage (`gemini-3.5-flash-lite` default, `15 RPM / 500 RPD`) |
| `GEMINI_PHOTO_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (can override e.g. `gemini-3.6-flash`) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Optional | Falls back to free OpenStreetMap/Leaflet if omitted |

> **Important:** Open-Meteo weather (`/api/weather`) requires **zero API keys** and works automatically on Vercel.

---

## 3. Ready-to-Upload Demo Photos (`demo-upload-photos/`)

Use these local test photos during your judge walkthrough:
- **Garbage Before → After pair:** `01-karachi-garbage-before.jpg` → `02-karachi-street-after.jpg`
- **Photo Reuse Detection test:** Upload `01-karachi-garbage-before.jpg` again as the "After" photo on `/desk` → blocked with `HTTP 409` reuse warning
- **Water Leak Before → After pair:** `05-roadside-water-pipe-leak.jpg` → `06-water-pipe-repaired-after.jpg`
- **Nationwide demos:** `03-lahore-market-bin-overflow.jpg` (Lahore), `04-islamabad-standing-water.jpg` (Islamabad)

---

## 4. Pre-Deploy Blockers / Checklist Before Going Live on Vercel
1. **Supabase Schema:** Apply and verify `supabase/schema.sql` on your Supabase project first — otherwise Vercel serverless has no persistent local disk (`.saaf-data/` is ephemeral on Vercel).
2. **Keep `.env.local` & `.saaf-data/` out of Git:** Verified in `.gitignore`.
3. **Production Nominatim Scaling:** For high traffic on Vercel serverless, replace module-local throttling in `src/lib/places.ts` with a shared rate limiter (e.g. Redis) and a production contact `User-Agent`.

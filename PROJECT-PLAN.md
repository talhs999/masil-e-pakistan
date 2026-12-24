# Masail-e-Pakistan (Saaf Karachi Challenge)

Latest scope, officer completion review aur moderation workflow [DESIGN-ARCHITECTURE.md](DESIGN-ARCHITECTURE.md) mein hain.

System diagram, Next.js/Supabase/Maps components aur production gaps [ARCHITECTURE.md](ARCHITECTURE.md) mein hain.

## Faisla

Hackathon ki delivery ek responsive **Next.js** website hai (**Masail-e-Pakistan**) jo laptop aur phone ke browser par Light/Dark theme ke saath chale. Primary challenge **Task 4, Saaf Karachi** hai — jise All-Pakistan city & street selection (`Karachi`, `Lahore`, `Islamabad`, `Rawalpindi`, `Peshawar`, `Quetta`, `Multan`, `Faisalabad`, `Hyderabad`) ke saath expand kiya gaya hai. Water leak aur jama paani report karna hamara extra feature hai. Native mobile app website ke baad alag phase hoga (same Supabase backend + Firebase push notifications).

## Ek gali ka poora flow

1. Resident shehar aur ilaqa select ya search karta hai (ya Auto GPS / Map Pin lagata hai), naam/number aur kachre ki photo de kar report bhejta hai. GPS permission na mile to woh manual area aur landmark enter kar sakta hai.
2. Doosra resident usi jagah report banata hai. Website 100 metre ke andar usi type ki khuli reports suggest karti hai. Resident photo aur landmark dekh kar existing report ki tasdeeq (`Confirm`) kar sakta hai ya alag report bana sakta hai.
3. Agar wahan paani bhi jama hai to resident uski alag report banata hai. Dono cards par paas ka doosra issue dikhta hai. Website dono ka cause decide nahi karti aur dono ka status independent rehta hai.
4. Volunteer board se apne shehar ka safai ka kaam naam aur mobile number ke saath claim karta hai, aur usi shehar ke sample heat alert aur nearby water/shade points dekhta hai.
5. Volunteer ya Officer after-photo upload karta hai (`Under review`). Officer Desk par Before/After photos aur photo-reuse hash check dekh kar Officer resolution confirm (`Resolved`) karta hai ya nayi photo mangta hai. Linked water ticket khula rehta hai.

## Selected stack and directory layout

- **Frontend & API:** Next.js 15 App Router (`src/app/`), responsive Light/Dark CSS theme, Roman Urdu / Hinglish UX.
- **Maps & Geocoding:** `/api/places` + `MapPicker` + `AreaSearchBox` using **Google Maps & Geocoding** (when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured) or **OpenStreetMap (Leaflet + Nominatim)** out of the box.
- **Persistence:** Local JSON store (`.saaf-data/`) active by default; production-safe **Supabase Postgres + Storage** schema & RLS prepared locally in [supabase/schema.sql](supabase/schema.sql) for review before enabling `SUPABASE_SERVICE_ROLE_KEY`.

```text
Saylani Hackathon/
  PROJECT-PLAN.md           Scope, priorities aur demo script
  ARCHITECTURE.md           Next.js + Supabase + Maps architecture & production gaps
  DESIGN-ARCHITECTURE.md    Screens, officer closure, moderation & emergency rules
  supabase/schema.sql       Local Postgres tables, indexes, public-read RLS & Storage bucket
  src/
    app/                    Home (/), Officer Desk (/desk), and /api/* Route Handlers
    components/             Header, AreaSearchBox, MapPicker, ReportModal, TicketModal,
                            HeatWaterPanel, EmergencyModal
    lib/                    karachi.ts, location.ts, places.ts, store.ts, image.ts, types.ts
  tests/regression.test.ts  Automated regression test suite (npm test)
  .saaf-data/               Local persistent runtime data (gitignored)
```

## Data aur rules

- Status flow `Open → In progress → Under review → Resolved` hai. Volunteer claim server par lock hota hai (`409` on double claim). Officer Desk evidence verify karke `Resolved` confirm karta hai.
- SHA-256 photo hash check reused before/after images ko flag aur block (`409`) karta hai.
- Fake/spam reports ko koi bhi reason ke saath flag (`mark_fake`) kar sakta hai, lekin delete (`admin_delete`) sirf **Platform Admin** mandatory written proof ke saath kar sakta hai (`403` for non-admins).
- Heat aur water/shade points shehar ke andar scoped hain (25 km cap) aur clearly `Sample` / `Demo fixture` labelled hain.
- Emergency contacts (`16` Fire, `115 / 1122` Ambulance) login, GPS, photo aur AI se bilkul independent hain.

## 90-second demo

| Waqt | Stage par action |
| --- | --- |
| 0–20 sec | Home par shehar/ilaqa select karke existing sample water leak ke paas garbage report banaye (ya `MP-1042` khole). |
| 20–35 sec | Doosre session se usi pile ki sighting ki tasdeeq kare या duplicate suggestion confirm kare. |
| 35–55 sec | Volunteer naam/number ke saath kaam claim kare aur usi shehar ka heat alert aur water/shade demo points dekhe. |
| 55–75 sec | Officer Desk (`/desk`) par Before/After photos compare karke `Confirm resolution` kare (ya reused photo par `Request new photo` dikhaye). |
| 75–90 sec | Usi location ki linked water leak report (`MP-1043`) khole — safai `Resolved` hai jabke paani ka masla abhi `Open` hai, aur header se 1-tap `Emergency help` preview dikhaye. |

# Masail-e-Pakistan (Saaf Karachi) · Website Design

## Screen map

Two top-level destinations are **Home (`/`)** and **Officer Desk (`/desk`)**, plus global header controls for **Light/Dark theme**, **User Profile (Name & Mobile)**, and **1-tap Emergency Help**. Report creation, live street/area search, ticket details, fake-report flagging, and city-scoped heat/water fixtures live inside Home. Organization registration, demo role sign-in, Admin approvals/moderation, and Before/After evidence review live inside Officer Desk.

```mermaid
flowchart TD
  Site[Saaf Karachi] --> Home[Home]
  Site --> DeskHome[Officer Desk]
  Home --> Choose[Report karein]
  Choose --> New[Waste or water report]
  Choose --> Help[Emergency report and contact options]
  Home --> More[Latest reports / View all]
  DeskHome --> Register[Register organization]
  Register --> Approval[Admin reviews registration]
  Approval --> Desk[Organization inbox]
  DeskHome --> Login[Officer sign-in]
  Login --> Desk
  Help --> Fire[Fire brigade]
  Help --> Ambulance[Ambulance]
  Fire --> Dial[Verified service contact or demo preview]
  Ambulance --> Dial
  New --> Ticket[Ticket with original photo and landmark]
  Ticket --> Check[Gemini and photo reuse checks]
  Check --> Desk
  Desk --> Assign[Assign sanitation or water team]
  Assign --> Proof[Officer uploads fresh completion photo]
  Proof --> Compare[Review before and after]
  Compare --> Close[Officer confirms resolution]
  Compare --> Retry[Request clearer evidence]
  Retry --> Proof
  Close --> History[Resident sees proof and ticket history]
```

## Screen designs

Home order: area and Report karein, recent tickets with View all and My reports, then volunteer jobs and local heat/water information. Selecting Fire or Ambulance opens the relevant contact immediately and offers an optional incident report. Saving the report supplies a ticket ID. Contact and dispatch status are separate.

Officer Desk entry offers Sign in and Register organization. Collect organization name, service type, coverage area and contact. Proposed demo roles: platform admin reviews registrations and routes tickets; approved organization staff see their assigned tickets, team and completion evidence. Pending applicants can see their application status.

| Screen | Desktop | Phone | Primary action |
| --- | --- | --- | --- |
| Board (`/`) | Area selector above report list, heat warning and nearby water/shade in side panel | Area then report cards, heat warning above jobs | Report an issue |
| Report | Photo preview beside type, Google Maps pin/GPS/manual area and landmark | Camera or gallery first, then 3-mode location picker & editable fields | Submit or confirm existing sighting |
| Ticket | Original and completion photos side by side, timestamps and status history underneath | Stacked photos labelled Before and After | Follow progress |
| Volunteer | Available jobs and selected job detail | Single job card with distance and current status | Claim cleanup or submit evidence |
| Officer desk (`/desk`) | Inbox at left, ticket and evidence at right. Filters for area, team and review state | Inbox opens a full-width detail view | Assign, request evidence or close |
| Emergency help | Fire brigade and ambulance service cards accessible from header | Visible Emergency help button opens the two choices in one tap | Open phone dialler after choosing service |

Use deep green for the primary action, blue for water and amber for heat. Reserve red for emergency controls. Pair every colour with a text label. Keep keyboard focus visible, photo labels readable, and error messages beside their inputs. Preserve the report draft after upload failure. Provide landmark entry when GPS is unavailable.

## Officer completion & Admin moderation

An assigned officer can take or upload the cleaned-site photo. A volunteer who claimed the job (with Name & Mobile Number) can also submit completion evidence (`Under review`) for officer inspection. Store the original photo, completion photo, SHA-256 photo hashes, ticket ID, uploader role and server upload time. Show both photos side by side. If the site cannot be matched or the original image is reused, block resolution (`409`), flag `reuseFlagged`, and allow the officer to request a new photo while keeping the ticket open. The officer confirms closure (`Resolved`), and any nearby linked water ticket retains its own open status.

Residents can flag suspicious/spam submissions (`mark_fake`) with a reason for review, while permanent report deletion (`admin_delete`) is restricted strictly to **Platform Admin** with a mandatory written proof/reason (`403` for non-admins). In the hackathon build, Officer/Admin roles are demo workspace switches; production deployment requires server-verified Supabase Auth RBAC.

## Image model and dataset

Use Gemini for the first image review. For a Kaggle training experiment, select a dataset with documented image licences and labels, record its version, and add permissioned local clean-street and litter examples. Train a small clean/litter classifier with separate locations for training, validation and testing. Evaluate missed litter and clean streets incorrectly flagged. Compare against Gemini on the same held-out photos. Expose the custom model through the backend only after testing. A clean-looking scene is one piece of evidence. It alone cannot establish where the photo was taken. Dataset images used in demonstrations carry a Sample label.

## Emergency module

Keep emergency contacts reachable without login, location permission, a photo or an AI response. Each contact record needs service type, coverage area, official source and verification date. During judging, use an explicitly labelled dialler preview with no live call. A published directory may open the chosen verified number in the device dialler. On desktop show the number for manual calling. Only a future acknowledged dispatch integration could supply a responder assignment or arrival status.

## Demo acceptance

On two browser sessions, submit a waste ticket, assign it, upload an officer completion photo and see both photos on the resident ticket. Repeat with a reused photo and confirm the officer can request new evidence. Leave a linked leak open. On a phone, open Emergency help from the board and reach either service preview even when Gemini is unavailable.

## Location selection and target frontend

Build both destinations in Next.js. On the report form, offer current location, an adjustable Google Maps pin, and manual area plus landmark. Show the selected place before submission. Keep the manual form available if GPS or Maps is unavailable.

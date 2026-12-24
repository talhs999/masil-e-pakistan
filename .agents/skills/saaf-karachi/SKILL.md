---
name: saaf-karachi
description: Design or implement Saaf Karachi website flows for civic reports, officer completion evidence, photo review and emergency service contacts.
---

Read DESIGN-ARCHITECTURE.md in the project root for screens and current closure rules. Use ARCHITECTURE.md for backend responsibilities and PROJECT-PLAN.md for hackathon priorities.

Keep ticket state, image review and emergency contact actions independent. Persist before/after photos against the same ticket. An officer confirms closure after evidence review. Verify this from a second resident session and check that a linked water ticket stays open.

Treat dataset samples as labelled examples. Evaluate any trained classifier on held-out locations before reporting results. Keep emergency contact access independent of AI; use a dialler preview for demo fixtures.

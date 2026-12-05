# Matchmaking Platform

An event-partnership discovery MVP. Organisers describe an event and its needs; the product ranks potential sponsors, judges, mentors, speakers and strategic partners with explainable fit signals.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS
- Supabase PostgreSQL schema (database integration not wired yet)
- Browser localStorage for demo workspace persistence

## Run locally
Requires Node.js 20.9+.
    npm install
    cp .env.example .env.local
    npm run dev

Open http://localhost:3000.

## Current MVP status
- [x] Event brief form and partner-type selection
- [x] Explainable heuristic ranking
- [x] Save and fit-feedback interactions (browser-local)
- [x] Discovery search, partner-role filters, saved-only view and sorting
- [x] Editable outreach message drafts with copy-to-clipboard
- [x] Partnership pipeline with CSV export
- [x] Local persistence for event brief, shortlist, pipeline stages, feedback, user-added demo profiles and contact notes
- [x] Eleven fictional seeded organisation profiles across multiple categories
- [x] Add, edit and delete user-created demo organisation profiles
- [x] Per-organisation contact notes in the partnership pipeline
- [x] Workspace activity popover and demo reset
- [x] Initial Supabase schema
- [ ] Supabase auth and persistence
- [ ] Verified partner data ingestion
- [ ] Sync workspace, feedback and partnership outcomes to Supabase
- [ ] Outreach and response tracking

All eleven seeded profiles are fictional synthetic demo data, not real organisations. Users can add further local demo records from the directory. Scores are heuristic estimates, not a trained AI model. They do not establish availability or willingness to partner.

## Current interaction limits
The demo stores state in localStorage on the current browser/device. It is not multi-user or cloud-synchronised. Fit feedback applies a small local ranking adjustment; it is not model training. Outreach drafts are never sent automatically.

## Supabase
Create a Supabase project and run supabase/schema.sql in its SQL Editor. Add the project URL and anon key to .env.local. Do not commit secrets. Enable and test row-level security before exposing database tables.

## Product principles
Show evidence for recommendations; distinguish verified facts from inferred fit; measure completed introductions and partnerships rather than sign-ups alone. Never fabricate contacts, sponsorship history or commitments.

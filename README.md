# Matchmaking Platform

An event-partnership discovery MVP. Organisers describe an event and its needs; the product ranks potential sponsors, judges, mentors, speakers and strategic partners with explainable fit signals.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS
- Supabase PostgreSQL (schema included; persistence not wired yet)

## Run locally
Requires Node.js 20.9+.
    npm install
    cp .env.example .env.local
    npm run dev

Open http://localhost:3000.

## Current MVP status
- [x] Event brief form and partner-type selection
- [x] Explainable heuristic ranking
- [x] Save and fit-feedback interactions (client-side only)
- [x] Initial Supabase schema
- [ ] Supabase auth and persistence
- [ ] Verified partner data ingestion
- [ ] Persist feedback and partnership outcomes
- [ ] Outreach and response tracking

Included profiles are illustrative demo data, not real organisations. Scores are heuristic estimates, not a trained AI model. They do not establish availability or willingness to partner.

## Supabase
Create a Supabase project and run supabase/schema.sql in its SQL Editor. Add the project URL and anon key to .env.local. Do not commit secrets. Enable and test row-level security before exposing database tables.

## Product principles
Show evidence for recommendations; distinguish verified facts from inferred fit; measure completed introductions and partnerships rather than sign-ups alone. Never fabricate contacts, sponsorship history or commitments.

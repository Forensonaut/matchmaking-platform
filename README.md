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


## Partner intelligence research dataset (initial batch, 5 Dec 2026)

The first curated research batch is in `data/partner-intelligence.seed.json`. It contains sourced organisation, person and event records for the Greater Manchester university, research, startup and student-event ecosystem.

- Records are linked to source IDs and public URLs.
- Historical event roles are dated/contextual and must not be interpreted as current availability.
- Public professional contact routes are recorded where available; no email addresses are guessed.
- Confidence and verification status are explicit. Secondary social-post evidence is marked for follow-up.
- This is a research seed file; it is not yet wired into the application UI or Supabase.

The additive relational model is in `supabase/migrations/20261205_partner_intelligence.sql`. It separates entities, source evidence, relationships, expertise, contact routes and duplicate-merge review. Apply only after reviewing the migration in a development Supabase project. Do not expose person records publicly until access controls and data-protection review are in place.

The seed data is a starting point, not a complete or exhaustive Manchester directory. Continue adding records only when supported by traceable sources and review uncertain matches before merging.


## Live Partner Intelligence research

The Research workspace runs live, on-demand web searches through Tavily. It does not use a pre-populated partner database and does not persist search results centrally.

### Setup
1. Create a Tavily API key at https://tavily.com/.
2. Copy `.env.example` to `.env.local`.
3. Set `TAVILY_API_KEY=your_key` in `.env.local`. Keep this key server-side; never use a `NEXT_PUBLIC_` prefix or commit the secret.
4. Restart the Next.js development server and open the **Research** workspace.

Each research request runs several complementary Tavily searches, de-duplicates source URLs, and returns source links, excerpts, relevance scores and available publication dates. Open original sources to verify identities, roles and contact routes. The current version presents source results; it does not yet automatically create verified person/organisation dossiers, extract email addresses, or send outreach.

The API route is `app/api/research/route.ts`. It uses Tavily's REST Search endpoint directly and keeps the API key on the server. Search is dynamic and uncached. Tavily's own API coverage, indexing, quotas and site access restrictions apply.

**Deployment security:** before making the research endpoint public, add authentication or an access gate and per-user rate limits/budget controls to prevent API-key credit abuse. Do not expose the endpoint as an unrestricted public search proxy.

# Matchmaking Platform

An event-partnership discovery MVP. Organisers describe an event and its needs; the product ranks potential sponsors, judges, mentors, speakers and strategic partners with explainable fit signals.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS
- Supabase Auth (Google OAuth) and PostgreSQL cloud persistence
- Vercel-ready Next.js application; OpenRouter API credentials remain server-side

## Run locally
Requires Node.js 20.9+.
    npm install
    cp .env.example .env.local
    npm run dev

Open http://localhost:3000.

## Current MVP status
- [x] Event brief form and partner-type selection
- [x] Explainable heuristic ranking
- [x] Save and fit-feedback interactions (Supabase cloud workspace)
- [x] Discovery search, partner-role filters, saved-only view and sorting
- [x] Editable outreach message drafts with copy-to-clipboard
- [x] Partnership pipeline with CSV export
- [x] Per-user cloud persistence for event brief, shortlist, pipeline stages, feedback, user-added/researched profiles and contact notes
- [x] Synthetic demo organisation profiles are filtered from persisted workspace data; reset starts with an empty shortlist
- [x] Add, edit and delete user-created demo organisation profiles
- [x] Per-organisation contact notes in the partnership pipeline
- [x] Workspace activity popover and demo reset
- [x] Initial Supabase schema
- [x] Supabase Google OAuth sign-in and owner-scoped workspace persistence
- [x] Authenticated access to live research API routes
- [ ] Normalised team workspaces and relational partner/evidence records
- [x] Basic per-user monthly search quotas and usage metering (JSONB workspace counter; not concurrency-safe)
- [ ] Outreach and response tracking

All eleven seeded profiles are fictional synthetic demo data, not real organisations. Users can add further demo records; user-created and researched profiles are saved to that user's Supabase workspace. Scores are heuristic estimates, not a trained AI model. They do not establish availability or willingness to partner.

## Current interaction limits
The signed-in workspace is saved to Supabase and syncs across browsers/devices for the same account. Fit feedback applies a small heuristic ranking adjustment; it is not model training. Outreach drafts are never sent automatically. The current persistence layer stores one JSONB workspace document per user; it is not yet a normalised multi-user CRM with shared team workspaces.

## Supabase
Create a Supabase project, enable Google under Authentication → Providers, and run `supabase/migrations/20261205_workspace_state.sql` in the SQL Editor. Configure the project URL and anon/publishable key in `.env.local`. The migration enables RLS and restricts each workspace row to its authenticated owner. Do not expose or use a service-role key in the browser.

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

The Research workspace uses OpenRouter's live web-search plugin with GPT-6 Luna. It does not use a pre-populated partner database and does not persist search results centrally.

### Setup
1. Create an OpenRouter API key at https://openrouter.ai/keys.
2. Copy `.env.example` to `.env.local`.
3. Set `open_router_key=your_key` in `.env.local`. Keep this key server-side; never use a `NEXT_PUBLIC_` prefix or commit the secret.
4. Restart the Next.js development server and open the **Research** workspace.

Each research request sends the event brief and partnership requirements to GPT-6 Luna with live web search enabled. The response follows a structured JSON schema with candidate fit, previous engagements, public professional contacts, verification details and citations. Candidate sources and contact links are restricted to citations returned by OpenRouter; inspect original sources before outreach. Outreach remains an editable draft and is never sent automatically.

The API route is `app/api/research/route.ts`. It uses OpenRouter's chat completions endpoint with `openai/gpt-6-luna` and the live web-search plugin; the API key remains server-side. Search is dynamic and uncached. OpenRouter model availability, web-search coverage, provider quotas and site access restrictions apply.

**Deployment security:** both research endpoints now require a valid Supabase access token. This blocks anonymous use but is not a complete quota/rate-limit system; add per-user usage metering and limits before opening registration publicly.


## Research relevance, profiles and outreach (updated 5 Dec 2026)

### Candidate research and display
- The model analyses mandatory and desirable requirements and ranks candidates by relevance scores from 0 to 100. Scores indicate alignment, not willingness to partner.
- The structured response includes expertise, recommended role, matched and unmatched requirements, mutual benefits, barriers, previous engagements, contact routes and verification sources.
- Candidate records without at least one URL citation from OpenRouter's web search are omitted. Uncited contact URLs and previous-engagement URLs are not displayed, and employment verification requires source text that includes the reported title and company.
- The model is instructed not to invent candidates, credentials or contact details. Its outputs still require human review; a citation supports review but is not a guarantee of accuracy.

### Extraction and saving
- Candidate cards display the model's structured output and source citations directly; there is no separate extraction step.
- Outreach drafts show the intended recipient/contact route, subject, purpose and research context. They are editable and copied manually; Matchwork does not send email.
- **Add to Organisations** adds the research lead to the signed-in user's Supabase workspace and places it in the Shortlisted pipeline stage.
- Saved profile data, source links, evidence excerpts and contacts are included in the cloud workspace record. Research search results that have not been saved as prospects remain temporary.

### Deployment and API-key ownership
- OpenRouter calls are made only from server-side Next.js API routes. The browser never receives the `open_router_key` secret.
- For a single-owner deployment, configure `open_router_key` in the hosting provider's server environment variables (for example, Vercel Project → Settings → Environment Variables), then redeploy. Do not commit the key or expose it with a `NEXT_PUBLIC_` prefix.
- The deployed app uses the configured server key for all users. That means the account owner pays for usage and must monitor quotas. A public deployment must add authentication, per-user rate limits, usage metering and abuse protection before being opened broadly; otherwise visitors could consume the owner's OpenRouter credits.
- For a multi-customer SaaS, choose a deliberate billing model: platform-owned provider key with per-account quotas and cost controls, or customer-provided keys stored encrypted server-side. Never ask users to paste provider secrets into browser code or store them in localStorage.
- Supabase is currently a schema/dependency only. Authentication, RLS policies and database persistence are not wired into the app yet. The next persistence milestone is to save organisations, sources/evidence, contacts, outreach drafts and pipeline state into owner-scoped Supabase tables after auth and row-level security are implemented and tested.


## Supabase authentication and cloud workspace (current implementation)

The application now requires Supabase authentication before opening the workspace. Users sign in with Google through Supabase Auth. Workspace state is stored in `public.workspace_state` as a per-user JSONB document; the browser is no longer the source of truth for event briefs, saved prospects, pipeline stages, feedback, custom organisations or contact notes. Supabase Row Level Security policies restrict each row to its owner.

### Required setup
1. Create a Supabase project.
2. In **Authentication → Providers**, enable Google and configure the Google OAuth client ID/secret.
3. In Google Cloud Console, add the Supabase callback URL shown in the Supabase Google provider settings (normally `https://<project-ref>.supabase.co/auth/v1/callback`) as an authorised redirect URI.
4. In Supabase **Authentication → URL Configuration**, add `http://localhost:3000` and your deployed Vercel origin to the allowed redirect URLs.
5. In the Supabase SQL Editor, run `supabase/migrations/20261205_workspace_state.sql`.
6. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`. These are the project URL and publishable/anon key, not a service-role key.
7. Restart the dev server. Configure the same two variables in Vercel before deployment.

The client uses the Supabase anon key with RLS. No service-role key is required or exposed. Research API routes also validate the signed-in user's Supabase access token before using the server-side OpenRouter key. This is an authentication gate, not a complete quota/rate-limit system; add per-user usage limits before opening registration publicly.

The current cloud workspace is one JSONB document per user. This is a pragmatic persistence milestone, not yet a fully normalised multi-tenant partnership CRM. It gives cross-device persistence and isolation. A later migration can split organisations, people, evidence, outreach and pipeline events into relational tables and add team/workspace membership with explicit sharing permissions. Users do not automatically see one another's private prospects.


## Plan tiers and enforced usage (December 2026)

- Free: 5 successful research searches per calendar month and up to 25 saved prospects.
- Premium (proposed £5/month): 30 successful research searches per calendar month, unlimited saved prospects, and CSV pipeline export.
- Search usage is stored in the signed-in user's Supabase `workspace_state` record. The research API checks the saved plan and usage before performing a search; successful searches increment the monthly counter.
- Premium interest opens the Google Form configured by `NEXT_PUBLIC_PREMIUM_INTEREST_FORM_URL`. Selecting Premium and the one-month trial are demonstrations only: no card details, subscription, trial activation or payment processing.
- The usage counter is a simple per-user workspace JSON value. It is suitable for a demonstration, but concurrent requests can race; replace it with an atomic database quota function before commercial launch.

# Matchmaking Platform

An event-partnership discovery MVP. Organisers describe an event and its needs; the product ranks potential sponsors, judges, mentors, speakers and strategic partners with explainable fit signals.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS
- Supabase Auth (Google OAuth) and PostgreSQL cloud persistence
- Vercel-ready Next.js application; Tavily API credentials remain server-side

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
- [x] Eleven fictional seeded organisation profiles across multiple categories
- [x] Add, edit and delete user-created demo organisation profiles
- [x] Per-organisation contact notes in the partnership pipeline
- [x] Workspace activity popover and demo reset
- [x] Initial Supabase schema
- [x] Supabase Google OAuth sign-in and owner-scoped workspace persistence
- [x] Authenticated access to live research API routes
- [ ] Normalised team workspaces and relational partner/evidence records
- [ ] Per-user search quotas and usage metering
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

The Research workspace runs live, on-demand web searches through Tavily. It does not use a pre-populated partner database and does not persist search results centrally.

### Setup
1. Create a Tavily API key at https://tavily.com/.
2. Copy `.env.example` to `.env.local`.
3. Set `TAVILY_API_KEY=your_key` in `.env.local`. Keep this key server-side; never use a `NEXT_PUBLIC_` prefix or commit the secret.
4. Optionally set `GEMINI_API_KEY=your_key` to enable concise AI-generated source overviews (Gemini 2.5 Flash). Keep it server-side and never commit it. Without this key, the app uses a short extractive fallback summary.\n5. Restart the Next.js development server and open the **Research** workspace.

Each research request runs several complementary Tavily searches, de-duplicates source URLs, and returns source links, excerpts, relevance scores and available publication dates. Open original sources to verify identities, roles and contact routes. The current version can extract source-derived research cards and detect public contact details in extracted text, but it does not establish identity or verify contacts. Outreach remains an editable draft and is never sent automatically.

The API route is `app/api/research/route.ts`. It uses Tavily's REST Search endpoint directly and keeps the API key on the server. Search is dynamic and uncached. Tavily's own API coverage, indexing, quotas and site access restrictions apply.

**Deployment security:** both research endpoints now require a valid Supabase access token. This blocks anonymous use but is not a complete quota/rate-limit system; add per-user usage metering and limits before opening registration publicly.


## Research relevance, profiles and outreach (updated 5 Dec 2026)

### How live results are ranked
- Three complementary Tavily searches discover candidate pages.
- URLs are de-duplicated and each result is scored against terms from the user's research brief and event partner requirements.
- The relevance score is a transparent lexical estimate: term coverage plus a small exact-phrase boost. Tavily's own relevance score is only a tie-breaker.
- Results are labelled Strong match (55+), Potential match (25–54), or Weak match (below 25). Weak matches remain visible rather than being silently discarded.
- This is not semantic AI judgement. Scores can be low for relevant pages that use different terminology and high for pages that repeat keywords without being a useful prospect.

### Extraction and saving
- The profile action extracts every returned search result in batches of up to 12 URLs per Tavily Extract request.
- Cards show an overview, relevance terms, expertise signals, possible contribution signals, public contact details found in extracted text, evidence excerpts and source URLs.
- Identity grouping is based on display-name matching only; multiple pages with the same name are not proof of the same entity.
- Outreach drafts show the intended recipient/contact route, subject, purpose and research context. They are editable and copied manually; Matchwork does not send email.
- **Add to Organisations** adds the research lead to the signed-in user's Supabase workspace and places it in the Shortlisted pipeline stage.
- Saved profile data, source links, evidence excerpts and contacts are included in the cloud workspace record. Research search results that have not been saved as prospects remain temporary.

### Deployment and API-key ownership
- Tavily calls are made only from server-side Next.js API routes. The browser never receives the Tavily secret.
- For a single-owner deployment, configure `TAVILY_API_KEY` in the hosting provider's server environment variables (for example, Vercel Project → Settings → Environment Variables), then redeploy. Do not commit the key or expose it with a `NEXT_PUBLIC_` prefix.
- The deployed app uses the configured server key for all users. That means the account owner pays for usage and must monitor quotas. A public deployment must add authentication, per-user rate limits, usage metering and abuse protection before being opened broadly; otherwise visitors could consume the owner's Tavily credits.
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

The client uses the Supabase anon key with RLS. No service-role key is required or exposed. Research API routes also validate the signed-in user's Supabase access token before using the server-side Tavily key. This is an authentication gate, not a complete quota/rate-limit system; add per-user usage limits before opening registration publicly.

The current cloud workspace is one JSONB document per user. This is a pragmatic persistence milestone, not yet a fully normalised multi-tenant partnership CRM. It gives cross-device persistence and isolation. A later migration can split organisations, people, evidence, outreach and pipeline events into relational tables and add team/workspace membership with explicit sharing permissions. Users do not automatically see one another's private prospects.


### AI-generated source overviews
When `GEMINI_API_KEY` is configured, the extraction endpoint sends a limited excerpt of each extracted webpage to Gemini 2.5 Flash and requests a factual two-sentence overview tailored to the event brief. The prompt explicitly excludes navigation, boilerplate and unsupported claims. The original source links and evidence snippets remain available for verification; the AI overview is a convenience summary, not an independent source or verification. If the key is absent, the endpoint falls back to a short extractive summary. Gemini API quota and availability apply.


## Plan tiers and enforced usage (December 2026)

- Free: 5 successful research searches per calendar month, up to 10 extracted source pages per search, basic heuristic matching, and up to 25 saved prospects.
- Premium (proposed £5/month): 30 successful research searches per calendar month, up to 24 extracted source pages per search, Gemini-generated source overviews, unlimited saved prospects, and CSV pipeline export.
- Search usage is stored in the signed-in user's Supabase `workspace_state` record. The research API checks the saved plan and usage before performing a search; successful searches increment the monthly counter.
- The extraction API reads the saved plan from Supabase before deciding the source-page cap and whether Gemini summaries are enabled.
- Premium interest opens the Google Form configured by `NEXT_PUBLIC_PREMIUM_INTEREST_FORM_URL`. Selecting Premium and the one-month trial are demonstrations only: no card details, subscription, trial activation or payment processing.
- The usage counter is a simple per-user workspace JSON value. It is suitable for a demonstration, but concurrent requests can race; replace it with an atomic database quota function before commercial launch.

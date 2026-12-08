# Matchwork

Matchwork helps event organisers discover potential sponsors, mentors, judges, speakers, researchers and strategic partners. Organisers describe an event and its requirements, then use live web research to identify relevant people and assess the evidence behind each recommendation.

**Live application:** https://matchmaking-platform-vercel-bxxnijgo0-forensonaut.vercel.app  
**Repository:** https://github.com/Forensonaut/matchmaking-platform

## What it does

- Build and edit an event brief with sector, audience, location, partnership type and goals.
- Run live, on-demand partner research using OpenRouter and web search.
- Review candidate profiles, relevance signals, public professional contact routes and source citations.
- Save selected prospects to a private Organisations list.
- Track prospects through a simple pipeline: Shortlisted, Contacted, In conversation and Confirmed.
- Keep contact notes and editable outreach drafts. Messages are copied manually; Matchwork does not send emails.
- Export the pipeline to CSV during early access.

Matchwork is an early-stage MVP. Research recommendations are leads to investigate, not confirmed offers or evidence that a person is available or willing to partner.

## Technology

- Next.js App Router, React and TypeScript
- Tailwind CSS
- Supabase Auth (Google OAuth) and PostgreSQL
- OpenRouter for server-side model and live web-search requests
- Vercel deployment

## Local development

Requires Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

Useful checks:

```bash
npm run typecheck
npm run build
```

## Environment variables

Set these in `.env.local` for local development and in the hosting provider's server environment for deployment.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key |
| `open_router_key` | Server-side OpenRouter API key |
| `NEXT_PUBLIC_PREMIUM_INTEREST_FORM_URL` | Public Google Form opened for Premium interest |

The OpenRouter key is a server-side secret. Do not prefix it with `NEXT_PUBLIC_`, commit it, or expose it in browser code. Never use a Supabase service-role key in the client. The checked-in `.env.example` contains placeholders, not working credentials.

## Launch branch setup

Before deploying this version, apply `supabase/migrations/20261208_research_usage.sql` **after** the workspace migration. Research intentionally fails closed if the quota function is unavailable. Every account has 5 monthly research attempts during early access, plus a global 100-attempt daily cap. Failed provider attempts count because they may incur costs. Premium interest does not unlock additional research. Configure a separate OpenRouter spending cap before public promotion. `OPENROUTER_MODEL` optionally overrides the existing model identifier.

The pipeline now supports manually scheduled follow-up dates, a current-stage snapshot, and CSV export including follow-ups, notes and source URLs. These are user-recorded stages, not verified conversion rates.

## Supabase setup

1. Create a Supabase project and enable Google under **Authentication → Providers**.
2. Configure the Google OAuth client using the callback URL shown by Supabase.
3. In **Authentication → URL Configuration**, allow the local development URL and deployed application URL as redirect destinations.
4. Run `supabase/migrations/20261205_workspace_state.sql` in the Supabase SQL Editor.
5. Add the Supabase URL and publishable/anon key to `.env.local` and the Vercel project environment.
6. Add `open_router_key` as a server-side environment variable in Vercel, then redeploy after changing deployment environment variables.

The migration creates `public.workspace_state`, a per-user JSONB workspace table protected by Row Level Security (RLS). Each authenticated user can access only their own row. Google sign-in is handled by Supabase Auth.

## Data and privacy model

- Authentication accounts are managed by Supabase Auth.
- Event briefs, saved prospects, pipeline stages, feedback, custom organisations and contact notes are stored in the signed-in user's `workspace_state` record.
- Each user's workspace is private to that account under the current RLS policies. There are no shared team workspaces.
- Live research results are temporary until a user saves a prospect. Saved profiles include the available profile data and source evidence.
- Research requests send the submitted event brief and search preferences to the configured OpenRouter service for processing.
- Outreach drafts are not sent automatically.

The workspace is currently one JSONB document per user, not a normalised multi-tenant CRM. Team sharing, relational partner/evidence records and outreach-response tracking are not implemented.

## Research and matching caveats

- Research is dynamic and depends on OpenRouter model availability, web-search coverage, provider quotas and website access.
- Candidate information and contact routes must be checked against the cited original sources before outreach. Citations support verification; they do not guarantee accuracy.
- Relevance scores indicate estimated alignment with the event requirements. They are not probabilities of a successful partnership.
- The dashboard's fit signals include heuristic matching. They are not a trained model and feedback does not train an AI system.
- Research results are not a centrally maintained or exhaustive partner directory.

## Plans and usage limits

The current demonstration tiers are:

| Plan | Research searches | Saved prospects |
| --- | ---: | ---: |
| Free / early access | 5 attempts per calendar month | Up to 25 |
| Premium (proposal) | 30 per calendar month (not active) | Unlimited in demo |

Premium is a proposed £5/month tier. The current Premium interest form is a lead-collection flow only: there is no payment processing, paid subscription, card collection or activated one-month trial.

Research usage is stored in the protected `research_usage` table and reserved atomically before the provider request. The deployment owner also pays for OpenRouter usage, so provider spending and abuse controls must be monitored.

## Project status

Implemented:
- Google authentication and owner-scoped Supabase workspace persistence
- Event brief and partner discovery interface
- Live, authenticated research API
- Saved prospects, pipeline stages, contact notes and CSV export
- Per-user monthly research usage limits
- Editable outreach drafts

Not implemented:
- Shared team workspaces and role-based collaboration
- Normalised relational CRM for partners, people and evidence
- Production monitoring and provider-level spend limits
- Outreach sending and response tracking
- Real Premium billing or subscription activation

## Security notes

- Keep all provider secrets in server-side environment variables.
- Keep `.env.local` out of version control; it is covered by `.gitignore`.
- Do not share access tokens, refresh tokens, OAuth client secrets or API keys in issues, commits or screenshots.
- Review source citations and public professional contact information before using it for outreach.

# Matchwork — teammate debugging handoff

Repository: https://github.com/Forensonaut/matchmaking-platform  
Default branch: `main`  
Checkpoint at handoff: `36785bc` (the handoff document itself will be a later commit).

## 1. Product summary

Matchwork is an event-partnership discovery MVP. An organiser enters an event brief and searches for potential sponsors, mentors, judges, speakers and strategic partners. The app discovers public webpages, ranks search results with a transparent heuristic, extracts evidence/contact signals, and lets the user save prospects into a private pipeline.

This is a research assistant, not a verified partner database. Search results, identity matches, relevance scores and public contact details require human verification.

## 2. Stack and local setup

- Next.js 15 App Router, React 19, TypeScript, Tailwind CSS.
- Supabase Auth (Google OAuth) and Postgres.
- Tavily Search and Extract APIs called from server-side route handlers.
- Deployment target: Vercel.

Requirements: Node.js 20.9+.

```bash
git clone https://github.com/Forensonaut/matchmaking-platform.git
cd matchmaking-platform
npm install
cp .env.example .env.local
# Fill in the values in .env.local using a local editor.
npm run dev
```

Run checks before submitting changes:

```bash
npm run typecheck
npm run build
```

The public landing page is `/landing`; `/` redirects there. The signed-in workspace is `/dashboard`.

## 3. Environment variables

Copy `.env.example` to `.env.local`. Use placeholders only in GitHub. Never commit `.env.local`, real API keys, OAuth client secrets, Supabase service-role keys or production credentials.

Required for the current app:

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase anon/publishable key (not service-role).
- `TAVILY_API_KEY`: server-side Tavily key. Do not prefix with `NEXT_PUBLIC_`.

Optional/configured:

- `NEXT_PUBLIC_PREMIUM_INTEREST_FORM_URL`: Google Form for Premium interest; currently defaults to the public form in `.env.example`.

Gemini: AI-generated summaries are not a supported/reliable feature at this handoff. Do not spend time debugging Gemini or promise AI summaries in product copy. No Gemini key is required for the supported flow.

Google OAuth credentials are configured in Supabase Authentication → Providers, not as frontend environment variables. Google Cloud must allow the Supabase callback URI shown by Supabase. Supabase Auth → URL Configuration must allow local and deployed app redirect URLs.

After changing `.env.local`, restart Next.js.

## 4. Supabase setup

1. Create/use a Supabase project.
2. Enable Google in Authentication → Providers and configure Google OAuth client credentials.
3. Add the Supabase callback URL to Google Cloud's authorised redirect URIs.
4. In Supabase Authentication → URL Configuration, allow `http://localhost:3000` and the Vercel production/preview URLs that will be used.
5. Run `supabase/migrations/20261205_workspace_state.sql` in the Supabase SQL Editor.
6. Configure the Supabase URL and anon/publishable key in `.env.local`.

The current data model stores one JSONB `workspace` document per authenticated user in `public.workspace_state`. RLS policies use `auth.uid() = user_id`. The browser uses the anon key; no service-role key should be added to the client.

## 5. Main code map

- `app/page.tsx`: root redirect to `/landing`.
- `app/landing/page.tsx`: public marketing/landing page.
- `app/dashboard/page.tsx`: authenticated workspace, event brief, research UI, saved prospects, pipeline, settings and plan selection.
- `app/api/research/route.ts`: authenticated Tavily search, deduplication, heuristic relevance scoring and monthly plan limit check.
- `app/api/research/extract/route.ts`: authenticated Tavily extraction, concise extractive summary, evidence snippets and public contact-route detection.
- `lib/supabase/auth.ts`: validates the bearer token with Supabase Auth `getUser(token)`.
- `supabase/migrations/20261205_workspace_state.sql`: per-user JSONB workspace table and RLS.
- `.env.example`: safe environment template.

## 6. Supported plan behaviour

Current demonstration tiers:

| Feature | Free | Premium |
|---|---:|---:|
| Successful research searches/calendar month | 5 | 30 |
| Extracted source pages/search | 10 | 24 |
| Saved prospects | 25 | Unlimited |
| CSV pipeline export | No | Yes |
| AI summaries | Not offered | Not offered |

Premium interest/trial and £5/month are visual demonstrations only. No payment processor, card collection, subscription or real trial is connected. Premium interest opens the Google Form. Do not represent this as a paid subscription.

Research usage is stored in the user's `workspace_state` JSONB record. The research API checks plan and usage server-side. The current counter uses a read-then-upsert pattern and is not atomic: concurrent requests can race. Replace with an atomic Postgres RPC/transaction before public commercial launch.

The UI also checks limits for user experience, but server-side checks are the security boundary. Do not trust plan values sent by the browser; the API should read the persisted workspace.

## 7. Research flow

1. Dashboard calls `supabase.auth.getSession()` and sends the access token as `Authorization: Bearer <token>`.
2. `getAuthenticatedUser()` validates the token using Supabase Auth.
3. Search API loads the caller's `workspace_state` row under RLS and checks the plan quota.
4. It sends three complementary searches to Tavily, deduplicates URLs, computes a lexical relevance score and returns results.
5. Dashboard sends source URLs to the extraction endpoint in batches.
6. Extraction endpoint checks the persisted plan and applies 10/24 source cap; Tavily Extract returns source text.
7. The UI shows profiles/evidence and allows prospects to be saved to the user's Supabase workspace.

Relevance scores are keyword-coverage heuristics, not probabilities or model judgements. Displayed source identity may be inferred from page title and may not represent a verified person/organisation. Email/contact routes are scraped from public text and must be checked.

## 8. Known limitations / debugging priorities

### A. Gemini summaries
Known unresolved issue. Treat AI summaries as disabled/not offered. The extraction endpoint has experimental Gemini code paths; do not rely on them. The intended supported overview is the short extractive summary from the source text. If touching this area, ensure no UI or plan copy promises AI summaries.

### B. JWT / Supabase errors
A previous bug incorrectly parsed the bearer token. Both research API routes now use a whitespace-aware Bearer match, and the current shared helper calls `supabase.auth.getUser(token)`. If `JWT cryptographic operation failed` reappears:
- Confirm the browser request sends only the current session's `access_token`, not the full `Bearer ...` string.
- Confirm `.env.local` and Vercel use the URL and anon key from the same Supabase project.
- Check that local dev server was restarted after env changes.
- Check browser network request Authorization header (never paste the token into issues/chat).
- Check Supabase project/API key rotation history and ensure old/new keys are not mixed.
- Avoid logging or sharing access tokens, refresh tokens or API keys.

### C. Search does not return suggestions
Debug in this order:
1. Browser DevTools → Network → `POST /api/research`; inspect status and JSON error (redact secrets).
2. Check Next.js terminal for route errors.
3. Verify active session exists and request has Bearer access token.
4. Verify Supabase URL/key pair and `workspace_state` migration/RLS.
5. Verify `TAVILY_API_KEY` is present server-side and valid.
6. Check Tavily 401 (key), 429 (quota/rate limit), and provider errors.
7. If search returns results but cards do not appear, inspect `POST /api/research/extract`, its source list, status and Tavily Extract failures.

### D. Workspace persistence
The app expects `public.workspace_state` and owner-scoped RLS. If workspace load/save fails, check migration execution and policies. Never fix this by putting a service-role key in the browser or disabling RLS.

### E. Test/demo data
The workspace reset path clears saved prospects/stages and related workspace state. Check current dashboard initial state before changing seed behaviour; do not reintroduce fictional default prospects. Distinguish any illustrative landing-page graphics from real search results.

### F. Build and runtime
Run both `npm run typecheck` and `npm run build`. A successful build does not prove OAuth, Supabase, Tavily or Vercel environment settings work. Test the complete live flow after deploy.

## 9. Manual QA checklist

- [ ] Fresh clone installs with `npm install`.
- [ ] Landing page opens at `/` and `/landing`.
- [ ] Landing CTA opens `/dashboard`.
- [ ] Google sign-in returns to `/dashboard`.
- [ ] First sign-in creates/loads an empty private workspace.
- [ ] Event brief criteria can be completed and saved.
- [ ] Free user can search within 5/month.
- [ ] Sixth Free search is blocked with a clear message.
- [ ] Free extraction is capped at 10 pages/search.
- [ ] Premium demonstration selection permits 30/month and 24 pages/search.
- [ ] Save prospect writes to Supabase and survives refresh/sign-in.
- [ ] Free cap of 25 saved prospects is enforced.
- [ ] Premium CSV export works; Free export is blocked.
- [ ] Pipeline stage and notes persist.
- [ ] Premium interest opens the Google Form.
- [ ] No API key or auth token appears in browser bundles, Git history or logs.
- [ ] No AI summaries are advertised as an available feature.
- [ ] Production build and Vercel preview are tested.

## 10. Contribution rules

- Work on a feature branch; do not force-push to `main`.
- Pull latest `main` before branching.
- Keep provider keys server-side and out of commits.
- Keep Supabase RLS enabled.
- Do not invent source facts, identities, contact details or partnership history.
- Include reproduction steps and test output in pull requests.
- State clearly what was tested and what remains unverified.

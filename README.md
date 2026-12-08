# Matchwork — partnership intelligence

Matchwork helps event teams discover potential sponsors, mentors, judges, speakers and collaborators through live web research and manage a private partnership pipeline.

## Version 2
- Redesigned public site and authenticated dashboard, responsive navy/violet visual system, CSS motion and reduced-motion support.
- Google, email and SMS passwordless account entry (provider setup required).
- AI research mode with sponsor, expert, evidence-first and balanced focus; research uses OpenRouter and source-backed results.
- Saved prospect directory, follow-up dates, pipeline overview, premium CSV export.
- Stripe-hosted checkout, first three calendar months free for eligible subscribers, then £5/month, payment method required. Billing portal and signed webhook; provider setup and test validation required.
- Protected monthly research quota: 5 Free, 30 Premium, global 100 attempts/day.

See [v2 launch checklist](docs/V2_LAUNCH.md) for required migrations, environment, auth, Stripe and deployment setup. Do not commit secrets.

## Local development
Node 22 recommended. Run `npm ci`, copy `.env.example` to `.env.local` and populate your own keys. Run `npm run test`, `npm run typecheck`, `npm run build`, `npm run dev`.

## Caveats
Research returns potential leads, not guaranteed partnerships. Citation excerpts are not proof of all model claims. Verify candidates and contact details before outreach. Scores are estimates, not probabilities. No automatic email sending. Workspaces are private per user and not team-shared. Billing is not live until the provider configuration and test checkout are complete.

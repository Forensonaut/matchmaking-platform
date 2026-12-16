# Matchwork v2 launch checklist

## Local test
Pull the launch-readiness branch. Use Node 22 and npm ci, then npm run test, npm run typecheck, npm run build, npm run dev. Root and /landing render the same new public experience.

## Supabase
Apply the previous workspace and research-usage migrations, then supabase/migrations/20261208_billing.sql. In Vercel and locally configure SUPABASE_SERVICE_ROLE_KEY as server-only. Do not use NEXT_PUBLIC_ for it. The research route requires this key for protected quota reservation. After v2 is successfully deployed, revoke the legacy zero-argument reservation RPC from authenticated users using the command at the end of the migration.

Enable Email in Authentication providers. For email codes, edit the Confirm signup and Magic Link email templates to include {{ .Token }} (or keep the confirmation link). Configure production custom SMTP and approved redirect URLs including /dashboard, localhost and Vercel preview where appropriate. Enable Phone and configure a supported SMS provider, rate limits and bot protection before offering phone sign-in publicly. Google remains supported. Phone accounts are distinct unless explicitly linked; don't assume accounts merge automatically.

## Stripe — TEST MODE FIRST
1. In Stripe test mode create a recurring product price, GBP 5.00, every month; copy price ID (price_...).
2. Configure Stripe Customer Portal with payment method updates and cancellation enabled. Enable trial ending / renewal notices. Review legal terms, tax treatment and refund policy before live mode.
3. Add server-only STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, APP_URL (trusted site origin; local http://localhost:3000) to .env.local or Vercel, alongside Supabase service-role key. Use a test Stripe secret, not a live key until verified.
4. Register webhook at APP_URL/api/billing/webhook with checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed. Use Stripe CLI forwarding for localhost and its signing secret. Do not mix test and live events/keys/data.
5. Sign in, open Settings, select Start three-month free trial. Checkout requires a payment method and specifies renewal; verify Stripe test payment, return to Settings, confirm trialing and 30 monthly attempts. Use a Stripe test clock or test events to verify trial end, successful renewal, failed payment and cancellation; verify webhook signatures and repeated checkout requests.
6. Configure a hard OpenRouter budget. Free is 5 attempts per calendar month, Premium trial/active is 30; global cap is 100 attempts per day. Provider failures count against attempts because costs can still be incurred. Measure real cost before marketing the £5 tier.

Trial is one per billing account, ending three calendar months from checkout reservation (up to an hour before completion). Returning subscribers do not receive another trial. Card details are hosted by Stripe. Current entitlement is active/trialing and not expired; past_due or unpaid falls back to Free. Research and saved-prospect limits are database-enforced. CSV export is a UI convenience gate, not a restriction on accessing your own data. Existing saved prospects are retained on downgrade. Never use real card details in test mode.

## Smoke tests
- Fresh incognito window: landing, email OTP, Google, SMS once configured; sign out, try another account, check no workspace leakage.
- Desktop/mobile dashboard; AI mode prompts and focus options; research, save source, follow-up, pipeline, CSV.
- Free and trial quota boundaries; verify direct client cannot write billing state. Check global quota and timeout.
- Stripe test checkout, cancellation, portal, failed payment and signed webhook replay.
- Confirm build and deployment logs and scan for secrets before merging.

No production migrations or provider configuration are applied automatically. Do not publish until tests and integrations pass. The latest migration includes the prospect-cap trigger and billing snapshot reconciliation; rerun the whole idempotent file if an earlier v2 draft was applied.

## Auth setup correction
Use the HTML in `supabase/templates/sign-in-code.html` in BOTH Confirm signup and Magic Link templates in Authentication > Email Templates. Set the subject to Your Matchwork sign-in code. Keep the production Site URL; add exact http://localhost:3000/dashboard and your preview/production dashboard URL under Redirect URLs. OTP codes are typed into the original environment and do not redirect. Existing magic links won't turn into codes; request a new email. Built-in SMTP is restricted; configure custom SMTP for external users. Set NEXT_PUBLIC_PHONE_AUTH_ENABLED=true only after SMS delivery and rate limits are configured. Google remains available.

Run `npm run env:check` to see which variables are present without printing values. For Stripe use a separate Supabase test project (apply all migrations there) and test-mode credentials; never point test Stripe at the live billing database. Local/preview use test keys, production requires live keys and BILLING_ALLOW_LIVE=true. No additional migration is required for this auth patch.

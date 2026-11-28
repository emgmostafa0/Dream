# Deployment setup

## Local

1. Install Node.js 20.9+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add `NEXT_PUBLIC_SUPABASE_URL` and the project's publishable key to enable the server client. The project URL is `https://skkfcqfjoihpbxkrlfux.supabase.co`.
5. If using a direct PostgreSQL connection with the CLI or psql, add `SUPABASE_DB_URL` to the untracked `.env.local` using `postgresql://postgres:<URL_ENCODED_DATABASE_PASSWORD>@db.skkfcqfjoihpbxkrlfux.supabase.co:5432/postgres`. Percent-encode special characters in the password. Never commit or print the value.
6. Run `npm run dev`.

## Supabase

The configured project ref is `skkfcqfjoihpbxkrlfux`. Review and apply `0001_dream_core.sql`, `20261128144024_customer_scoped_price_read.sql`, and `20261128145338_transactional_wholesale_order.sql`, then test RLS before adding business data. The two follow-up migrations have not yet been applied to the hosted project. Configure Auth redirect URLs and email verification. Google OAuth, Storage buckets and policies require provider/project configuration and are not enabled by this repository yet.

## Vercel

Import the repository into Vercel and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL` per environment. Add server-only secrets only when a reviewed server workflow needs them. Configure matching Supabase Auth redirect URLs, then deploy a preview and verify auth, RLS and storage before production. No Vercel project or deployment has been created from this workspace.

## Production gate

Checkout creates orders only after both follow-up migrations are applied; no payment is collected and stock is not reserved. Do not use production for real order fulfillment until migrations, role-specific RLS tests, stock reservation, payment review, business/legal settings and operational backups are reviewed and verified.

# Deployment setup

## Local

1. Install Node.js 20.9+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add `NEXT_PUBLIC_SUPABASE_URL` and the project's publishable key to enable the server client. The project URL is `https://skkfcqfjoihpbxkrlfux.supabase.co`.
5. If using a direct PostgreSQL connection with the CLI or psql, add `SUPABASE_DB_URL` to the untracked `.env.local` using `postgresql://postgres:<URL_ENCODED_DATABASE_PASSWORD>@db.skkfcqfjoihpbxkrlfux.supabase.co:5432/postgres`. Percent-encode special characters in the password.
6. Run `npm run dev`.

## Supabase

The configured project ref is `skkfcqfjoihpbxkrlfux`. Review and apply `supabase/migrations/0001_dream_core.sql`, then test RLS before adding business data. Configure Auth redirect URLs and email verification. Google OAuth, Storage buckets and policies require provider/project configuration and are not enabled by this repository yet.

## Vercel

Import the repository into Vercel and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL` per environment. Add server-only secrets only when a reviewed server workflow needs them. Configure matching Supabase Auth redirect URLs, then deploy a preview and verify auth, RLS and storage before production. No Vercel project or deployment has been created from this workspace.

## Production gate

Do not enable checkout or financial actions until transactional pricing/stock functions, receipt storage, payment review, authorization tests, business/legal settings and operational backups are implemented and verified.

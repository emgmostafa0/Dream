# DREAM project progress

## Route and Supabase repair — 2026-11-28

- Connected the homepage, product catalog, categories, category/product details, offers, account, order history/details, and customer payment history to live Supabase reads with empty/error states.
- Added browser sign-in/sign-out and password recovery flows through Supabase Auth; registration confirmation callback supports safe internal redirects.
- Added staff-gated administration reads for existing schema areas, product/category create and update forms with server-side role checks, and clear placeholders for ERP units that have no tables in the current schema.
- Added cart and checkout pages. The cart holds temporary item selections in browser storage; it does not store orders, prices, payments, or stock. Checkout submits to a transactional Supabase RPC which derives prices server-side.
- Applied the customer-scoped price and transactional order migrations to the hosted project; verified the migration ledger.
- Added and applied migrations for `super_admin`, profile role column protection, verified primary-account provisioning, and branches/warehouses RLS policies.
- Revoked Data API execution on the managed `rls_auto_enable()` SECURITY DEFINER event-trigger function after the hosted Security Advisor flagged it.
- Added centralized auth state and Next.js Proxy session refresh. The verified primary account now has `super_admin` in `profiles`.
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass. Role/RLS checks confirm super admin access, deny a random user admin access, and deny authenticated updates to the profile role column.

### Remaining release blockers

- Exercise real sign-in, email confirmation, recovery, and role-specific staff flows with test mailboxes before production release.
- Checkout does not reserve stock, apply shipping/discounts, collect payments, or send confirmations. Payment receipt and review workflows are absent.
- Supplier/purchase, accounting, invoices, returns, employee/permission, cashbox/expense, notifications, and reporting tables/workflows do not exist in migration 0001; their routes report this rather than invent data.
- Real mailbox signup/recovery, interactive browser console/network checks, all-role CRUD authorization, and production deployment remain unverified.

## Authentication and super admin — 2026-11-28

- Root cause and remediation are documented in `AUTH_AUDIT.md` and `AUTH_FIX_REPORT.md`.
- `eng.mostafaayman001@gmail.com` is confirmed in Supabase Auth and has the protected `super_admin` role. Setup instructions are in `ADMIN_SETUP.md`.
- Permissions and SQL verification are recorded in `PERMISSIONS_AUDIT.md`.
- No password was changed. Real browser sign-in was not tested because no password was provided.

## Completed in this phase

- Inspected the empty workspace and created a Next.js App Router, TypeScript and Tailwind application.
- Added the provided DREAM logo and Arabic RTL brand landing page.
- Added square browser, Apple and Android app icons generated from the DREAM logo, plus an installable PWA manifest and a public-shell service worker.
- Added a startup install prompt whose DREAM logo starts browser installation; the prompt stays hidden in installed mode and returns on the next site opening if installation was skipped.
- Added initial storefront routes for product catalog, categories, offers, about, contact, FAQ, wholesale policy, privacy and terms.
- Added registration and account page shells that disclose disabled submission/auth rather than falsely claiming persistence.
- Added order tracking and initial admin overview/section shells with honest empty states.
- Added a Supabase server client factory that returns `null` when public project configuration is missing.
- Added initial PostgreSQL tables and RLS policies for profiles, business accounts, tiers, catalog, price lists, warehouses, inventory, orders, payments and audit log.
- Added required setup/schema/security/deployment documentation.

## Not implemented yet

- Supabase URL and publishable key are configured locally in `.env.local`; keep secrets out of source control. Google OAuth and storage buckets/policies remain pending.
- Checkout creates orders through a transactional RPC with server-derived prices and idempotency, but does not reserve stock, apply shipping/discounts, collect payments, or send confirmations.
- Product/category forms exist; pricing CRUD, customer approval actions, and employee/role management UI remain incomplete.
- Suppliers, purchases, sales invoices, accounting ledger, cashboxes, expenses, reports and notifications do not yet have complete data workflows. Branch and warehouse tables exist, but operational records are not populated.
- Hosted migrations are applied. RLS has been checked for the super admin and a random user; testing every customer and staff role with separate identities remains pending.
- Payment gateway, payment receipt upload, email/SMS, and localization switcher/English translations remain pending.
- Production deployment and legal approval of policy pages.

## Important files

- `src/app/page.tsx`: DREAM landing page
- `src/app/register/page.tsx`: business registration and email-confirmation flow
- `src/app/account/page.tsx`: authentication and account page
- `src/components/auth-provider.tsx`: shared browser auth/session state
- `src/proxy.ts`: Next.js request-time Supabase session refresh
- `src/app/admin`: role-gated administration routes
- `supabase/migrations/0001_dream_core.sql`: initial schema/security migration
- `dream-logo.png`: supplied company logo

## Database tables in migration 0001

`profiles`, `customer_tiers`, `business_accounts`, `categories`, `products`, `product_images`, `price_lists`, `product_prices`, `branches`, `warehouses`, `inventory_balances`, `inventory_movements`, `orders`, `order_items`, `payments`, `audit_log`.

## Known limitations / required configuration

- No `service_role` key is needed by the current UI. Never expose it to the browser.
- Supabase Security Advisor reports leaked-password protection disabled in Auth; enable this project setting before production.
- Exercise real mailbox signup/recovery and all staff/customer roles before production. No password was changed during this task.
- Set real company contact information, legal text, product catalog, tax/shipping rules, currency and payment details.

## Next step

Complete real-mailbox and all-role authorization tests, finish remaining ERP workflows, then deploy to production.

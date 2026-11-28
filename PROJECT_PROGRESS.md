# DREAM project progress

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

- Supabase project URL is known (`skkfcqfjoihpbxkrlfux`); the publishable API key and database password are not yet configured. Auth screens/actions, Google OAuth, storage buckets/policies and environment secrets remain pending.
- Transactional order creation with server-derived prices, stock checks/reservation, order status transition guard, and idempotency.
- Product/category/pricing/admin CRUD, customer approval actions and employee permissions UI.
- Suppliers, purchases, sales invoices, accounting ledger, cashboxes, expenses, branches/employee management, reports and notifications.
- Working cart, payment receipt uploads, payment gateway, email/SMS, localization switcher/English translations.
- Database migration execution and RLS verification against a live Supabase project.
- Production deployment and legal approval of policy pages.

## Important files

- `src/app/page.tsx`: DREAM landing page
- `src/app/register/page.tsx`: registration shell; submit intentionally disabled pending database setup
- `src/app/account/page.tsx`: sign-in shell; authentication intentionally disabled pending configuration
- `src/app/admin`: initial administration navigation shell
- `supabase/migrations/0001_dream_core.sql`: initial schema/security migration
- `dream-logo.png`: supplied company logo

## Database tables in migration 0001

`profiles`, `customer_tiers`, `business_accounts`, `categories`, `products`, `product_images`, `price_lists`, `product_prices`, `branches`, `warehouses`, `inventory_balances`, `inventory_movements`, `orders`, `order_items`, `payments`, `audit_log`.

## Known limitations / required configuration

- The project URL is already in `.env.local`; add the publishable API key from the Supabase project's Connect dialog.
- Add the database password URL-encoded to `SUPABASE_DB_URL` only if CLI/psql access is needed. Do not send or commit the password.
- Review and apply the migration in a non-production Supabase project first; exercise RLS with anon, customer and staff identities.
- No `service_role` key is needed by the current UI. Never expose it to the browser.
- Add secure transactional database functions before permitting checkout, payments or inventory writes.
- Set real company contact information, legal text, product catalog, tax/shipping rules, currency and payment details.

## Next step

Configure a Supabase development project, apply and verify the migration, then implement server-side registration and staff/customer authorization before enabling any form submission or checkout.

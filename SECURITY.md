# Security notes

- RLS is enabled on all tables in migration `0001_dream_core.sql`.
- The migration revokes implicit `anon`/`authenticated` table grants, then grants the minimum Data API privileges needed for the listed policies. Role grants and RLS are separate controls; review both when adding tables.
- Anonymous users can read only active categories/products. Approved signed-in customers can read prices attached to their tier or account after migration `20261128144024_customer_scoped_price_read.sql` is applied.
- New business accounts are created in `new` status without a tier. Customers cannot set their own approved status through the registration policy.
- Staff roles are stored in `profiles.role`; the auth trigger assigns only `customer`. Privileged role assignment must be a protected server/admin operation.
- Migration `20261128145338_transactional_wholesale_order.sql` enables order creation via an invoker RPC. It derives prices in the database, validates approval and minimums, writes snapshots atomically, and uses an idempotency key. Do not create orders through direct client INSERT.
- Payment receipt upload, payment approval, stock movement RPCs, rate limiting and MFA are not implemented. Hosted Auth has email confirmation enabled, but registration and confirmation have not been tested with a real mailbox.
- Hosted migrations through `20261128153252` are applied. `super_admin` is reserved by database triggers for the verified primary Auth identity; authenticated clients cannot update `profiles.role`.
- SQL claim checks confirmed the reserved account passes administrative role policies, a random user does not, and authenticated has no UPDATE privilege on the role column.
- The managed `public.rls_auto_enable()` DDL event trigger remains enabled, but execution is revoked from `PUBLIC`, `anon`, and `authenticated`. Security Advisor still reports leaked-password protection disabled in Auth; enable it in project Auth security settings before production.
- Role-check helpers are in the non-exposed `private` schema and executable by authenticated users for RLS checks. The Auth profile trigger is not executable through the Data API.
- Supabase secret/service-role keys bypass RLS. Keep them server-only and out of browser bundles, logs and committed files. The app currently uses only a publishable key.

## Before production

1. Apply migrations to a disposable project and test anon, unapproved customer, approved customer and each staff role.
2. Confirm customers cannot read other accounts, customer-specific prices, receipts, or internal notes.
3. Restrict storage bucket MIME types and size; use private buckets and signed URLs for receipts.
4. Add server-side input schemas, authorization checks, audit writes and rate limits to all mutations.
5. Review security definer functions, `search_path`, grants and transaction isolation before granting execution.

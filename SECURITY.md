# Security notes

- RLS is enabled on all tables in migration `0001_dream_core.sql`.
- The migration revokes implicit `anon`/`authenticated` table grants, then grants the minimum Data API privileges needed for the listed policies. Role grants and RLS are separate controls; review both when adding tables.
- Anonymous users can read only active categories/products. Approved signed-in customers can read prices attached to their tier or their account.
- New business accounts are created in `new` status without a tier. Customers cannot set their own approved status through the registration policy.
- Staff roles are stored in `profiles.role`; the auth trigger assigns only `customer`. Privileged role assignment must be a protected server/admin operation.
- There are deliberately no client INSERT policies for orders, order items or payments. Their creation requires audited transactional RPCs.
- Payment receipt upload, payment approval, stock movement RPCs, rate limiting, email verification and MFA are not yet implemented or tested.
- Role-check helpers are in the non-exposed `private` schema and executable by authenticated users for RLS checks. The Auth profile trigger is not executable through the Data API.
- Supabase secret/service-role keys bypass RLS. Keep them server-only and out of browser bundles, logs and committed files. The app currently uses only a publishable key.

## Before production

1. Apply migrations to a disposable project and test anon, unapproved customer, approved customer and each staff role.
2. Confirm customers cannot read other accounts, customer-specific prices, receipts, or internal notes.
3. Restrict storage bucket MIME types and size; use private buckets and signed URLs for receipts.
4. Add server-side input schemas, authorization checks, audit writes and rate limits to all mutations.
5. Review security definer functions, `search_path`, grants and transaction isolation before granting execution.

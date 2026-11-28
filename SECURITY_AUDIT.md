# Security audit

- No service-role key is referenced in browser code; browser and server clients use the public publishable/anon key.
- Admin pages verify the authenticated user and `profiles.role`; write server actions repeat role checks and validate data with Zod.
- Return-to paths are constrained to same-origin absolute paths.
- Catalog data is limited to active products/categories by RLS; prices are only shown to signed-in approved accounts in the app. Customer price RLS is pending migration application.
- Order RPC is `SECURITY INVOKER` (default), has a fixed empty search path, is executable only by `authenticated`, and derives totals from database pricing. Its SQL is not yet database-tested or deployed.
- Checkout does not create payments or reserve stock. Do not treat an order as paid or inventory-allocated.
- Remaining checks: migration execution, anon/unapproved/approved/staff RLS matrix, email callback test, rate limiting, payment storage policies, and audit trails for privileged mutations.

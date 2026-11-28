# DREAM route and integration audit

Audit date: 2026-11-28. Scope: existing Next.js 16 app, Supabase integrations, requested storefront/admin route inventory.

## Route map

| Routes | Status | Data / behavior |
| --- | --- | --- |
| `/` | Connected | Active categories and products from Supabase |
| `/products`, `/products/[id]`, `/categories`, `/categories/[id]`, `/search`, `/offers` | Connected | Published catalog; search redirects to catalog; approved price views depend on unapplied RLS migration |
| `/cart`, `/checkout` | Partial | Temporary cart selection in browser storage; checkout calls unapplied atomic RPC; no payment or stock reservation |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback` | Partial | Auth screens and server callback; real email confirmation/recovery round-trip not tested |
| `/account`, `/account/profile`, `/account/orders`, `/account/orders/[id]`, `/account/payments`, `/account/notifications`, `/orders` | Partial | Account/order/payment pages use scoped reads; profile name/phone update is self-scoped; no notifications table |
| `/about`, `/contact`, `/faq`, `/privacy`, `/terms`, `/returns`, `/wholesale-policy` | Informational | Static content; returns page states no return workflow/table exists |
| `/admin`, `/admin/dashboard`, `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/categories`, `/admin/categories/new`, `/admin/categories/[id]`, `/admin/brands`, `/admin/pricing`, `/admin/customers`, `/admin/customers/[id]`, `/admin/customer-approvals`, `/admin/orders`, `/admin/orders/[id]`, `/admin/payments`, `/admin/payment-reviews`, `/admin/inventory`, `/admin/warehouses`, `/admin/branches`, `/admin/audit-logs` | Partial | Staff-gated reads; product/category writes validate role in server actions. Status changes, review actions, stock mutations and price editing are not implemented |
| Remaining admin routes from request | Not implemented as workflows | Route shell reports missing schema for suppliers, purchases, invoices, returns, employees, roles, permissions, cashboxes, expenses, accounts, reports, notifications, transfers/counts/barcodes/settings |

## Security observations

- Server Supabase client uses a publishable/anon key, not a service-role key.
- Staff access is checked from `profiles.role` on server-rendered admin pages and again inside product/category server actions.
- Customer reads are scoped by authenticated business account and existing RLS. The new SQL policies have not been run against the hosted DB.
- Search and form input are bounded; account redirects accept only same-origin paths.
- Order creation derives price in a database function and uses idempotency. Migration application and RLS verification are pending; order insert is not live until then.

## Known gaps

No payment collection/review, receipt storage, stock reservation, shipping/tax/discount calculation, supplier/purchase accounting, invoice/returns, employee permissions, notifications, or report aggregates. The current schema does not support a complete ERP workflow. See `DATABASE_AUDIT.md`, `FEATURES_STATUS.md`, and `SECURITY_AUDIT.md`.

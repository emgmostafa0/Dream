# Database integration audit

## Existing schema

Migration `0001_dream_core.sql` contains profiles, business accounts/tiers, categories/products/images, price lists/prices, branches/warehouses/inventory, orders/items, payments, and audit log. There are no schema objects for suppliers/purchases, sales invoices, accounting journals, cashboxes, expenses, returns, employees/permissions, notifications, shipping, or order-level inventory reservation.

## Added migrations (not applied remotely)

- `20261128144024_customer_scoped_price_read.sql`: exposes only active account/tier price lists and currently valid prices to approved customers.
- `20261128145338_transactional_wholesale_order.sql`: idempotent invoker RPC validates auth/approval, active products, minimum quantities, valid scoped prices, writes order and item snapshots in one transaction.

## Verification

Hosted Auth health and anonymous categories Data API returned HTTP 200; sample category rows returned zero. Local SQL lint could not connect to Postgres at `127.0.0.1:54322`; direct hosted PostgreSQL access is unavailable from this environment. Thus the new RLS/function SQL needs review and execution in a Supabase development database before enabling production checkout.

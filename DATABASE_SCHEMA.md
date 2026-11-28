# Database schema (initial foundation)

Migration: `supabase/migrations/0001_dream_core.sql`.

Follow-up migrations added during route repair:

- `20261128144024_customer_scoped_price_read.sql` adds SELECT policies for active price lists and valid prices. Approved customers can read only lists assigned to their business account or tier; owner/admin/finance roles retain access.
- `20261128145338_transactional_wholesale_order.sql` adds an idempotency key, own-order INSERT policies and the invoker function `public.create_business_order(jsonb, uuid, text)`. It derives prices from Supabase and creates an order with item snapshots atomically.

These follow-up migrations are repository files only. They have not been applied or verified against the hosted project; the local Supabase database is not running. Customer pricing and checkout require both migrations to be applied and tested before use.

## Tables

| Table | Purpose |
| --- | --- |
| `profiles` | Auth-linked person and application role |
| `business_accounts` | Business identity, approval state and assigned tier |
| `customer_tiers` | Wholesale customer categories |
| `categories`, `products`, `product_images` | Product catalog |
| `price_lists`, `product_prices` | Tier/customer product prices, quantity breaks and validity windows |
| `branches`, `warehouses` | Operational locations |
| `inventory_balances`, `inventory_movements` | Current stock and immutable movement history |
| `orders`, `order_items` | Wholesale orders and item snapshots |
| `payments` | Payment status, receipt path and idempotency key |
| `audit_log` | Actor/action/entity history |

Enums define business approval, order/payment states and staff roles. The auth user trigger creates a customer profile; it does not derive privileged roles from user metadata.

The migration explicitly revokes default Data API access from `anon` and `authenticated`, then grants narrowly scoped table privileges and relies on RLS for row access. RLS helper functions are in the non-exposed `private` schema.

## Important transaction boundary

The initial migration intentionally provides no authenticated INSERT policies on `orders`, `order_items` or `payments`. The follow-up checkout function derives price from an approved customer's price list, checks product minimums, records snapshots and uses an idempotency key. It does not reserve inventory, calculate shipping or discounts, create payment records, or collect payment. Do not accept line prices or payment confirmations from the browser.

Before production, add supplier/purchase, sales invoice, accounting journal, cashbox, expense, employee/permission and notification schemas, plus migration tests and state-transition constraints.

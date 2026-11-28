# Database schema (initial foundation)

Migration: `supabase/migrations/0001_dream_core.sql`.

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

The initial migration intentionally provides no authenticated INSERT policies on `orders`, `order_items` or `payments`. Checkout must be implemented through a reviewed transactional database function that calculates prices from the approved customer's price list, checks minimum order quantities and inventory, records snapshots and reserves stock atomically. Do not accept line prices or payment confirmations from the browser.

Before production, add supplier/purchase, sales invoice, accounting journal, cashbox, expense, employee/permission and notification schemas, plus migration tests and state-transition constraints.

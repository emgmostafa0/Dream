# Feature status

| Feature | Status | Notes |
| --- | --- | --- |
| Public catalog/search/categories | Implemented, verified at route/build level | Live Supabase queries; current sample table is empty |
| Auth sign-in/sign-out and password recovery | Implemented, integration unverified | Requires allowed redirect URLs and working email provider |
| Business registration | Existing flow retained | Hosted email-confirmation process needs real mailbox verification |
| Account/profile/order/payment reads | Implemented, integration unverified | Name/phone profile update is self-scoped; RLS-dependent; no personal order/payment fixtures available |
| Product/category create/update | Implemented in server actions | Staff role checked; no browser-authenticated CRUD/RLS test run |
| Wholesale cart/order | Partial | Cart selection only in browser storage; price is never trusted from browser; RPC migration must be applied; no payment or stock reservation |
| Admin dashboards | Partial | Counts and reads use existing tables; write/status operations incomplete |
| Supplier, purchase, invoice, returns, finance, staff, permissions, notifications | Not implemented | Required data model absent |
| Informational policy pages | Present | Static by design; legal text still needs business review |

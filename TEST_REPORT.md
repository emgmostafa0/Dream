# Test report — 2026-11-28

| Check | Result |
| --- | --- |
| `npm run lint` | Pass, no warnings (final worktree) |
| `npx tsc --noEmit` | Pass (final worktree) |
| `npm run build` | Pass (final worktree); Next 16 reports static, partial-prerendered, and server-rendered route groups |
| `git diff --check` | Pass |
| Production HTTP smoke | 32 requested route patterns responded; alias redirects returned 307; protected admin/checkout responses contain same-origin login redirect marker; invalid product detail contains Next 404 marker |
| Supabase Auth health | HTTP 200 |
| Supabase categories REST | HTTP 200, zero visible sample rows |
| Supabase local SQL lint | Not run successfully: local Postgres is not listening at 127.0.0.1:54322 |
| Hosted migration status | Could not connect to hosted PostgreSQL; CLI migration listing failed with TLS I/O timeout on port 5432 |
| Hosted migrations/RLS integration | Not applied or verified |
| Real email signup/recovery | Not exercised |

The smoke test validates routing and rendered fallback states; it is not a browser interaction test of authenticated CRUD or email flows.

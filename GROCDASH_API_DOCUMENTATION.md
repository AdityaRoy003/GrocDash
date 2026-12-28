# GrocDash API Documentation (New Master Upgrade Endpoints)

**Base Prefix:** `/api/v1`  
**Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**

| Method | Path | Auth / Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/rewards` | Authenticated | Points balance, lifetime pts, tier, earn rule, transaction history |
| `POST` | `/rewards/redeem` | Authenticated | Atomic redemption (multiples of `100` pts → `₹10` Wallet credit) |
| `GET` | `/shopping-dna` | Authenticated | Order-history top items, pack sizes, avg basket |
| `POST` | `/meal-planner/weekly` | Public / Auth | 7-day meal plan from live catalog recipes (`vegOnly`) |
| `GET` | `/store/transfers` | Store / Admin | List inter-store stock transfers & active stores |
| `POST` | `/store/transfers` | Store Manager / Admin | Create inter-store transfer request |
| `PATCH` | `/store/transfers/:id/status` | Store Manager / Admin | Transition (`DISPATCHED` deducts & logs `TRANSFER_OUT`; `RECEIVED` credits & logs `TRANSFER_IN`) |
| `GET` | `/b2b/accounts/mine` | Authenticated | Customer's B2B wholesale account applications |
| `POST` | `/b2b/accounts` | Authenticated | Submit B2B account onboarding request |
| `GET` | `/admin/b2b/accounts` | Admin / Super Admin | List all B2B onboarding applications |
| `PATCH` | `/admin/b2b/accounts/:id` | Admin / Super Admin | Approve/reject B2B account & set spending limit (audited) |
| `GET` | `/admin/risk-alerts` | Admin / Super Admin | Read-only human-review anomaly flags (no auto-freeze) |
| `PATCH` | `/admin/platform/flags` | Super Admin | Toggle `maintenanceMode` / `pauseOrderAcceptance` (audited) |

*(Plus all 227 existing routes documented in `GROCDASH_SYSTEM_AUDIT.md`: auth, catalog, cart, orders, store, delivery, recruitment, features, ecosystem, intelligence, and admin.)*

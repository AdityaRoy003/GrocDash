# GrocDash — AI-Powered 3D Hyperlocal Grocery & Daily Essentials Delivery Platform

> **"GrocDash — Everyday Essentials. Delivered Smarter."**

GrocDash is a full-stack, production-oriented MERN + TypeScript monorepo connecting **4 interconnected web applications** to a single REST + Socket.IO backend with MongoDB persistence, atomic inventory reservations, honest store-based ETA calculation, HMAC-verified payments, conversational AI shopping with interactive product cards, multilingual voice search, smart grocery combos, collaborative Group Carts, and optimized 3D experiences.

---

## Monorepo Architecture

```text
GrocDash/
├── apps/
│   ├── customer-web/       # Customer storefront & PWA (Port 5173) — R3F 3D, AI Popup, Smart Combos, Group Cart
│   ├── store-dashboard/    # Dark store & kirana partner portal (Port 5174) — Picking, Batches, Transfers, 3D Twin
│   ├── delivery-app/       # Mobile-first rider interface (Port 5175) — Live GPS, OTP POD, Earnings, Safety
│   └── admin-dashboard/    # Enterprise Super Admin control center (Port 5176) — Live Ops, Zones, Finance, Risk
├── server/                 # Node.js + Express + TypeScript + Mongoose + Socket.IO API (Port 5000)
│   └── src/
│       ├── config/         # Environment (fail-fast secret checks in prod) & MongoDB connection
│       ├── models/         # Validated & indexed Mongoose schemas (money stored in integer paise)
│       ├── middleware/     # JWT Auth, RBAC, Zod validation, NoSQL/prototype sanitizer, error handler
│       ├── modules/        # auth, catalog, cart, orders, store, delivery, admin, recruitment, features, ecosystem, intelligence, enterprise
│       ├── services/       # ETA & DeliveryZone engine, atomic inventory, payments, AI engine, observability, jobs
│       ├── sockets/        # Authenticated Socket.IO with room-level authorization & cross-app fan-out
│       ├── seed/           # Catalog, categories, brands, stores & optional local seed accounts
│       └── tests/          # Jest + Supertest integration & concurrency race tests
├── packages/
│   ├── shared-types/       # Shared TS contracts, order state machine, INR/paise & unit-price utilities
│   ├── validation/         # Shared Zod schemas
│   ├── api-client/         # Typed HTTP client with refresh-token rotation
│   └── ui/                 # Shared GrocDash brand design system components
├── infrastructure/         # docker-compose.yml & Dockerfile.server
└── docs/                   # API.md, DATABASE.md, DEPLOYMENT.md
```

---

## Brand Palette

- **Primary (Forest Green):** `#123C2A`
- **Deep Green:** `#09251A`
- **Secondary (Lime Green):** `#A8E64C`
- **Background:** `#F4F6F2`
- **Surface:** `#FFFFFF`
- **Text:** `#18251C`
- **Muted:** `#778078`
- **Accent (Amber):** `#FFB84D`

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js `>= 20`
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI in `server/.env`)
- Redis optional in development (in-process scheduler fallback active when `REDIS_URL` is blank)

### 2. Install & Configure Environment
```bash
npm install
cp .env.example server/.env
```
Edit `server/.env` locally (never commit `.env` files to GitHub):
- Set strong random values for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
- Optionally set `SEED_DEMO_PASSWORD` in your local `server/.env` before seeding local accounts.

### 3. Build Shared Packages & Seed Local Data
```bash
npm run build:packages
npm run seed
```
If `SEED_DEMO_PASSWORD` is not set in `server/.env`, the seed script generates a random one-time password and prints it only to your local terminal.

### 4. Start Backend & All Applications (Single Command)
Open `GrocDash.code-workspace` (or the root `GrocDash/` folder) and run:
```bash
npm run dev            # Starts ALL 5 apps together via concurrently
```
Stop all processes at once with **`Ctrl + C`** in the same terminal.

Or start individual apps:
```bash
npm run dev:server     # http://localhost:5000/api/v1
npm run dev:customer   # http://localhost:5173
npm run dev:store      # http://localhost:5174
npm run dev:delivery   # http://localhost:5175
npm run dev:admin      # http://localhost:5176
npm run dev:frontend   # Starts only the 4 frontend apps together
```

---

## Key Features

- **Customer Web (`:5173`):** Homepage intelligence (live active-order banner, curated Smart Grocery Combos, unified Smart Shopping Hub, personalized order-derived recommendations, recently viewed rail, unit-price comparisons, back-in-stock alerts, substitution preferences), separate Global Search vs in-Category Search, 3D glowing AI Orb popup & full-page AI Shopping Studio with interactive product cards, persistent basket & bottom mic/send voice composer (English / Hindi / Hinglish), Smart Basket, Group Cart, and Rewards/Shopping DNA.
- **Store Dashboard (`:5174`):** Store-isolated order picking & packing, kiosk mode, inventory & pricing ledger, batch/expiry write-offs, stock transfers, suppliers & POs, staff shifts, and 3D digital twin.
- **Delivery Partner App (`:5175`):** Mobile-first 5-tab rider workspace, online/break/offline shift tracking, live GPS with cross-city mismatch guard & freshness telemetry, OTP + proof-of-delivery photo, earnings & incentives.
- **Super Admin Dashboard (`:5176`):** Live operations command center, partner recruitment & approval workflows, delivery zone management (with city/state & store pincode sync), honest period-over-period KPI deltas, finance & reconciliation, AI business insights, platform health & observability, and audit logs.

---

## Honest Third-Party Integration Adapters

Check `GET /api/v1/health` anytime to see active mode vs fallback:

| Capability | Live Provider Env Key | Dev / Fallback Behavior |
|---|---|---|
| Payments | `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` | Demo Gateway — HMAC-SHA256 verified on backend (disabled when `DEMO_MODE=false`) |
| AI Assistant | `GEMINI_API_KEY` or `OPENAI_API_KEY` | Live MongoDB catalog-grounded recommendation engine (never invents products/prices) |
| Queue / Cache | `REDIS_URL` | In-process job scheduler |
| Maps & ETA | `GOOGLE_MAPS_API_KEY` | Haversine distance + active `DeliveryZone` + store prep time + online riders |
| Product Images | `CLOUDINARY_*` | Built-in dynamic SVG asset endpoint (`/api/v1/assets/product/:slug.svg`) |
| Push / Email | `FCM_*` / `SMTP_*` | In-app Socket.IO notifications persisted in MongoDB |

---

## Security & Hardening

No hardcoded passwords or default admin credentials are committed in this repository or pre-filled in login screens. Key protections enforced in code:

- **Fail-Closed Production Config:** Server refuses to start in `NODE_ENV=production` if JWT or webhook secrets are missing, short (`< 32` chars), or set to development defaults. `DEMO_MODE` defaults to `false` and `COOKIE_SECURE` defaults to `true`.
- **RBAC & Tenant Isolation:** Public `/auth/register` creates `CUSTOMER` accounts only. Store Manager/Staff accounts require an assigned `storeId` (`403` otherwise). Store/Rider accounts are provisioned via Admin approval workflows.
- **Auth Hardening:** `bcrypt` (12 rounds), constant-time OTP verification (`crypto.timingSafeEqual`), active-account checks, refresh-token revocation on password change or suspension, and strict brute-force rate limiting on auth routes.
- **Input & Concurrency Safety:** ReDoS-safe escaped regexes, NoSQL/prototype-pollution sanitizer (`$`, `.`, `__proto__`, `constructor`, `prototype`), strict production CORS allowlist, atomic refund claiming, atomic inventory reservations, HMAC-SHA256 payment verification, and authenticated Socket.IO rooms.
- **Integer Paise Arithmetic & Honest Analytics:** All monetary values use integer paise; KPI comparisons report `No prior data` instead of misleading `+100%` when prior-period volume is zero.

See full engineering reports:
- [GROCDASH_SECURITY_AUDIT_REPORT.md](./GROCDASH_SECURITY_AUDIT_REPORT.md)
- [GROCDASH_ECOSYSTEM_INTEGRATION_REPORT.md](./GROCDASH_ECOSYSTEM_INTEGRATION_REPORT.md)

---

## Production Deployment Checklist

1. Configure unique 64-byte random `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
2. Set `NODE_ENV=production`, `DEMO_MODE=false`, `COOKIE_SECURE=true`, and exact deployed `CLIENT_URLS`.
3. Provision managed MongoDB Atlas, Redis, and HTTPS/TLS termination.
4. Never commit `.env` files, API keys, or account passwords to GitHub.

---

## Testing & Verification

```bash
npm run typecheck
npm run build
npm run test:server
```

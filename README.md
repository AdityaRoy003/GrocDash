# GrocDash — AI-Powered 3D Hyperlocal Grocery & Daily Essentials Delivery Platform

> **"Groceries. Essentials. Delivered."**

GrocDash is a full-stack, production-oriented MERN + TypeScript monorepo connecting **4 web applications** to a single REST + Socket.IO backend with MongoDB persistence, atomic inventory reservations, honest store-based ETA calculation, HMAC-verified payments, AI shopping assistance, collaborative Group Carts, and optimized 3D experiences.

---

## Monorepo Architecture

```
GrocDash/
├── apps/
│   ├── customer-web/       # Customer storefront & PWA (Port 5173) — R3F 3D, AI, Smart Basket, Group Cart
│   ├── store-dashboard/    # Dark store & kirana partner portal (Port 5174)
│   ├── delivery-app/       # Mobile-first rider interface (Port 5175)
│   └── admin-dashboard/    # Enterprise Super Admin control center (Port 5176)
├── server/                 # Node.js + Express + TypeScript + Mongoose + Socket.IO API (Port 5000)
│   └── src/
│       ├── config/         # Environment & MongoDB (replica-set transaction detection + atomic fallback)
│       ├── models/         # 28+ validated & indexed Mongoose models (money stored in integer paise)
│       ├── middleware/     # JWT Auth, RBAC, Zod validation, NoSQL sanitizer, error handler
│       ├── modules/        # auth, catalog, cart, orders, store, delivery, admin, features
│       ├── services/       # ETA, atomic inventory, payments, AI engine, jobs, SVG assets
│       ├── sockets/        # Authenticated Socket.IO with room-level authorization
│       ├── seed/           # 116 Indian products, 14 categories, 25 brands, 3 stores, all roles
│       └── tests/          # Jest + Supertest integration & concurrency race tests
├── packages/
│   ├── shared-types/       # Shared TS contracts, order state machine, INR/paise utilities
│   ├── validation/         # Shared Zod schemas
│   ├── api-client/         # Typed HTTP client with refresh-token rotation
│   └── ui/                 # Shared GrocDash brand design system components
├── infrastructure/         # docker-compose.yml & Dockerfile.server
└── docs/                   # API.md, DATABASE.md, DEPLOYMENT.md
```

---

## Brand Palette

- **Primary (Forest Green):** `#123C2A`
- **Secondary (Lime Green):** `#A8E64C`
- **Background:** `#F4F6F1`
- **Surface:** `#FFFFFF`
- **Text:** `#18251C`
- **Muted:** `#778078`
- **Accent (Amber):** `#FFB84D`

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js >= 20
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI in `server/.env`)
- Redis optional in development (in-process scheduler fallback active when `REDIS_URL` is blank)

### 2. Install & Configure
```bash
npm install
cp .env.example server/.env
```

### 3. Build Shared Packages & Seed Realistic Indian Grocery Data
```bash
npm run build:packages
npm run seed
```

### 4. Start Backend & All Applications (Single Command)
Open `GrocDash.code-workspace` (or the root `GrocDash/` folder) and run:
```bash
npm run dev            # Starts ALL 5 apps together via concurrently
```
Stop all processes at once with **`Ctrl + C`** in the same terminal (`--kill-others` cleanly shuts down every child process).

Or start individual apps when needed:
```bash
npm run dev:server     # http://localhost:5000/api/v1
npm run dev:customer   # http://localhost:5173
npm run dev:store      # http://localhost:5174
npm run dev:delivery   # http://localhost:5175
npm run dev:admin      # http://localhost:5176
npm run dev:frontend   # Starts only the 4 frontend apps together
```

---

## Demo Accounts (Development Mode)

All seeded accounts share the password: **`Password@123`**

| Role | Email | Portal |
|---|---|---|
| `SUPER_ADMIN` | `superadmin@grocdash.in` | Admin Dashboard (`:5176`) |
| `ADMIN` | `admin@grocdash.in` | Admin Dashboard (`:5176`) |
| `STORE_MANAGER` | `store@grocdash.in` | Store Dashboard (`:5174`) |
| `STORE_STAFF` | `staff@grocdash.in` | Store Dashboard (`:5174`) |
| `DELIVERY_PARTNER` | `rider@grocdash.in` | Delivery App (`:5175`) |
| `CUSTOMER` | `customer@grocdash.in` | Customer Web (`:5173`) |
| `CUSTOMER` | `customer2@grocdash.in` | Customer Web (`:5173`) |
| `SUPPORT_AGENT` | `support@grocdash.in` | Admin Dashboard (`:5176`) |

---

## Honest Third-Party Integration Adapters

Check `GET /api/v1/health` anytime to see active mode vs fallback:

| Capability | Live Provider Env Key | Dev / Fallback Behavior |
|---|---|---|
| Payments | `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` | Documented Demo Gateway — still HMAC-SHA256 verified on backend |
| AI Assistant | `GEMINI_API_KEY` or `OPENAI_API_KEY` | Live MongoDB catalog-grounded recommendation engine (never invents products/prices) |
| Queue / Cache | `REDIS_URL` | In-process job scheduler (reservation expiry, outbox, admin KPI tick) |
| Maps & ETA | `GOOGLE_MAPS_API_KEY` | Haversine distance + actual store prep time + active rider availability |
| Product Images | `CLOUDINARY_*` | Built-in dynamic crisp SVG asset endpoint (`/api/v1/assets/product/:slug.svg`) |
| Push / OTP | `FCM_*` / `SMTP_*` | In-app Socket.IO notifications persisted in MongoDB; dev OTP preview logged |

---

## Key Guarantees & Security

- **Honest ETAs:** Never promises an arbitrary 10-minute delivery. Computed from store prep time, Haversine distance, order load, and online verified rider count.
- **Integer Paise Arithmetic:** All prices, fees, taxes, discounts, wallets, and commissions are stored and computed in integer paise.
- **Zero Overselling:** Conditional atomic `findOneAndUpdate({ availableQty: { $gte: qty } })` prevents race conditions even on standalone MongoDB, plus multi-doc transactions when connected to a replica set / Atlas.
- **Payment Integrity:** Signed HMAC-SHA256 verification and unique-index `WebhookEvent` deduplication. Orders are never marked paid solely from client claims.
- **AI Safety:** The AI assistant only suggests verified in-stock DB products and cannot directly modify orders, inventory, or payment records.
- **Optimized 3D:** Lazy-loaded React Three Fiber scenes with WebGL detection, `prefers-reduced-motion` support, and static SVG fallbacks for low-end devices.

---

## Testing & Verification

```bash
npm run typecheck
npm run build
npm run test:server
```

# GrocDash System Audit

**Official Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**  
**Date:** 2026-12-27

## 1. Monorepo Applications & Ports
| Application | Directory | Port | Entry Point | Stack |
| --- | --- | --- | --- | --- |
| Customer Application | `apps/customer-web` | `5173` | `src/App.tsx` | React 18, TS, Vite, Tailwind, Redux Toolkit, TanStack Query, R3F/Drei, Socket.IO |
| Store Dashboard | `apps/store-dashboard` | `5174` | `src/App.tsx` | React 18, TS, Vite, Tailwind, TanStack Query, R3F/Drei, Socket.IO |
| Delivery Partner App | `apps/delivery-app` | `5175` | `src/App.tsx` | React 18, TS, Vite, Tailwind, TanStack Query, Socket.IO |
| Super Admin Dashboard | `apps/admin-dashboard` | `5176` | `src/App.tsx` | React 18, TS, Vite, Tailwind, TanStack Query, Recharts, Socket.IO |
| Backend API Server | `server` | `5000` | `src/index.ts` → `src/app.ts` | Node.js, Express, TS, Mongoose, Socket.IO, Zod |

## 2. Shared Packages
- `packages/shared-types`: Shared DTOs, enums (`USER_ROLES`, `ORDER_STATUSES`, `PAYMENT_METHODS`, etc.), and `formatINR`.
- `packages/validation`: Zod request validation schemas.
- `packages/api-client`: Typed HTTP client with token refresh, `20s` timeout, and `FormData` support.
- `packages/ui`: Shared GrocDash components (`GrocDashLogo`, `SplashLoader` 3D interactive bag, `Select`, `Modal`, `ConfirmDialog`, `FloatingToast`, `ErrorBoundary`, `StatCard`, `Badge`, `Button`, `Card`, `Input`).

## 3. Backend Route Architecture (227 REST Endpoints)
| Route Module | Endpoints | Primary Responsibility |
| --- | ---: | --- |
| `admin.routes.ts` | 47 | KPIs, Live Ops, Orders, Stores, Users, Incentives, Zones, Finance, Security, Audit |
| `store.routes.ts` | 32 | Store orders/picking, inventory/pricing, batches/FEFO, suppliers/POs, staff, AI inventory |
| `delivery.routes.ts` | 25 | Rider availability, dispatch offers, pickup/OTP+photo completion, earnings, tickets |
| `ecosystem.routes.ts` | 24 | Household pantry, lists, Hinglish voice parse, Group Cart 2.0, RecurringPlan, quality, safety |
| `features.routes.ts` | 20 | AI chat, smart budget, recipes, wallet, wishlist, alerts, notifications, support tickets |
| `auth.routes.ts` | 17 | Register, login, OTP, Google, refresh, reset/change password, address CRUD |
| `recruitment.routes.ts` | 16 | Public delivery partner application, status tracker, admin verification & credential setup |
| `catalog.routes.ts` | 15 | Categories, brands, products, variants, search suggestions, location/serviceability |
| `intelligence.routes.ts` | 14 | Platform health, read-only AI Copilot, multi-city, unit economics, eco, experiments, store twin |
| `order.routes.ts` | 10 | Idempotent checkout, Razorpay/HMAC verify, cancel, reorder, `tipPaise` |
| `cart.routes.ts` | 7 | Server cart CRUD, coupons, save-for-later |

## 4. Database Models (`server/src/models/` — 10 Files)
- `User.ts`, `Store.ts`, `Catalog.ts` (`InventoryBatch`), `Commerce.ts` (`Cart`, `Order`, `Payment`, `Refund`, `Delivery`, `DeliveryLocation`), `Platform.ts` (`Coupon`, `Wishlist`, `Review`, `Subscription`, `GroupCart`, `Wallet`, `Notification`, `SupportTicket`, `AIConversation`, `PriceAlert`, `AuditLog`, `Recipe`, `OutboxEvent`, `PlatformConfig`), `Recruitment.ts`, `RiderOps.ts`, `StoreOps.ts`, `Ecosystem.ts` (`Household`, `HouseholdInventoryItem`, `ShoppingList`, `RecurringPlan`, `QualityReport`, `CityConfig`, `Experiment`, `RiderSafetyIncident`).

## 5. Security, Realtime & Observability
- `helmet`, strict CORS, `noSqlSanitizer`, global rate limit (`600 / 15m`), auth rate limit (`60 / 15m`), bcrypt hashing, JWT access/refresh tokens.
- Socket.IO JWT handshake auth with per-room RBAC (`admin:live`, `store:{id}`, `order:{id}`, `group:{id}`, `delivery:{id}`).
- `observability.service.ts` in-memory ring-buffer telemetry (uptime, DB ping, heap, p50/p95 latency, 2xx/4xx/5xx, job runs, sanitized 5xx errors).
- Atomic `findOneAndUpdate` stock reservations + stale reservation expiry job + transactional outbox processor.

## 6. External Integration Transparency
No fabricated credentials exist. `GET /api/v1/health` reports active adapter vs fallback honestly for: Razorpay (`RAZORPAY_KEY_ID`), Gemini/OpenAI (`GEMINI_API_KEY` / `OPENAI_API_KEY`), Redis/BullMQ (`REDIS_URL`), Google Maps (`GOOGLE_MAPS_API_KEY`), Cloudinary (`CLOUDINARY_CLOUD_NAME`), and SMTP (`SMTP_HOST`).

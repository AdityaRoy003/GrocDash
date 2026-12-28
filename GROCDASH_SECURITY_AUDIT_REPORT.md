# GrocDash — Security Audit & Hardening Report

**Official Brand Identity:** GrocDash — Everyday Essentials. Delivered Smarter.

> Note: No web application can ever be guaranteed 100% immune to every possible attack. This audit identifies and remediates the concrete vulnerabilities found across authentication, authorization, injection, CORS, secrets, concurrency, and input validation.

---

## Vulnerabilities Identified & Remediated

| Severity | Issue | Location | Fix Applied |
|---|---|---|---|
| **HIGH** | Self-registration privilege escalation (`role: 'STORE_MANAGER' \| 'DELIVERY_PARTNER'` accepted from public `/auth/register`, auto-verified in demo mode) | `server/src/modules/auth.routes.ts` | Public `/auth/register` now creates `CUSTOMER` accounts only. Store/Rider accounts are provisioned strictly through Admin approval workflows. |
| **HIGH** | Weak/hardcoded dev secrets allowed in `production` (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), `DEMO_MODE` defaulting to `true` | `server/src/config/env.ts` | Fail-fast startup throw if default/missing/short (`< 32` char) secrets are used when `NODE_ENV=production`. `DEMO_MODE` defaults to `false` and `COOKIE_SECURE` defaults to `true` in production. |
| **HIGH** | Suspended/deleted accounts could still verify OTP or reset passwords; password changes did not invalidate refresh sessions | `server/src/modules/auth.routes.ts` | Enforced `isActive && deletedAt === null` checks, switched OTP comparison to `crypto.timingSafeEqual`, upgraded password hashing cost to `bcrypt` **12 rounds**, and cleared `refreshTokens[]` on password change. |
| **HIGH** | Unescaped regex / ReDoS (`new RegExp(city)` and unbounded fuzzy `q.split('').join('.{0,1}')`) | `recruitment.routes.ts`, `catalog.routes.ts` | Escaped all regex metacharacters, capped query length (`<= 60` chars), and bounded fuzzy expansion to `<= 12` chars using `.?`. |
| **HIGH** | Overly permissive CORS accepting any `*.vercel.app` or `http://localhost:*` origin with `credentials: true` in production | `server/src/app.ts` | Production CORS strictly allows exact origins listed in `env.CLIENT_URLS`. Wildcards apply only outside production. |
| **HIGH** | Double-refund race condition (non-atomic `findById` → check → `save` allowing concurrent double wallet credit) | `server/src/modules/admin.routes.ts` | Replaced with atomic `Refund.findOneAndUpdate({ _id, status: 'PENDING' }, { $set: { status: 'PROCESSED', ... } })` (`409 Conflict` on duplicate). |
| **HIGH** | Mass assignment on `POST /admin/zones` (`DeliveryZone.create(req.body)`) & store tenant fallback (`resolveStoreId`) | `admin.routes.ts`, `store.routes.ts` | Replaced `req.body` spread with explicit field allowlist + 6-digit pincode & numeric bounds validation. Non-admin store roles without `storeId` return `403` (fixed in prior commit). |
| **HIGH** | Admin account self-suspension / modifying `SUPER_ADMIN` / lingering refresh tokens on suspension | `server/src/modules/admin.routes.ts` | Blocked non-`SUPER_ADMIN` from modifying `SUPER_ADMIN`, blocked self-suspension, and cleared `refreshTokens: []` when `isActive === false`. |
| **MEDIUM** | Prototype pollution keys not stripped by sanitizer | `server/src/middleware/validate.ts` | Blocked `__proto__`, `constructor`, and `prototype` keys alongside `$` and `.` keys in `noSqlSanitizer`. |
| **MEDIUM** | Generous credential-stuffing rate limit (`60 req / 15m`) & missing HSTS/Referrer-Policy/`X-Powered-By` removal | `server/src/app.ts` | Added `strictCredentialLimiter` (`20 req / 15m`) on `/auth/login`, `/auth/otp`, `/auth/forgot-password`, and `/auth/reset-password`; disabled `x-powered-by`; added `HSTS` (prod) and `strict-origin-when-cross-origin` referrer policy. |

---

## Existing Controls Verified Intact
- **Socket.IO Auth & Room Isolation:** Every handshake verifies JWT (`verifyAccessToken`); joining `order:<id>` or `group:<id>` verifies ownership/membership in MongoDB.
- **Payment Webhook Verification:** HMAC-SHA256 verification in `payment.service.ts` + idempotent `WebhookEvent` deduplication.
- **Server-Side Pricing & Atomic Stock Lock:** Checkout recomputes totals/coupons server-side and reserves stock atomically (`inventory.service.ts`).
- **Private Recruitment Documents:** Served only through authenticated `SUPER_ADMIN`/`ADMIN` endpoint (`/admin/delivery-partner/applications/:id/documents/:docId`).
- **Image Upload Restrictions:** `supportTicketSchema` & `deliveryCompleteSchema` restrict attachments to JPEG/PNG/WebP base64 with size limits.
- **XSS Guard:** Zero `dangerouslySetInnerHTML`, `eval()`, or `new Function()` across all 4 apps; `assetSvg.ts` escapes XML entities.

---

## Remaining Production Checklist (Deployment / Infrastructure)
1. Set unique 64-byte random `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in your production host environment.
2. Set `NODE_ENV=production`, `DEMO_MODE=false`, `COOKIE_SECURE=true`, and exact `CLIENT_URLS` (your deployed frontend domains).
3. Run behind HTTPS/TLS termination (Render, Vercel, AWS ALB, or Cloudflare) with automated MongoDB Atlas backups & IP allowlisting.
4. Rotate credentials immediately if `.env` or dev secrets were ever committed or shared.

**GrocDash — Everyday Essentials. Delivered Smarter.**

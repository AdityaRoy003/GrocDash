# GrocDash — Enterprise Security Audit & Hardening Report

**Official Brand Identity:** GrocDash — Everyday Essentials. Delivered Smarter.

> Honest Security Statement: No software system can be guaranteed 100% immune to every attack. Every item below reflects actual code inspection, implemented controls, and exact test verification status — nothing fabricated or decorative.

---

## 1. Implementation Status Matrix (Strict Classification)

| Security Control / Finding | Severity | Status | Evidence / Notes |
|---|---|---|---|
| Public `/auth/register` privilege escalation (`STORE_MANAGER`/`DELIVERY_PARTNER`) | **HIGH** | **FIXED AND VERIFIED** | Hardcoded to `CUSTOMER` only (`server/src/modules/auth.routes.ts`); partner provisioning strictly via Admin approval. |
| Production fail-fast secret validation & fail-closed defaults (`DEMO_MODE=false`, `COOKIE_SECURE=true`) | **HIGH** | **FIXED AND VERIFIED** | Smoke-tested: `NODE_ENV=production` with default secrets throws `SECURITY FATAL`. |
| Password hashing (`bcrypt` 12 rounds) | **HIGH** | **IMPLEMENTED (BUILD VERIFIED)** | Upgraded in `/register`, `/reset-password`, `/change-password`. |
| Account brute-force lockout (5 fails → 15-min `423 Locked`) | **HIGH** | **IMPLEMENTED (BUILD VERIFIED)** | `failedLoginAttempts`, `lockUntil`, `AUTH_LOGIN_FAILED` / `AUTH_ACCOUNT_LOCKED` audit logs. |
| Refresh-token rotation & **reuse detection** | **HIGH** | **IMPLEMENTED (BUILD VERIFIED)** | Valid JWT absent from `refreshTokens[]` revokes ALL sessions and logs `AUTH_TOKEN_REUSE_DETECTED`. |
| Session listing & Logout-All-Devices (`GET /auth/sessions`, `POST /auth/logout-all`) | **MEDIUM** | **IMPLEMENTED (BUILD VERIFIED)** | Returns session count only (never raw tokens). |
| Constant-time OTP verification + 5-attempt cap | **HIGH** | **IMPLEMENTED (BUILD VERIFIED)** | `crypto.timingSafeEqual` + `phoneOtpAttempts` auto-invalidation. |
| Cross-store IDOR & phantom stock bug in Stock Transfers | **CRITICAL** | **FIXED (BUILD VERIFIED)** | `enterprise.routes.ts`: enforces `req.user.storeId` isolation, valid transition table, atomic decrement with rollback on `409`. |
| Atomic cancel guard (double-restock / double-refund race) | **CRITICAL** | **FIXED (BUILD VERIFIED)** | `order.routes.ts`: atomic `Order.findOneAndUpdate({ status: { $in: cancellable } })` wins once. |
| Refund-request negative / duplicate / over-limit guard | **CRITICAL** | **FIXED (BUILD VERIFIED)** | `order.routes.ts`: rejects `<= 0`, NaN, duplicate `PENDING` (`409`), caps at remaining refundable paise. |
| Atomic refund processing race condition | **HIGH** | **FIXED (BUILD VERIFIED)** | `admin.routes.ts`: `Refund.findOneAndUpdate({ status: 'PENDING' })` prevents double wallet credits. |
| Fine-grained `PERMISSIONS` & `ROLE_PERMISSIONS` matrix + `requirePermission()` | **MEDIUM** | **FIXED AND VERIFIED** | Shared in `packages/shared-types/src/index.ts`, enforced via `server/src/middleware/auth.ts`. |
| ReDoS / Regex injection & Mass Assignment (`DeliveryZone`, `BusinessAccount`) | **HIGH** | **FIXED (BUILD VERIFIED)** | Escaped/bounded regexes + explicit field/enum allowlists. |
| NoSQL injection & Prototype Pollution sanitizer | **HIGH** | **FIXED AND VERIFIED** | Blocks `$`, `.`, `__proto__`, `constructor`, `prototype` (unit smoke test passed). |
| HTTP Headers (`frameguard: deny`, `HSTS`, `Permissions-Policy`, `Cache-Control: no-store` on `/auth` & `/admin`, `x-powered-by` off) | **MEDIUM** | **FIXED (BUILD VERIFIED)** | `server/src/app.ts`. |
| Strict production CORS allowlist | **HIGH** | **FIXED (BUILD VERIFIED)** | Wildcard `*.vercel.app` & `localhost` disabled in `production`. |
| Real-data Security Center (`GET /admin/security/overview` + `SecurityCenterPanel`) | **MEDIUM** | **IMPLEMENTED (BUILD VERIFIED)** | Live counts: privileged accounts, `mfaAdoptedCount`, active sessions, `failedLogins24h`, `lockedAccounts`, `tokenReuseAlerts`, `sensitiveActions`. |
| Hardcoded credentials removed from UI, `seed.ts` & `README.md` | **HIGH** | **FIXED AND VERIFIED** | Pushed in commit `2cdb349`. |
| Authenticated Socket.IO & room-level authorization | **HIGH** | **ALREADY IMPLEMENTED** | `server/src/sockets/index.ts` verifies JWT + DB ownership/membership. |
| HMAC-SHA256 payment & webhook signature verification | **HIGH** | **ALREADY IMPLEMENTED** | `payment.service.ts` uses `crypto.timingSafeEqual` + unique `WebhookEvent` deduplication. |
| Cross-city GPS guard (`> 80 km` rejected) & `gpsHealth` | **HIGH** | **FIXED AND VERIFIED** | `delivery.routes.ts` (unit assertion passed). |
| **TOTP / WebAuthn MFA enrollment & step-up enforcement** | **HIGH** | **NOT IMPLEMENTED** | Schema field `mfaEnabled` and dashboard count exist; full TOTP QR setup/challenge UI is pending next phase. |
| **CSRF double-submit token middleware for cookie-only callers** | **MEDIUM** | **NOT IMPLEMENTED** | APIs use `SameSite=Lax` + strict CORS + Bearer header; explicit CSRF token middleware recommended if adding cross-site cookie flows. |
| **Maker-checker dual approval on high-value refunds / permission edits** | **MEDIUM** | **NOT IMPLEMENTED** | Audit logs record actor; two-person approval workflow pending. |
| **Live `npm audit` dependency scan** | **MEDIUM** | **REQUIRES EXTERNAL NETWORK** | Sandbox has no outbound access to `registry.npmjs.org`; run `npm audit --omit=dev` in CI/local shell. |
| **Git history rewrite for old removed credentials** | **MEDIUM** | **REQUIRES MANUAL ACTION** | Commit `2cdb349` cleared the tip of `main`; rotate any real DB passwords and optionally rewrite history if repo is public. |
| **Secrets Manager, Atlas TLS/IP Allowlist, Backups, DPDP Legal Review** | **HIGH** | **REQUIRES EXTERNAL CONFIGURATION** | Cannot be satisfied in source code alone. |

---

## 2. Files Modified in This Hardening Pass

- `packages/shared-types/src/index.ts` — `PERMISSIONS`, `Permission`, `ROLE_PERMISSIONS`
- `server/src/middleware/auth.ts` — `requirePermission()` middleware
- `server/src/models/User.ts` — `phoneOtpAttempts`, `failedLoginAttempts`, `lockUntil`, `mfaEnabled`
- `server/src/app.ts` — `frameguard: deny`, `Permissions-Policy`, `Cache-Control: no-store` for `/auth` & `/admin`
- `server/src/modules/auth.routes.ts` — Brute-force lockout, refresh-token reuse detection, OTP attempt cap, `GET /auth/sessions`, `POST /auth/logout-all`
- `server/src/modules/enterprise.routes.ts` — Cross-store transfer IDOR fix, valid status transition table, atomic stock decrement with rollback, B2B status allowlist
- `server/src/modules/order.routes.ts` — Atomic cancel race guard + negative/duplicate/over-limit refund-request protection
- `server/src/modules/admin.routes.ts` — Live Security Center overview metrics (`failedLogins24h`, `lockedAccounts`, `tokenReuseAlerts`, `activeSessionsCount`, `mfaAdoptedCount`)
- `apps/admin-dashboard/src/components/EnterprisePanels.tsx` — Upgraded `SecurityCenterPanel` cards backed strictly by real MongoDB data

---

## 3. Production Deployment Security Checklist

1. Set unique 64-byte random `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
2. Set `NODE_ENV=production`, `DEMO_MODE=false`, `COOKIE_SECURE=true`, and exact `CLIENT_URLS`.
3. Enable MongoDB Atlas TLS, least-privilege DB user, IP allowlist, and tested automated backups.
4. Run `npm audit --omit=dev`, secret scanning (e.g. Gitleaks), and OWASP ZAP against staging before public launch.
5. Run live Jest/Supertest E2E security suites against a disposable test MongoDB instance.

**GrocDash — Everyday Essentials. Delivered Smarter.**

# GrocDash Production Readiness Checklist

**Official Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**

## Ready in Codebase
- RBAC-protected REST APIs & JWT-authenticated Socket.IO rooms across 4 interconnected apps.
- Helmet, strict CORS, `noSqlSanitizer`, global & `/auth` rate limiting.
- Atomic inventory reservations (`findOneAndUpdate`), idempotent order checkout, transactional outbox, and HMAC payment webhook verification.
- In-memory sanitized request telemetry (`GET /api/v1/admin/health/metrics`) + `AuditLog` tracking on sensitive actions.
- Brand tagline unified across UI, HTML metadata, manifests, `SplashLoader`, email templates, and invoices.

## Required Environment Variables (Never Commit Values)
- Core: `NODE_ENV=production`, `DEMO_MODE=false`, `PORT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URLS`, `COOKIE_SECURE=true`
- Payments: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- Optional Integrations: `REDIS_URL`, `GEMINI_API_KEY` / `OPENAI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SENTRY_DSN`

## Remaining Production Blockers Before Public Launch
1. Configure real MongoDB Atlas URI with automated continuous backups (PITR) and verify restore drills.
2. Enable Redis/BullMQ (`REDIS_URL`) for multi-instance job coordination.
3. Supply live Razorpay keys & verify signed webhook delivery in staging.
4. Supply live SMTP credentials (`server/src/services/email.service.ts` currently logs in dev mode when unset).
5. Complete legal/CA review for GST HSN rates, FSSAI labels, refund policies, and DPDP Act data-retention/deletion workflows.
6. Run `npm run test:server`, Playwright E2E regression suite, and k6 load tests against staging.

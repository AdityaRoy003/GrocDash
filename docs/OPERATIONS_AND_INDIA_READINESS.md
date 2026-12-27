# GrocDash Operations, Security & India Readiness Guide

## 1. Optional Third-Party Integrations (Environment Keys)
Never commit real secrets. When an integration key is unset, GrocDash uses transparent local adapters reported on `GET /api/v1/health`.

| Integration | Environment Variable(s) | Fallback When Unset |
| --- | --- | --- |
| Razorpay Payments (UPI/Card/Netbanking) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | HMAC-verified Demo Gateway |
| AI Assistant (Gemini / OpenAI) | `AI_PROVIDER`, `GEMINI_API_KEY`, `OPENAI_API_KEY` | Live MongoDB Catalog-Grounded Engine |
| Redis / BullMQ Workers | `REDIS_URL` | In-process scheduler (`server/src/services/jobs.ts`) |
| Google Maps Platform | `GOOGLE_MAPS_API_KEY` | Haversine distance & store prep ETA |
| Cloudinary Media | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Dynamic SVG product assets |
| Error Monitoring (Sentry) | `SENTRY_DSN` | In-memory sanitized observability ring buffer |

## 2. Database Backup & Disaster Recovery
- **MongoDB Atlas:** Enable automated continuous cloud backups + point-in-time recovery (PITR).
- **Local / Self-Hosted Backup:** Schedule daily `mongodump --uri="$MONGODB_URI" --archive=grocdash-$(date +%F).gz --gzip` to encrypted off-site storage.
- **Restore Verification:** Perform monthly restore drills into a staging database and run `npm run test:server`.
- **Idempotency & Stock Safety:** Orders enforce `idempotencyKey`, inventory reserves atomically via conditional `findOneAndUpdate`, and stale reservations release automatically every 60s.

## 3. India-Specific Readiness Checklist
- **Currency & Locale:** Integer paise storage (`₹` INR formatting), `en-IN` / `hi-IN` date, number, and voice recognition support.
- **PIN Codes & Addresses:** 6-digit Indian PIN code validation with `HOME | OFFICE | OTHER` labels.
- **GST & FSSAI:** Store model captures `gstNumber` and `fssaiLicense`. Review HSN/SAC tax rates with a qualified CA before live commercial launch.
- **Payments & UPI:** Live Razorpay webhook signature verification (`rawBody` HMAC); no card details or UPI PINs stored.
- **DPDP Act Alignment:** Mask sensitive phone/document numbers in admin views, enforce role-based access & session revocation, and document retention/deletion policies before production onboarding.

## 4. Security Hardening Included
- `helmet`, strict CORS origin checks, `noSqlSanitizer`, global rate limit (`600 / 15m`), stricter `/auth` rate limit (`60 / 15m`).
- JWT access/refresh tokens + JWT-authenticated Socket.IO handshakes with per-room RBAC checks.
- AI Business Copilot (`POST /api/v1/admin/copilot/query`) runs **read-only whitelisted aggregations only** and writes audit log entries for every query.
- Recurring subscriptions (`RecurringPlan`) never auto-charge silently; scheduled reminders notify customers 24 hours ahead.

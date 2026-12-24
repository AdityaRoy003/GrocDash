# GrocDash Deployment Guide

## 1. Backend (Render / Railway / AWS ECS)
- Build with `infrastructure/Dockerfile.server` or:
  ```bash
  npm run build --workspace=packages/shared-types
  npm run build --workspace=packages/validation
  npm run build --workspace=server
  npm run start --workspace=server
  ```
- Required env vars:
  - `NODE_ENV=production`
  - `DEMO_MODE=false`
  - `MONGODB_URI` (MongoDB Atlas replica set URI enables multi-doc transactions)
  - `REDIS_URL` (Upstash / Redis Cloud for BullMQ)
  - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (strong 64-byte random values)
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `CLIENT_URLS` (comma-separated Vercel deployment URLs)
  - Optional: `GEMINI_API_KEY` or `OPENAI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `CLOUDINARY_*`, `FCM_*`, `SENTRY_DSN`

## 2. Frontend Applications (Vercel)
Deploy each workspace folder (`apps/customer-web`, `apps/store-dashboard`, `apps/delivery-app`, `apps/admin-dashboard`) as a separate Vercel project with:
- `VITE_API_URL=https://api.yourdomain.com/api/v1`
- `VITE_SOCKET_URL=https://api.yourdomain.com`
- `VITE_DEMO_MODE=false`

## 3. Initial Production Seed
For staging/demo environments only:
```bash
npm run seed
```
Do not run the destructive demo seed against a live production database.

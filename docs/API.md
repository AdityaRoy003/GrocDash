# GrocDash REST API Reference

Base URL: `/api/v1`

## Health
- `GET /health` — Server status and active integration adapter modes.

## Authentication (`/auth`)
- `POST /auth/register` — Register (`CUSTOMER`, `STORE_MANAGER`, or `DELIVERY_PARTNER` only).
- `POST /auth/login` — Login, returns access & refresh tokens + sets httpOnly cookies.
- `POST /auth/refresh` — Rotate refresh token.
- `POST /auth/logout` — Revoke refresh token & clear cookies.
- `POST /auth/otp/request` & `POST /auth/otp/verify` — Phone OTP flow.
- `POST /auth/forgot-password` & `POST /auth/reset-password` — Token-based reset.
- `GET /auth/me` / `PATCH /auth/me` — Current profile.
- `GET / POST / DELETE /auth/addresses` — Address book CRUD.

## Catalogue, Location & Assets
- `GET /location/check?pincode=&lat=&lng=` — Serviceability check, nearest store assignment & honest ETA breakdown.
- `GET /location/zones` — Active delivery zones & verified dark stores.
- `GET /home` — Aggregated homepage sections.
- `GET /categories`, `GET /brands` — Active taxonomy.
- `GET /products` — Search, filter (`category`, `brand`, `dietary`, `minPrice`, `maxPrice`, `trending`, `bestseller`), sort, paginate.
- `GET /products/suggestions?q=` — Autocomplete & typo-tolerant suggestions.
- `GET /products/:slug` — Full details, variants, nutrition, reviews, related.
- `POST /products/:productId/reviews` — Submit verified-purchase aware review.
- `GET / POST /wishlist/:productId` — Wishlist toggle.
- `GET / POST / DELETE /price-alerts` — Price drop alerts.
- `GET /assets/product/:slug.svg` — Dynamic SVG product artwork.

## Cart & Coupons (`/cart`)
- `GET /cart` — Live server-calculated cart summary (MRP, discounts, delivery fee, tax, ETA).
- `POST /cart/items` — Add item with stock check.
- `PATCH /cart/items` — Adjust quantity / save for later.
- `DELETE /cart/clear` — Empty cart.
- `GET /cart/coupons`, `POST /cart/coupon`, `DELETE /cart/coupon`.
- `POST /cart/bulk-add` — Backend-validated bulk add (AI, Recipes, Smart Basket).

## Orders & Payments (`/orders`)
- `POST /orders/checkout` — Idempotent order creation + atomic stock reservation + server-side pricing.
- `POST /orders/payments/demo-sign` — Development-only signed test payload helper.
- `POST /orders/payments/verify` — HMAC-SHA256 payment verification.
- `POST /orders/payments/webhook` — Signed Razorpay webhook with duplicate-event deduplication.
- `GET /orders`, `GET /orders/:id` — Order list & tracking detail.
- `POST /orders/:id/cancel` — Cancellation + stock restoration + refund queueing.
- `POST /orders/:id/reorder` — Move past items into cart.
- `POST /orders/:id/refund-request` — Request partial/full refund.

## Store Dashboard (`/store` — `STORE_MANAGER`, `STORE_STAFF`, `ADMIN`, `SUPER_ADMIN`)
- `GET / PATCH /store/profile`
- `GET /store/inventory`, `POST /store/inventory/adjust` (batch/expiry + price drop alert trigger)
- `GET /store/orders`, `POST /store/orders/:orderId/status`, `PATCH /store/orders/:orderId/items/:variantSku`
- `GET / POST /store/employees`
- `GET /store/analytics`

## Delivery Partner (`/delivery` — `DELIVERY_PARTNER`, `ADMIN`, `SUPER_ADMIN`)
- `GET /delivery/profile`, `PATCH /delivery/availability`, `PATCH /delivery/documents`
- `GET /delivery/assignments`
- `POST /delivery/assignments/:id/accept|reject|pickup|complete` (4-digit OTP required)
- `POST /delivery/location` (online + active delivery only)
- `GET /delivery/history`

## Super Admin (`/admin` — `SUPER_ADMIN`, `ADMIN`, `SUPPORT_AGENT`)
- `GET /admin/overview` — Live DB KPIs, 14-day GMV trend, store performance, fraud flags.
- `GET /admin/users`, `PATCH /admin/users/:id/status`
- `GET /admin/stores`, `PATCH /admin/stores/:id`
- `GET / POST / PATCH /admin/products`
- `GET /admin/orders`, `/payments`, `/refunds`, `POST /admin/refunds/:id/process`
- `GET / POST / PATCH /admin/coupons`, `/zones`
- `GET /admin/tickets`, `POST /admin/tickets/:id/reply`
- `POST /admin/notifications/broadcast`
- `GET /admin/audit-logs`
- `GET /admin/config`, `PATCH /admin/config` (`SUPER_ADMIN` only)

## AI, Smart Basket, Group Cart & Support
- `POST /ai/chat`, `GET /ai/conversations`, `POST /ai/smart-budget`
- `GET /smart-basket`
- `GET /recipes`, `GET /recipes/:slug/match`
- `GET / POST /group-carts`, `POST /group-carts/join`, `POST / DELETE /group-carts/:id/items`, `POST /group-carts/:id/move-to-checkout`
- `GET /wallet`, `GET /notifications`, `PATCH /notifications/read-all`, `GET / POST /support-tickets`, `GET /analytics/customer`

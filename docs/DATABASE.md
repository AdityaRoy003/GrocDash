# GrocDash Database Architecture

All monetary amounts are persisted as **integer paise** (₹1.00 = `100` paise) to avoid IEEE-754 floating-point rounding defects.

## Collections

- **Identity:** `users` (with embedded `riderProfile`), `addresses`
- **Network & Stores:** `stores`, `storeemployees`, `deliveryzones`
- **Catalogue:** `categories`, `brands`, `products` (text-indexed on name/description/tags/keywords), `recipes`
- **Inventory & Oversell Protection:** `inventories` (unique `{ storeId, productId, variantSku }`), `inventorybatches` (expiry tracking), `inventoryreservations` (TTL/expiry sweeper)
- **Commerce:** `carts`, `orders` (idempotencyKey unique sparse index + embedded `statusHistory` + state machine), `payments` (unique sparse `providerPaymentId`), `refunds`
- **Fulfillment:** `deliveries` (unique `orderId`), `deliverylocations`
- **Growth & Collaboration:** `coupons`, `wishlists`, `reviews` (unique `{ productId, userId }`), `subscriptions`, `groupcarts`, `groupcartmembers`
- **Ledger & Platform:** `wallets`, `wallettransactions`, `notifications`, `supporttickets`, `aiconversations`, `airecommendations`, `pricealerts`, `auditlogs`, `webhookevents` (unique `eventId`), `outboxevents`, `platformconfigs`

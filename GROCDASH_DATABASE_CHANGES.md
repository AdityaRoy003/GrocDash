# GrocDash Database Changes

**Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**

## New Collections (`server/src/models/Enterprise.ts`)
1. **`LoyaltyAccount`** — `{ userId (unique index), pointsBalance, lifetimePoints, tier: FRESH_START|SILVER|GOLD|PLATINUM }`
2. **`LoyaltyTransaction`** — `{ userId (indexed), type: EARN|REDEEM|ADJUSTMENT, points, description, referenceId? }`
3. **`StockTransfer`** — `{ transferNumber (unique), fromStoreId (indexed), toStoreId (indexed), requestedBy, status: REQUESTED|APPROVED|DISPATCHED|RECEIVED|CANCELLED, items[], notes?, dispatchedAt?, receivedAt? }`
4. **`BusinessAccount`** — `{ userId (indexed), businessName, businessType, gstNumber?, contactName, phone, address, city, pincode, verificationStatus: PENDING|VERIFIED|REJECTED, monthlySpendingLimitPaise, reviewNotes? }`

## Extended Existing Collections (Backward-Compatible)
- **`StoreOps.ts` (`StockMovement.type`)**: Extended enum with `'TRANSFER_IN' | 'TRANSFER_OUT'`.
- **`Commerce.ts` (`Order.pricing.tipPaise`, `Delivery.proofPhoto`)**: Optional numeric tip & handover proof photo.
- **`Platform.ts` (`SupportTicket.attachments`, `SupportTicket.itemContext`, `GroupCart.activityLog`)**: Optional image evidence, item link, and group audit log.

## Non-Destructive Guarantee
No existing collections, fields, or indexes were removed or modified destructively. All new fields have safe defaults or are optional.

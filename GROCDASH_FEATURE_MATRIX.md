# GrocDash Feature Matrix

**Official Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**

| Area / Module | Status | Notes / Evidence |
| --- | --- | --- |
| Customer Auth (Email, OTP, Reset, Change Pw) | Already Implemented & Working | `auth.routes.ts`, `AuthPage.tsx`, `ResetPasswordPage.tsx` |
| Discovery & Search (EN/HI Voice, Recent Chips, Filters) | Already Implemented & Working | `catalog.routes.ts`, `CatalogPage.tsx`, `Layout.tsx` |
| Distraction-Free Single-Screen Cart + Upsell + Tip | Already Implemented & Working | `CartPage.tsx`, `order.routes.ts` (`tipPaise`, contactless, coupons) |
| Interactive 3D Smart Basket & Product Showcase | Already Implemented & Working | `SmartBasket3D.tsx`, `GrocDash3D.tsx`, `Landing3D.tsx` |
| Interactive 3D Splash Loader (All 4 Apps) | Already Implemented & Working | `packages/ui/src/index.tsx` (`SplashLoader`) |
| AI Shopping Assistant + Hinglish Voice Parser | Already Implemented & Working | `ai.service.ts`, `ecosystem.routes.ts`, `AIShoppingPage.tsx` |
| AI Household Grocery Manager & Smart Lists | Already Implemented & Working | `Ecosystem.ts`, `HouseholdHub.tsx`, `SmartBasketPage.tsx` |
| Group Cart 2.0 (Assign, Contributions, Socket.IO) | Already Implemented & Working | `GroupCartPage.tsx`, `features.routes.ts`, `ecosystem.routes.ts` |
| Recurring Essentials Subscriptions | Already Implemented & Working | `RecurringPlan`, `jobs.ts` reminders, `HouseholdHub.tsx` |
| Order-Item Support + Photo Attachments | Already Implemented & Working | `OrderSupportModal.tsx`, `features.routes.ts`, Admin tickets |
| Live Order Tracking (Street Map + Optional 3D) | Already Implemented & Working | `OrderTrackingPage.tsx` (OSM embed + Socket.IO + OTP) |
| **GrocDash Rewards Universe (Points/Tiers/Redeem)** | **Implementing in This Upgrade** | `LoyaltyAccount` / `LoyaltyTransaction` + Profile tab |
| **Personal Shopping DNA & AI Weekly Meal Planner** | **Implementing in This Upgrade** | `/shopping-dna` & `/meal-planner/weekly` (real DB orders/recipes) |
| Rider Availability, Offers, Slide-to-Confirm, SOS | Already Implemented & Working | `delivery.routes.ts`, `OrdersTab.tsx`, `RiderPrimitives.tsx` |
| Rider Proof-of-Delivery (OTP + Optional Photo) | Already Implemented & Working | `OrdersTab.tsx`, `delivery.routes.ts`, `Commerce.ts` |
| Rider Offline Banner & Focus Mode | Already Implemented & Working | `apps/delivery-app/src/App.tsx` |
| Rider Live Traffic Navigation | Requires External Integration | Set `GOOGLE_MAPS_API_KEY` for live traffic routing |
| Store Orders, Kiosk/Focus Mode, Barcode Picker | Already Implemented & Working | `OrdersPanel.tsx`, `store-dashboard/src/App.tsx` |
| Store Inventory, FEFO Batches, Suppliers, Draft PO | Already Implemented & Working | `InventoryPanel.tsx`, `BatchesPanel.tsx`, `StoreOpsPanels.tsx` |
| Store Digital Twin 3D (Real Aisles + Expiry) | Already Implemented & Working | `StoreTwin3D.tsx`, `GET /store/digital-twin` |
| **Multi-Store Stock Transfers** | **Implementing in This Upgrade** | `StockTransfer` model + `/store/transfers` + Store UI |
| Store Invoice OCR | Requires External Integration | Needs OCR provider (e.g. Document AI / Vision API) |
| Admin KPIs, Live Ops, Users, Zones, Finance, Security | Already Implemented & Working | `admin.routes.ts`, `EnterprisePanels.tsx`, `OpsPanels.tsx` |
| Admin AI Copilot, Multi-City, Unit Econ, Experiments | Already Implemented & Working | `intelligence.routes.ts`, `EcosystemAdminPanels.tsx` |
| Admin Platform Health & Observability | Already Implemented & Working | `observability.service.ts`, `PlatformHealthPanel` |
| **Admin Fraud & Risk Intelligence (Human Review)** | **Implementing in This Upgrade** | `GET /admin/risk-alerts` (real DB anomaly flags, zero auto-freeze) |
| **B2B Marketplace Account Onboarding** | **Implementing in This Upgrade** | `BusinessAccount` model + `/b2b/accounts` + Admin review |
| **Emergency Maintenance / Order Pause Flags** | **Implementing in This Upgrade** | `PATCH /admin/platform/flags` (audit-logged) |
| Image-Based Product Discovery | Requires External Integration | Needs vision/embedding model (`GEMINI_API_KEY` / OpenSearch) |
| Automated Live Razorpay Settlements / Payouts | Requires External Integration | Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Distributed Queues & OpenSearch | Requires External Integration | Set `REDIS_URL` / OpenSearch cluster in production |

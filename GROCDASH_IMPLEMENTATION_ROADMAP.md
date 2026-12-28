# GrocDash Implementation Roadmap

**Official Brand:** **GrocDash — Everyday Essentials. Delivered Smarter.**

## Completed Baseline (Phases 1–4 Already Live)
- Monorepo architecture, RBAC, atomic inventory, idempotent checkout, Socket.IO real-time sync.
- Customer web distraction-free UX (`Cart`, `Orders`, `Order Tracking`, `Product Detail`, `Auth`), 3D Smart Basket, 3D Splash Loader, Household Manager, Hinglish Voice Shopping, Subscriptions, Group Cart 2.0, Support ticket photo evidence, Live street map, Rider tip & contactless delivery.
- Rider App 5-tab console, slide-to-confirm, OTP + handover photo PoD, SOS safety incidents, offline banner, active-delivery focus mode.
- Store Console 12-module operations suite including FEFO batches, 1-click Draft PO, Digital Store Twin 3D, Focus/Kiosk mode, AI inventory queries.
- Super Admin Enterprise Command Center including AI Business Copilot (read-only), Multi-City Engine, Unit Economics, A/B Experiments, Eco & Quality reports, Platform Health telemetry.

## Current Upgrade Batch (Executed Now)
1. **Brand Tagline Unification:** Standardize `Everyday Essentials. Delivered Smarter.` across all 4 apps, manifests, HTML meta tags, `SplashLoader`, email templates, and invoices.
2. **GrocDash Rewards Universe (`LoyaltyAccount`, `LoyaltyTransaction`):** Server-validated points balance, membership tiers, history, and redemption API + Customer Profile UI.
3. **Personal Shopping DNA & AI Weekly Meal Planner:** Compute shopping patterns purely from real delivered/confirmed orders + match weekly recipes against live store stock.
4. **Multi-Store Stock Transfers (`StockTransfer`):** Store-to-store transfer request/approve/dispatch/receive workflow with atomic stock adjustments & audit history.
5. **Fraud & Risk Intelligence Center:** Read-only anomaly detection (repeated refunds, high-cancel accounts, large COD orders) for human review — never auto-freezing accounts.
6. **B2B Marketplace Account Onboarding (`BusinessAccount`):** GSTIN verification requests, wholesale spending limits, separated from consumer pricing, reviewed in Admin.
7. **Platform Emergency Flags:** Audit-logged global maintenance mode & order-acceptance pause switches.

## Future External-Key Milestones
- Connect live `RAZORPAY_*`, `GEMINI_API_KEY`/`OPENAI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `REDIS_URL`, `CLOUDINARY_*`, and `SENTRY_DSN` in staging/production.
- Add OCR adapter for supplier invoice ingestion and visual embedding search for image-based product discovery.
- Run k6 load tests, automated Playwright E2E regression suites, and scheduled `mongodump` restore drills.

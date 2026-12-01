# BookPulse — Amazon Book Scouting, Market Intelligence & Repricing Suite

Clean-room full-stack implementation uniting the workflows of:
- **Bookz Pro** (`panel.bookzpro.com`) — Inventory & Sales Dashboard, Rapid Lister + FBA Boxing & Thermal Labels, Intelligent Repricer with Global Payout Limit, Stock & Multi-Channel FBM Manager, Sorter + SBYB Routing, and Refund Hunter.
- **Bookzy Mobile** (`id1610166502`) — Mobile-responsive Barcode/Voice/Manual Scout, Top-Tier Triggers (`K`/`M` ASR + Sold Days), `MU/FU/FN/MN` 4-grid Offer Matrix, Restricted Warnings + Ungating, Active Stock/Previous Orders Sync, Offline Database Mode, and Sold Today Feed.
- **Keepa** (`keepa.com`) — Synchronized Multi-Pane SVG Charts (Amazon shaded area, Buy Box, New/Used FBA/FBM, Warehouse, Sales Rank, Offer Counts), Buy Box Statistics, Offers Table, Product Finder, Deals, Category Tree & Best Sellers, Seller Lookup, Tracking Alerts, and `csv[0..35]` JSON/CSV Inspector.

## Architecture

- **`packages/core`** — Shared TypeScript domain models, Amazon BMVD/FBA fee & payout floor math, Keepa time-minute & `csv[0..35]` parsers, Bookzy trigger evaluator, Bookz Pro repricing engine, and deterministic 365-day market catalog.
- **`apps/api`** — Node 22 + built-in `node:sqlite` REST server + plug-and-play **Amazon SP-API (LWA OAuth2)** and **Keepa API** adapters.
- **`apps/web`** — Responsive Vite + React + Tailwind SPA. Automatically detects `apps/api` locally and seamlessly runs in standalone **Browser Demo Engine** mode (`localStorage` + `@bookpulse/core`) when deployed statically to **GitHub Pages**.

## Local Development

```bash
npm install
npm run build
npm test
npm run dev
```

- Web UI: `http://127.0.0.1:5173`
- Backend API: `http://127.0.0.1:4000`

## Plug-and-Play Live API Keys

Copy `.env.example` to `.env` (or configure in **API & Settings** inside the UI while running `apps/api`):
- **Amazon SP-API (LWA-only, no AWS IAM SigV4 needed):** `SP_API_CLIENT_ID`, `SP_API_CLIENT_SECRET`, `SP_API_REFRESH_TOKEN`, `SP_API_SELLER_ID`, `SP_API_MARKETPLACE_ID`.
- **Keepa API:** `KEEPA_API_KEY`, `KEEPA_DOMAIN_ID`.

## Publishing to GitHub Pages

1. Open this repository in **GitHub Desktop** and click **Publish repository**.
2. In your GitHub repo settings, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The included workflow `.github/workflows/deploy-pages.yml` automatically runs tests, builds `apps/web/dist`, and deploys the live interactive demo to GitHub Pages.

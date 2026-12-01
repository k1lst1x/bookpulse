# Clean Room Reverse-Engineering Specification

This document maps the observed functional behavior of **Bookz Pro**, **Bookzy**, and **Keepa** to BookPulse's original clean-room modules.

## 1. Functional Mapping

| Reference Product | Module / Feature | BookPulse Implementation |
|---|---|---|
| **Bookz Pro** | Dashboard (Active/Reserved/Inbound, Ave/Total Price & Payout bars, Buy Box & Min/Max Health, ASR & Age Distribution, To-Do List) | `apps/web/src/pages/DashboardPage.tsx`, `apps/api/src/service.ts` |
| **Bookz Pro** | Rapid Lister (LOCK workflow, Condition notes, SKU builder, FBA Batch Boxing, Thermal Label printing) | `apps/web/src/pages/ListerPage.tsx`, `PrintableLabelModal.tsx` |
| **Bookz Pro** | Repricer (Global Payout Limit floor solver, ASR buckets, Push Buy Box Up, Ignore Just Launched / low feedback, Amazon rules, audit log) | `packages/core/src/repricer.ts`, `packages/core/src/fees.ts`, `RepricerPage.tsx` |
| **Bookz Pro** | Stock Manager & FBM Manager (SKU tags, split-screen Market Insights, bulk min/max & removal orders, multi-channel sync) | `apps/web/src/pages/StockManagerPage.tsx` |
| **Bookz Pro** | Sorter (FBA / FBM / SBYB Buyback / Recycle routing + audio cues) | `apps/web/src/pages/SorterPage.tsx` |
| **Bookz Pro** | Refund Hunter (Lost/Damaged/Return/Fee claims + manual TOS-safe case submission) | `apps/web/src/pages/RefundHunterPage.tsx` |
| **Bookzy Mobile** | Scan (Camera BarcodeDetector, Voice search, BUY/HOLD/REJECT banner, 6m ASR, Sold Days, eScore, MU/FU/FN/MN grid, Used/New BB & Amazon strip, Restricted + Ungate, Active Stock & Orders) | `apps/web/src/pages/ScoutPage.tsx`, `BarcodeScannerModal.tsx`, `packages/core/src/triggers.ts` |
| **Bookzy Mobile** | Triggers (`K`/`M` ASR limits, profit/ROI, Sold Days), Offline Database Mode, Sold Today KPIs | `apps/web/src/pages/ScoutPage.tsx`, `packages/core/src/catalog.ts` |
| **Keepa** | Multi-Pane Interactive Chart (Amazon area, Buy Box, New/Used FBA/FBM, Sales Rank, Offers, Legend toggles, Timeframes, Hover crosshair) | `apps/web/src/components/KeepaChart.tsx` |
| **Keepa** | Stats Table, Offers, Buy Box Statistics, Product Finder, Deals, Category Tree & Best Sellers, Seller Lookup, Tracking Alerts, `csv[0..35]` JSON/CSV | `packages/core/src/keepa.ts`, `apps/web/src/pages/KeepaExplorerPage.tsx` |

## 2. Live API Readiness

- **SP-API (`apps/api/src/adapters/spApiClient.ts`)**: LWA OAuth 2.0 token exchange (`https://api.amazon.com/auth/o2/token`), token caching, `429` exponential backoff, and endpoints for Catalog Items `2022-04-01`, Competitive Summary `2022-05-01`, Item Offers Batch `v0`, Product Fees `v0`, Listings Restrictions `2021-08-01`, and Listings Items `2021-08-01`.
- **Keepa (`apps/api/src/adapters/keepaClient.ts`)**: Token bucket status check (`/token`), product time-series fetcher (`/product`), Keepa minute epoch (`+21,564,000`) conversion, and `csv[0..35]` stream decoding.

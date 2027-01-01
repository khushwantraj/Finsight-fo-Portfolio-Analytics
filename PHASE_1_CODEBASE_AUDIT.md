# Phase 1 Codebase Audit — FinSight Research Foundations

**Audit Date:** 2026-12-28
**Scope:** Local workspace codebase (`/`) — React 19 + TypeScript 6 + Vite 8 + Tailwind CSS v4 + Express 5 + Firebase Auth / Firestore Enterprise (`elaborate-port-smbw7`).
**Live Deployment Disclosure:** This isolated development container cannot inspect the live publicly deployed URL (`ais-pre-5u6bivuvy5cer4ecxnm35o-646103847229.asia-southeast1.run.app`). All findings below reflect the exact workspace source code.

---

## 1. Search Results for Previously Referenced Research Modules

A case-insensitive regex grep across `.` (excluding `node_modules`, `dist`, `.git`, `.playwright-cli`, `public`) checked for:
`FundComparisonView|FundUniverse|FundResearch|SecurityMaster|ResearchScore|InvestmentResearch|ResearchWorkspace|ResearchProjects|FundScreener|FinancialMethodology|ChartCard|DataConnections|HistoricalFX|rolling.*(vol|sharpe|beta|return)|fee.?drag`

| Symbol / Concept | Workspace Status | Classification | Notes |
| --- | --- | --- | --- |
| `FundComparisonView` (5 tabs) | 0 matches | Not implemented | Phase 2+ target. Do not fabricate or add dead nav item. |
| `FundUniverse` | 0 matches | Not implemented | **Implemented in Phase 1C** (`components/research/FundUniverseView.tsx`). |
| `FundResearch` | 0 matches | Not implemented | **Implemented in Phase 1C** (`components/research/FundDetailView.tsx`). |
| `SecurityMaster` | 0 matches | Not implemented | **Implemented in Phase 1B** (`types/research.ts`, `utils/researchEngine.ts`). |
| `ResearchScore` | 0 matches | Not implemented | Phase 2+ target. |
| `InvestmentResearch` | 0 matches | Not implemented | **Implemented in Phase 1A/1E** (FinSight Research workspace). |
| `ResearchWorkspace` | 0 matches | Not implemented | **Implemented in Phase 1A** (dual-workspace switcher & shell). |
| `ResearchProjects` | 0 matches | Not implemented | Phase 2+ target. |
| `FundScreener` | 0 matches | Not implemented | Phase 2+ quantitative engine. Basic discovery filters built in Phase 1C. |
| `FinancialMethodology` | Doc exists (`FINANCIAL_METHODOLOGY.md`) | Partial (doc only) | No UI module yet; **Phase 1 adds `RESEARCH_METHODOLOGY.md`**. |
| `ChartCard` | 0 matches | Not implemented | Reusable `Card.tsx` and `ChartModal.tsx` exist and are reused. |
| `DataConnections` | 0 matches | Not implemented | Covered by `components/DataQualityCentre.tsx` (8 providers). |
| `HistoricalFX` (10-currency matrix) | 0 matches | Partially implemented | `GET /api/market/fx/history` exists for USD/INR only (ECB Frankfurter API). Extended in Phase 1 to `/api/market/fx/pair` for supported ECB pairs; unsupported pairs return honest error. |
| Rolling volatility / Sharpe / beta / returns / fee drag | 0 matches | Not implemented | Phase 2+ financial analytics phase. Not fabricated in Phase 1. |
| 10-currency support | `SupportedCurrency = 'INR' | 'USD'` only | Partially implemented | Personal keeps `'INR' | 'USD'`. Research adds separate `ResearchCurrency` (10 currencies: GBP, INR, USD, EUR, JPY, CHF, CAD, AUD, SGD, HKD). |

**Discrepancies vs. Earlier `FEATURE_STATUS.md`:** None of the institutional research modules listed above existed as disconnected components in the workspace; they had to be built cleanly from scratch on top of the existing infrastructure.

---

## 2. Existing Reusable Infrastructure (Preserved & Reused)

- **Market Data Proxy (`server.ts` & `services/marketDataService.ts`)**:
  - `GET /api/market/mf/search?q=` — Zero-key live Indian AMFI scheme search via `api.mfapi.in`.
  - `GET /api/market/mf/:schemeCode` — Zero-key live daily NAV series (default 400 recent rows; Phase 1 adds optional `?full=1` up to 1,500 rows for multi-year research charts).
  - `GET /api/market/fx` & `GET /api/market/fx/history` — European Central Bank spot & USD/INR history via Frankfurter API (Phase 1 adds `/api/market/fx/pair` for any ECB-supported base/quote pair).
  - `GET /api/market/cpi` & `GET /api/market/cpi/history` — World Bank Open Data official India CPI (`FP.CPI.TOTL.ZG`).
  - `GET /api/market/quote` — Alpha Vantage proxy (requires `ALPHA_VANTAGE_API_KEY`).
  - `POST /api/gemini` — `@google/genai` Interactions API proxy (requires `GEMINI_API_KEY`).
  - `GET /api/audit-logs`, `POST /api/sheets/log` — Local audit logging & Google Sheets integration.
- **Data Safety & Parsing (`utils/csvImport.ts`)**: `escapeCsvCell` formula-injection neutralization, delimited parser, and 3σ outlier check.
- **UI Components**: `Card.tsx`, `ChartModal.tsx`, `MethodologyTooltip.tsx`, `CommandPalette.tsx`, `DataQualityCentre.tsx`, `Disclaimer.tsx`, `WealthTrajectory3D.tsx` (with 2D Recharts fallback for software WebGL environments).
- **Spreadsheet Package**: `xlsx` (SheetJS) was not in `package.json`; installed in Phase 1 to deliver genuine native `.xlsx` import, export, and templates.
- **Persistence & Auth (`lib/firebase.ts`, `firestore.rules`)**: Firebase Auth + Firestore Enterprise. Personal data remains strictly untouched and isolated; `firestore.rules` is not weakened.

---

## 3. Scope Boundaries Enforced in Phase 1

- Zero deletion or regression of existing FinSight Personal features.
- Zero login wall, KYC, PAN, or personal financial info required to use `FinSight Research` or the public `Explore Investment Research Case Study`.
- Zero dead buttons or placeholder navigation entries for Phase 2+ modules (`Fund Screener`, `Fund Comparison`, `Due Diligence`, `Scoring`, `Committee`, `Decision Journal`).
- Zero fabricated fund returns, NAVs, ISINs, AUMs, or ongoing charges. Missing values always display `N/A` or `Missing Information` — never `0.00%`.
- Explicit separation of `FinSight Personal`, local `FinSight Research`, and isolated read-only `Research Case Study Demonstration` (`Research in Progress`).

# FinSight Feature Status

Status Classification:
- `COMPLETED` — Implemented cleanly, wired end-to-end, free of hardcoded/mock data, and verified.
- `PARTIALLY COMPLETED` — Functional with documented fallback limitations pending optional external feeds.
- `REQUIRES CONFIGURATION` — Code complete; requires user/admin environment secrets or deployment setup.
- `UNVERIFIED` — Exists in repo but outside automated execution scope (e.g., live Google OAuth sign-in or physical mic WebSocket stream).

| Feature | Module(s) | Status | Notes |
|---|---|---|---|
| **Senior Fintech Design System (Light/Dark)** | `app/globals.css`, `index.html`, `Card.tsx`, `Header.tsx`, `Sidebar.tsx` | `COMPLETED` | Replaced CSS `invert(1)` hack with explicit Navy (`#0B1426`/`#162238`), Blue (`#2563EB`/`#3B82F6`), Emerald (`#059669`), Red (`#DC2626`), Amber (`#D97706`) Light/Dark tokens, tabular numerals, and Light/Dark/System cycle. |
| **Collapsible Sidebar, Breadcrumbs & `Ctrl+K` Command Palette** | `Sidebar.tsx`, `Breadcrumbs.tsx`, `CommandPalette.tsx`, `Header.tsx`, `MobileSidebar.tsx` | `COMPLETED` | Desktop collapsible sidebar (`256px`/`72px`), breadcrumb navigation, global keyboard command palette (`Ctrl+K` / `Cmd+K`) searching workspaces, holdings, watchlists, expenses, and formulas. |
| **3-Question Analyst Briefing, Fullscreen Charts & Date Filters** | `Dashboard.tsx`, `InvestmentPortfolio.tsx`, `ChartModal.tsx`, `MethodologyTooltip.tsx` | `COMPLETED` | Every primary view answers *What happened? Why does it matter? What should the analyst investigate next?*; supports `1M`/`3M`/`6M`/`1Y`/`5Y`/`All`/`Custom` filters, chart fullscreen modal, column customizer (`localStorage`), CSV export, and contextual methodology tooltips. |
| **Customizable Watchlists** | `components/WatchlistView.tsx`, `utils/analyst.ts`, `firestoreService.ts` | `COMPLETED` | Track Indian Mutual Funds (`AMFI:<code>`) and equities against target entry prices with Entry Zone badges, inline target editing, live quote/NAV sync, and 1-click Convert to Portfolio. |
| **Live Indian AMFI Mutual Fund NAV API** | `server.ts`, `services/marketDataService.ts`, `InvestmentForm.tsx`, `WatchlistView.tsx` | `COMPLETED` | Zero-key live AMFI scheme search (`GET /api/market/mf/search`) and historical NAV series (`GET /api/market/mf/:schemeCode` via `api.mfapi.in`), auto-populating verified portfolio growth history points. |
| **User Onboarding, KYC Suitability & Google Forms Sync** | `components/KycOnboarding.tsx`, `services/googleFormsService.ts`, `lib/firebase.ts` | `COMPLETED` (UI & Code) / `UNVERIFIED` (Live Google OAuth Popup) | 4-step KYC onboarding with local PAN regex validation + masking (`ABCDE****F` — raw PAN never persisted), deterministic 0–100 suitability score, and explicit user-confirmed Google Forms API sync (`forms.body`, `forms.responses.readonly`, `drive.file`) using in-memory OAuth token. |
| **Core Deterministic Engine** | `utils/calculations.ts`, `utils/analyst.ts` | `COMPLETED` | Weighted CAGR with `< 1y` diagnostics, Fisher real return, emergency fund, reality check compounding, FX conversion without hardcoded fallback. |
| **Multi-Currency Switcher (`INR`/`USD`)** | `App.tsx`, `server.ts`, `marketDataService.ts` | `COMPLETED` | Syncs live ECB `USD/INR` via Frankfurter; refuses USD switch if ECB FX unavailable. |
| **Data Quality Centre (8 Audited Providers)** | `components/DataQualityCentre.tsx`, `services/dataQualityService.ts` | `COMPLETED` | Tracks 8 providers (including AMFI India Mutual Fund NAV API) with 10 metadata dimensions, live sync triggers, CSV/TSV import & export, Figure Provenance Inspector. |
| **CSV/Excel-Compatible Importer** | `utils/csvImport.ts`, `DataQualityCentre.tsx` | `COMPLETED` | Parses holdings, historical closes (date, currency, duplicate, `>3σ` outlier checks), and category CPI overrides. |
| **Verified Portfolio Growth Chart** | `components/InvestmentPortfolio.tsx`, `PortfolioGrowthChart.tsx` | `COMPLETED` | Zero linear interpolation; plots strictly observed history (AMFI NAVs, CSV closes, or Demo Sandbox) or prompts user transparently. |
| **Isolated Demo Sandbox** | `data/demoSandbox.ts`, `App.tsx`, `Homepage.tsx` | `COMPLETED` | Read-only isolation from `localStorage` and Firestore; auto-disabled upon sign-in. |
| **Personal Inflation Calculator** | `components/PersonalInflationCalculator.tsx` | `PARTIALLY COMPLETED` | Supports CSV overrides + World Bank national CPI; built-in category/city rates remain labeled `Static Proxy (Unverified)` without live MoSPI/Truflation feed. |
| **Alpha Vantage Live Equity Quotes** | `server.ts`, `alphaVantageService.ts`, `InvestmentPortfolio.tsx` | `REQUIRES CONFIGURATION` | Proxied cleanly on `/api/market/quote`; requires `ALPHA_VANTAGE_API_KEY` env var on server. |
| **Gemini Research Assistant (`AiAdvisor` & `Chatbot`)** | `server.ts`, `services/geminiService.ts`, `AiAdvisor.tsx`, `Chatbot.tsx` | `REQUIRES CONFIGURATION` | Uses `ai.interactions.create` (`gemini-helium`, Google Search citations, bounded context); requires `GEMINI_API_KEY` env var on server. |
| **Voice Assistant (Live Audio)** | `components/VoiceAssistant.tsx` | `UNVERIFIED` | Positioned cleanly bottom-right beside Chatbot; requires `GEMINI_API_KEY` + live microphone browser permission. |
| **Portfolio Risk, HHI Concentration & Rebalancing** | `utils/portfolioAnalytics.ts`, `components/InvestmentPortfolio.tsx` | `COMPLETED` | Calculates Herfindahl-Hirschman Index (0–10,000), overweight holding warnings (`>25%`), unquoted asset count, Actual vs. KYC Risk-Tier Target grouped bar chart, and zero-sum deterministic INR Buy/Trim/Hold deltas (`±2%` band). |
| **Financial Calculators (SIP Goal Planner & Post-Tax Real Return)** | `utils/portfolioAnalytics.ts`, `components/EmergencyFundTool.tsx` | `COMPLETED` | Deterministic inflation-adjusted monthly SIP annuity planner (with current-portfolio pre-fill) and Fisher post-tax real return calculator linked to `user.incomeTaxRate` and personal inflation. |
| **Live Multi-Year Macro Charts (World Bank CPI & ECB USD/INR)** | `server.ts`, `marketDataService.ts`, `PersonalInflationCalculator.tsx`, `InvestmentRealityCheck.tsx` | `COMPLETED` | Zero-key `GET /api/market/cpi/history` (15Y World Bank India CPI bars + personal benchmark line + fullscreen modal) and `GET /api/market/fx/history?range=1Y\|3Y\|5Y` (ECB spot trend + annualized INR depreciation %). |
| **Audit Logging Viewer, Filter/Export & JSON Backup/Restore** | `server.ts`, `components/DataQualityCentre.tsx`, `App.tsx`, `utils/portfolioAnalytics.ts` | `COMPLETED` | Live `GET /api/audit-logs` viewer with search filter, `Export Audit CSV`, full versioned JSON backup download (excluding Demo Sandbox), and Zod-validated JSON restore with preview confirmation & raw PAN/demo stripping. |
| **NIFTY 50 Indexed Benchmark Overlay (`AMFI:120716`)** | `utils/portfolioAnalytics.ts`, `components/InvestmentPortfolio.tsx`, `services/marketDataService.ts` | `COMPLETED` | On-demand live `AMFI:120716` fetch normalizing strictly overlapping observed dates to `Base = 100` (linear segments, zero interpolation) with Portfolio %, NIFTY 50 %, and Relative Alpha KPI chips. |
| **Print-Ready Executive Report & Hardened CSV Exports** | `utils/csvImport.ts`, `Dashboard.tsx`, `InvestmentPortfolio.tsx`, `DataQualityCentre.tsx`, `Header.tsx`, `Sidebar.tsx` | `COMPLETED` | Added `Print / PDF` button with `print:hidden` navigation/assistant chrome, `escapeCsvCell` formula-injection neutralization across all CSV exports, and isolated Dashboard `savingsGoals` in Demo Sandbox. |
| **Firebase Auth & Expanded Cloud Firestore Sync** | `lib/firebase.ts`, `services/firestoreService.ts`, `firestore.rules` | `COMPLETED` (Rules & Code) / `UNVERIFIED` (Live Google OAuth) | Rules deployed to `elaborate-port-smbw7`; covers `users`, `expenses`, `investments`, `watchlists`, `verifiedPrices`, `importedInflation`, and masked `kycProfile`. Live popup OAuth requires interactive Google user session. |


---

## Phase 1: FinSight Research Status (2026-12-28)
- Dual-Workspace Shell (`Personal` ↔ `Research`) & Command Palette integration — **Completed and verified**
- Research Overview (12 clickable KPIs, Recharts distributions, zero-fabrication empty state) — **Completed and verified**
- 3-Level Security Master (`FundStrategy`, `FundShareClass`, `ExchangeListing`) & Fund Universe table — **Completed and verified**
- Live AMFI Full-History Lookup & Add Modal (tested scheme `122639`, 1,500 rows) — **Completed and verified**
- Individual Fund Detail (price-only NAV chart, provenance inspector, `N/A` missing fees) — **Completed and verified**
- Investment Mandates & Flagship UK–India Mandate (`GBP`, non-endorsement notice) — **Completed and verified**
- Research Collections & Immutable Deep-Copy Snapshots — **Completed and verified** (snapshot immutability unit-tested)
- Research Documents & Manual Field Evidence Registry — **Completed and verified**
- Research Data Quality Warnings & Completeness % — **Completed and verified**
- 11-Step Native XLSX/CSV Import Wizard (12 templates, validation, rollback) — **Partially implemented** (engine + XLSX round-trip + rollback unit-tested; full interactive browser upload/rollback click-through deferred)
- Research Settings (10 currencies, live ECB FX pair check) — **Completed and verified**
- Public Research Case Study Demo (isolated read-only mode) — **Completed and verified**
- Authenticated Cloud Sync (Firestore) for Research workspace — **Not implemented** (deferred to keep existing `firestore.rules` untouched in Phase 1)


---

## Phase 2.5 Verified Update (Engine v2.5.0)
- **Historical FX Integrity (Defect 1)**: `COMPLETED AND VERIFIED` — missing/stale historical FX never substitutes INR metrics into GBP; returns `null`/`N/A` while preserving `native*` reference figures and `fxDiagnostics`.
- **Point-in-Time History Safeguards (Defect 2)**: `COMPLETED AND VERIFIED` — `asOfDate` filters NAV observations, FX rates, benchmarks, and factsheet `publicationDate`; 60 monthly points => `null` 5Y CAGR, 61 points => valid 5Y CAGR; future-inception strategies excluded.
- **UK Investor Accessibility Enforcement (Defect 3)**: `COMPLETED AND VERIFIED` — `tpl_uk_india_equity` enables mandatory `c_uk_access`; disabling flags `accessibilityBypassed` + `modifiedFromTemplate` with justification input while preserving the default template.
- **Public Showcase Isolation (Defect 4)**: `COMPLETED AND VERIFIED` — frozen `publishedShowcaseState` separated from `sandboxResearchState` and private workspace; analyst-controlled status (`Research in Preparation`).
- **Data Quality Severity Reconciliation (Defect 5)**: `COMPLETED AND VERIFIED` — `totalFindings === criticalErrors + warnings + informationalNotices`, overlapping category tags visually separated.
- **Empty-Set Jaccard Stability (Defect 6)**: `COMPLETED AND VERIFIED` — `computeJaccardSimilarity([], [])` returns `null` (`N/A`), never `100%`; non-binding criteria flagged explicitly.
- **Screening Run Identification & Governance (Defect 7)**: `COMPLETED AND VERIFIED` — `engineVersion: '2.5.0'`, unique `displayTitle`, `calculationContext`, comparison diff flags, disabled-rule visibility, zero-entering funnel `N/A`, and legacy pre-v2.5 re-run link.
- **17-Sheet XLSX Export Numeric Formatting**: `COMPLETED AND VERIFIED` — percentages stored numerically as decimals (`1.50%` => `0.015`, format `0.00%`), missing values as `'N/A'`, frozen headers, and snapshot reconciliation.
- **WebGL Fallback Resilience**: `COMPLETED AND VERIFIED` — `WealthTrajectory3D` falls back cleanly to 2D Recharts when WebGL context creation fails.

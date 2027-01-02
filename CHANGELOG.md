# FinSight Changelog

## [Phase 5: NIFTY 50 Benchmark Overlay, Backup Restore, Hardened CSV, Print Mode & Sandbox Fix] - 2026-12-27

### Added
- **Live AMFI NIFTY 50 Indexed Benchmark Overlay (`utils/portfolioAnalytics.ts`, `components/InvestmentPortfolio.tsx`)**:
  - Added `buildIndexedBenchmarkComparison` aligning strictly observed portfolio history dates with live `AMFI:120716` (`UTI Nifty 50 Index Fund - Direct Plan - Growth`) NAVs on a `Base = 100` linear Recharts line chart (zero spline overshoot, zero interpolation) with Portfolio %, NIFTY 50 %, and Relative Alpha KPI chips.
- **Validated JSON Workspace Backup Restore (`utils/portfolioAnalytics.ts`, `components/DataQualityCentre.tsx`, `App.tsx`)**:
  - Added Zod-validated `parseWorkspaceBackupJson` enforcing schema version `1.0` & `FinSight` application identity, automatically stripping Demo Sandbox rows and any raw PAN fields, with an inline preview/confirmation card before applying locally and syncing to Firestore when signed in.
- **Audit Log Filtering & CSV Export (`components/DataQualityCentre.tsx`)**:
  - Added text filtering across `page`, `action`, and `details` plus `Export Audit CSV` using formula-safe escaping.
- **Print-Ready Executive Report (`components/Dashboard.tsx`, `Header.tsx`, `Sidebar.tsx`, `Chatbot.tsx`, `VoiceAssistant.tsx`)**:
  - Added `Print / PDF` button (`window.print()`) and `print:hidden` utilities across navigation, sidebars, action toolbars, and floating assistants.

### Fixed & Hardened
- **CSV Formula Injection Protection (`utils/csvImport.ts`, `Dashboard.tsx`, `InvestmentPortfolio.tsx`, `DataQualityCentre.tsx`)**: Added `escapeCsvCell` neutralizing leading `=`, `+`, `-`, `@`, `\t`, `\r` characters across all CSV downloads.
- **Dashboard Demo Sandbox Goal Isolation (`components/Dashboard.tsx`)**: Prevented `savingsGoals` from reading/overwriting real `localStorage` while Isolated Demo Sandbox is active.
- **UI Icon & Tooltip Polish (`components/Icons.tsx`, `components/InvestmentPortfolio.tsx`)**: Fixed malformed `CogIcon` SVG path in the Portfolio tab bar and aligned `MethodologyTooltip` `(i)` inline beside the Portfolio Growth chart title.

---

## [Phase 4: Risk Analytics, Rebalancing, Live Macro Charts, Calculators & Audit Log Viewer] - 2026-12-27

### Added
- **Live Macro History Proxy Endpoints (`server.ts`, `services/marketDataService.ts`, `types.ts`)**:
  - `GET /api/market/cpi/history`: 15-year chronological World Bank India CPI (`FP.CPI.TOTL.ZG`) series.
  - `GET /api/market/fx/history?range=1Y|3Y|5Y`: Downsampled ECB Frankfurter `USD/INR` spot history with total move % and annualized INR depreciation %.
- **Portfolio Risk, Concentration & KYC Rebalancing (`utils/portfolioAnalytics.ts`, `components/InvestmentPortfolio.tsx`)**:
  - Upgraded the `Risk Profile` tab with weighted Risk Score, HHI Concentration index (`0–10,000`), Top Holding exposure, `>25%` overweight alerts, unquoted asset count, Actual vs. Target grouped Recharts bar chart, and zero-sum Buy/Trim/Hold INR rebalancing table synced to `kycProfile.riskTier`.
- **Financial Calculators Expansion (`components/EmergencyFundTool.tsx`)**:
  - Added **Inflation-Adjusted SIP Goal Planner** (with one-click current portfolio pre-fill) and **Post-Tax Real Return Calculator** synced to `user.incomeTaxRate` and personal inflation.
- **Macro Trend Visualizations (`components/PersonalInflationCalculator.tsx`, `components/InvestmentRealityCheck.tsx`)**:
  - Added **Official India CPI History** Recharts bar chart with personal inflation reference line and fullscreen `ChartModal`.
  - Added **Verified USD / INR Trend (ECB Reference Rate)** Recharts area chart with `1Y`/`3Y`/`5Y` toggle.
- **Audit Activity Log Viewer & JSON Workspace Backup (`components/DataQualityCentre.tsx`, `App.tsx`)**:
  - Added live `GET /api/audit-logs` viewer table with manual refresh and `Export JSON Backup` (strictly refusing/excluding Demo Sandbox data).
- **Unit Tests (`utils/portfolioAnalytics.test.ts`)**: Added 11 unit tests covering risk metrics, HHI, rebalancing invariants, SIP goal math (including 0%-return & already-funded edges), post-tax Fisher real returns, and backup sandbox isolation.

### Polished
- Aligned `MethodologyTooltip` `(i)` buttons tightly inline beside section headings inside `EmergencyFundTool.tsx`, `PersonalInflationCalculator.tsx`, and `InvestmentRealityCheck.tsx`.

---

## [Phase 2 & Phase 3: Senior Fintech Design System, AMFI Mutual Funds, KYC & Google Forms] - 2026-12-21

### Added
- **Senior Fintech Light & Dark Design System (`app/globals.css`, `index.html`, `Card.tsx`, `Header.tsx`, `Sidebar.tsx`, `MobileSidebar.tsx`)**:
  - Added Navy (`#0B1426`/`#162238`), Blue (`#2563EB`/`#3B82F6`), Emerald (`#059669`), Red (`#DC2626`), and Amber (`#D97706`) Light & Dark semantic tokens (`@custom-variant dark`), pre-paint `finsight_theme` loader, and `tabular-nums` alignment across financial figures.
  - Added collapsible desktop `Sidebar` (`256px`/`72px`), `Breadcrumbs`, and global `Ctrl+K` / `Cmd+K` `CommandPalette`.
- **Analyst Workflows (`utils/analyst.ts`, `Dashboard.tsx`, `InvestmentPortfolio.tsx`, `ChartModal.tsx`, `MethodologyTooltip.tsx`)**:
  - Added deterministic 3-Question Analyst Briefing (*What happened? Why does it matter? Investigate next*), expandable fullscreen `ChartModal`, `1M`/`3M`/`6M`/`1Y`/`5Y`/`All`/`Custom` date filters, portfolio column customizer (`localStorage`), CSV exports, and inline `MethodologyTooltip` disclosures.
- **Customizable Watchlists (`components/WatchlistView.tsx`)**:
  - Added AMFI Mutual Fund and equity tracking with target entry zones, inline target edits, live NAV/quote refresh, and 1-click conversion into active holdings.
- **Live Indian AMFI Mutual Fund NAV Proxy (`server.ts`, `services/marketDataService.ts`, `services/dataQualityService.ts`, `InvestmentForm.tsx`)**:
  - Added zero-key `GET /api/market/mf/search` and `GET /api/market/mf/:schemeCode` (`https://api.mfapi.in`), auto-populating NAV & up to 400 historical observations into `verifiedPrices` and registering Provider #8 in Data Quality Centre.
- **4-Step KYC Onboarding & Google Forms OAuth2 Sync (`components/KycOnboarding.tsx`, `services/googleFormsService.ts`, `lib/firebase.ts`)**:
  - Added PAN format validation + irreversible local masking (`ABCDE****F`), deterministic 0–100 suitability risk scoring, client-side Google Forms API v1 create/read/update/response-sync with in-memory OAuth access tokens (`WORKSPACE_FORMS_SCOPES`), `.gsi-material-button` UI, and explicit Drive confirmation dialog.
- **Expanded Cloud Firestore Persistence & Security (`firebase-blueprint.json`, `firestore.rules`, `lib/firestoreValidation.ts`, `services/firestoreService.ts`)**:
  - Added owner-scoped persistence and rules for `watchlists`, `verifiedPrices`, `importedInflation`, and masked `kycProfile` fields; deployed updated `firestore.rules` to project `elaborate-port-smbw7`.

### Fixed
- **Firestore Enterprise Database Connection (`lib/firebase.ts`)**: Targeted Enterprise database ID `ai-studio-remixfinsightyou-508c92bf-6700-4d2f-b3de-225b8c024ff3` cleanly when `firestoreDatabaseId` is omitted from `firebase-applet-config.json`, eliminating browser `Database '(default)' not found` warnings.
- **Floating Assistant Clearance (`components/VoiceAssistant.tsx`)**: Repositioned Voice Assistant FAB from `bottom-6 left-6` to `bottom-6 right-24` so it never overlaps the Sidebar's bottom status card.
- **Light Theme Compatibility**: Removed legacy `html.light-theme { filter: invert(1)... }` CSS filter across all views and modals (`AiAdvisor`, `Homepage`, `Footer`, `ConsentModal`, `ManageCategoriesModal`, `Chatbot`, etc.).

---

## [Phase 1 Foundation & Data Verification Audit] - 2026-12-21

### Added
- **Data Quality Centre (`components/DataQualityCentre.tsx`, `services/dataQualityService.ts`)**: 7-provider metadata audit, live sync triggers, CSV/TSV template importer & file upload, validated export, Figure Provenance Inspector, and Isolated Demo Sandbox.
- **Verified Macro Proxy Endpoints (`server.ts`, `services/marketDataService.ts`)**: `GET /api/market/fx`, `GET /api/market/cpi`, `GET /api/market/quote`, `POST /api/sheets/log`, `GET /api/audit-logs`.
- **Verified CSV Importer (`utils/csvImport.ts`)** and **Deterministic Calculation Helpers (`utils/calculations.ts`)**.
- **Root Project Documentation** (`PROJECT_INSTRUCTIONS.md`, `ARCHITECTURE.md`, `FINANCIAL_METHODOLOGY.md`, `DATA_SOURCES.md`, `DESIGN_SYSTEM.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `FEATURE_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, `KNOWN_ISSUES.md`, `CHANGELOG.md`, `TESTING.md`).

### Removed / Security Hardened
- Removed hardcoded client `ALPHA_VANTAGE_API_KEY`, silent `MOCK_USER` identity, hardcoded `83.5` USD/INR fallback, synthetic portfolio interpolation, and silent 3D mock baselines.


## 2026-12-28 — Phase 1: FinSight Research Workspace
- Added isolated `FinSight Research` workspace alongside `FinSight Personal` with Variation 3 styling and slate-blue/teal institutional accents.
- Implemented 3-level Security Master (`FundStrategy`, `FundShareClass`, `ExchangeListing`), Fund Universe, Fund Detail (price-only NAV chart), Investment Mandates (flagship UK–India `GBP` mandate), Research Collections & immutable Snapshots, Research Documents, Research Data Quality, Research Settings (10 currencies), 11-step native XLSX/CSV Import Wizard (12 templates), and isolated Public Case Study Demo.
- Extended Express proxy (`server.ts`) with `?full=1` AMFI NAV history (up to 1,500 daily rows) and `/api/market/fx/pair` (ECB Frankfurter API).
- Fixed SheetJS `XLSX.write(..., { type: 'array' })` returning raw `ArrayBuffer` instead of `Uint8Array`.
- Widened Fund Universe global search input and added sidebar arrow horizontal padding.
- Added `utils/researchEngine.test.ts` (47/47 total tests passing) and Phase 1 documentation suite.


---

## [Phase 2.5 — Engine v2.5.0] - 2027-01-01
### Fixed
- **Defect 1**: Prevented missing/stale historical FX from substituting native INR metrics into GBP reporting-currency calculations (`utils/research/financialMetrics.ts`).
- **Defect 2**: Fixed point-in-time look-ahead bias on `navObservationCount`, `fundAgeYears`, `hasFactsheet` (`publicationDate`), recovery dates, and future-inception strategies (`utils/research/screeningEngine.ts`).
- **Defect 3**: Re-enabled mandatory `c_uk_access` rule in `tpl_uk_india_equity` and added recursive `accessibilityBypassed` detection with justification field (`utils/research/screeningEngine.ts`, `QuantitativeScreenerView.tsx`).
- **Defect 4**: Isolated frozen `publishedShowcaseState` from temporary `sandboxResearchState` and private workspace state (`App.tsx`, `ResearchShowcaseView.tsx`).
- **Defect 5**: Reconciled Data Quality summary counts (`totalFindings === criticalErrors + warnings + informationalNotices`) and visually separated overlapping secondary tags (`utils/research/researchQuality.ts`, `ResearchDataQualityView.tsx`).
- **Defect 6**: Changed empty-set Jaccard similarity from `100%` to `null` (`N/A`) across engine, UI, and Excel export (`screeningEngine.ts`, `SensitivityAnalysisView.tsx`, `researchExports.ts`).
- **Defect 7**: Added `engineVersion: '2.5.0'`, unique `displayTitle`, `calculationContext`, comparison diff flags, disabled-rule visibility, legacy pre-v2.5 re-run button, and zero-entering funnel `N/A` (`ScreeningResultsView.tsx`).
- **WebGL Fallback Crash**: Wrapped full Three.js initialization in `try/catch` with hoisted `onContextLost` in `WealthTrajectory3D.tsx`.
### Changed
- **17-Sheet XLSX Export (`researchExports.ts`)**: Percentages exported as native numeric decimal cells (`1.50%` => `0.015`, format `0.00%`), frozen header rows (`ySplit: 1`), and complete `01_Read_Me` metadata (`Execution Date`, `Methodology Version`, `Benchmark`, `Workbook Value Mode`).
- **Analyst-Controlled Showcase Status**: Removed auto-promotion of showcase publication status based on strategy/shortlist count.
- **Expanded Regression Suite (`phase25Regression.test.ts`)**: 88/88 total unit tests passing across 8 suites.

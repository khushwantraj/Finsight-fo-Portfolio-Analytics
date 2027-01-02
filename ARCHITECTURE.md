# FinSight Architecture

## 1. High-Level Stack
- **Frontend**: React 19 (`react`, `react-dom`), TypeScript (`typescript` 6.x), Vite 8 (`vite`, `@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite`, `@tailwindcss/forms`, `app/globals.css`), Recharts (`recharts` 3.x), Three.js (`three`), `canvas-confetti`.
- **Backend Server (`server.ts`)**: Express 5 (`express`) serving:
  - Health-check middleware (`middleware/healthCheck.ts`)
  - Verified market & macro data proxies:
    - `GET /api/market/fx` (ECB spot USD/INR via Frankfurter)
    - `GET /api/market/fx/history?range=1Y|3Y|5Y` (ECB historical USD/INR + annualized INR drift)
    - `GET /api/market/cpi` (World Bank latest official India CPI)
    - `GET /api/market/cpi/history` (World Bank up-to-15Y India CPI history)
    - `GET /api/market/mf/search?q=...` & `GET /api/market/mf/:schemeCode` (zero-key Indian AMFI Mutual Fund search & NAV history via `api.mfapi.in`)
    - `GET /api/market/quote?symbol=...` (Alpha Vantage equity quote proxy using server secret)
  - Gemini AI Interactions API proxy (`POST /api/gemini` using `@google/genai` SDK)
  - Ephemeral live-audio key endpoint (`GET /api/key` used solely by WebSocket `VoiceAssistant`)
  - Audit log endpoints (`POST /api/sheets/log`, `GET /api/audit-logs`, ring buffer max 200 entries)
  - Vite dev middleware in development or static `dist/` SPA bundle in production.
- **Database & Auth**: Firebase Authentication (Google Sign-In OAuth + scoped in-memory Google Workspace Forms/Drive access token) + Cloud Firestore Enterprise database (`ai-studio-remixfinsightyou-508c92bf-6700-4d2f-b3de-225b8c024ff3` on project `elaborate-port-smbw7`), hardened by `firestore.rules` and schema-checked in `firebase-blueprint.json` + `lib/firestoreValidation.ts`.
- **Client Offline Persistence**: `localStorage` (`finsight_user`, `finsight_expenses`, `finsight_investments`, `finsight_watchlist`, `finsight_inv_categories`, `finsight_budgets`, `finsight_verified_prices`, `finsight_imported_inflation`, `finsight_theme`, `finsight_sidebar_collapsed`, `finsight_portfolio_cols`) when signed out, with one-click migration to Firestore upon sign-in (`importLocalWorkspaceToCloud`).

---

## 2. Module & Directory Structure
- `App.tsx`: Root application state coordinator, auth listener (`onAuthStateChanged`), startup ECB FX & World Bank CPI sync, verified vs. Demo Sandbox workspace selector, theme/sidebar/command-palette chrome, currency state, telemetry tracking (`alphaVantageTelemetry`, `amfiTelemetry`, `geminiTelemetry`), workspace JSON backup handler, and page router.
- `utils/`:
  - `calculations.ts`: Deterministic financial engine (CAGR with `<1y` diagnostics, Fisher real return, personal inflation weighting, reality check compounding projections, emergency fund targets, verified historical portfolio series, multi-currency FX formatting).
  - `portfolioAnalytics.ts`: Pure risk & planning engine (asset-class bucketing, HHI concentration index, single-holding overweight flags, KYC risk-tier rebalancing deltas, inflation-adjusted SIP goal planner, post-tax Fisher real return calculator, Demo-Sandbox-excluding workspace JSON backup builder).
  - `analyst.ts`: Date range bounds/filtering, watchlist target alerts, local PAN format validation & masking, deterministic KYC risk scoring, 3-question executive briefing generator, command palette search indexer.
  - `csvImport.ts`: Client-side CSV/TSV parser & validator for holdings, historical closing prices (`>3σ` outlier check, duplicate skip, ISO date check), and category inflation overrides.
- `services/`:
  - `marketDataService.ts`: Calls `/api/market/fx`, `/api/market/fx/history`, `/api/market/cpi`, `/api/market/cpi/history`, `/api/market/mf/*`, and `/api/audit-logs`.
  - `alphaVantageService.ts`: Calls `/api/market/quote` and maps HTTP `429` / `503` explicitly.
  - `truflationService.ts`: Static fallback category inflation table + city proxy estimates (never claimed as live).
  - `dataQualityService.ts`: Compiles the **8-provider** metadata registry displayed in the Data Quality Centre (including AMFI India Mutual Fund NAV API).
  - `googleFormsService.ts`: Client-side Google Forms API v1 create/read/update/response-sync using in-memory OAuth2 token.
  - `geminiService.ts`: Structured JSON & grounded research calls to `/api/gemini`, attaching deterministic engine context and telemetry callbacks.
  - `firestoreService.ts`: Firestore CRUD operations (`users`, `expenses`, `investments`, `watchlists`, `verifiedPrices`, `importedInflation`), payload sanitization, and workspace bootstrap.
  - `loggingService.ts`: Fire-and-forget event logger to `POST /api/sheets/log`.
- `data/demoSandbox.ts`: Read-only isolated sample user, expenses, holdings, and historical quarterly price observations (`DEMO_SANDBOX_*`). Never persisted to `localStorage`, Firestore, or JSON workspace backups.
- `components/`: Focused UI views (`Homepage`, `Dashboard`, `WatchlistView`, `PersonalInflationCalculator`, `InvestmentPortfolio`, `InvestmentRealityCheck`, `WealthTrajectory3D`, `AiAdvisor`, `EmergencyFundTool`, `DataQualityCentre`, `KycOnboarding`, `AccountPage`, `Sidebar`, `MobileSidebar`, `Breadcrumbs`, `CommandPalette`, `ChartModal`, `MethodologyTooltip`, `Chatbot`, `VoiceAssistant`, charts & modals).

---

## 3. Data Flow & Security Boundaries
1. **Verified Macro/Market Flow**:
   - Browser calls Express `/api/market/*` -> Express queries ECB Frankfurter / World Bank / AMFI (`api.mfapi.in`) / Alpha Vantage (using server `ALPHA_VANTAGE_API_KEY`) -> typed payload returns to React state -> `utils/calculations.ts` and `utils/portfolioAnalytics.ts` consume verified series deterministically.
2. **Demo Sandbox Isolation Flow**:
   - Enabling `isDemoSandbox` switches active selectors (`activeUser`, `activeExpenses`, `activeInvestments`, `activeVerifiedPrices`) to `data/demoSandbox.ts` constants.
   - All `localStorage` savers check `if (!authReady || isAuthenticated || isDemoSandbox) return;`, all CRUD mutators call `blockIfSandbox()` first, and `buildWorkspaceBackupJson` refuses export while Sandbox is active.
   - Signing into Firebase automatically sets `setIsDemoSandbox(false)`.
3. **AI Research Assistant Flow**:
   - Components (`AiAdvisor.tsx`, `Chatbot.tsx`) pass deterministic `PersonalFinanceData` summaries into `geminiService.ts` or `/api/gemini`.
   - `server.ts` enforces `store: false`, prepends `baseResearchBoundary` system instruction prohibiting fabricated numbers, invokes `ai.interactions.create({ model: 'gemini-helium', ... })`, and returns `{ text, sources }` extracted from `url_citation` annotations.
4. **KYC & Google Forms Security**:
   - Raw PAN strings are validated and masked client-side (`ABCDE****F`) and stripped again in `lib/firestoreValidation.ts` (`sanitizeKycProfile`) before Firestore writes. Google Workspace OAuth access tokens remain strictly in memory (never written to `localStorage`/`sessionStorage`).


---

## Phase 1 Extension: Dual-Workspace Research Architecture (2026-12-28)
Added `workspaceMode: 'personal' | 'research'` and 8 Research routes (`researchOverview`, `fundUniverse`, `fundDetail`, `researchMandates`, `researchCollections`, `researchDocuments`, `researchDataQuality`, `researchSettings`). Research state lives in `services/researchStorage.ts` (IndexedDB + `localStorage` fallback) and is rendered via modular components under `components/research/`. See `RESEARCH_ARCHITECTURE.md`.


---

## Phase 2.5 Isolation & Resilience Notes
- Three-way research state isolation in `App.tsx`: `publishedShowcaseState` (frozen read-only snapshot), `sandboxResearchState` (ephemeral isolated session), and `localResearchState` (private analyst workspace).
- `WealthTrajectory3D.tsx` wraps full WebGL/Three.js initialization in `try/catch` with hoisted `onContextLost` so environments without WebGL gracefully degrade to the 2D Recharts projection.

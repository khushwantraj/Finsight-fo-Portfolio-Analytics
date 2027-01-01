# FinSight Project Instructions

## 1. Mission & Product Scope
FinSight is a personal wealth intelligence, personal inflation tracking, and portfolio analytics web application tailored for Indian retail investors and analysts. It combines a deterministic financial calculation engine with verified external macro references, manual CSV/TSV dataset imports, owner-scoped Firebase Cloud Firestore persistence, and Gemini qualitative research assistance.

## 2. Core Engineering Mandates
1. **Deterministic Calculation Boundary**:
   - All financial arithmetic (`utils/calculations.ts`: personal inflation, nominal/real CAGR, inflation-adjusted projections, emergency fund targets, verified historical portfolio valuation, FX currency conversion) is computed in TypeScript unit-tested functions.
   - Gemini (`POST /api/gemini` via `services/geminiService.ts`) operates strictly as a qualitative financial research assistant grounded on supplied deterministic metrics and Google Search citations. Gemini must never fabricate NAVs, stock quotes, CAGRs, savings estimates, or unsupported URLs.
2. **Financial Data Integrity & Zero Silent Fallbacks**:
   - Never substitute silent hardcoded values (`83.5` USD/INR FX, interpolated chart curves, simulated returns, or random stock prices) when external data is unavailable.
   - Currency conversion (`USD` display) is allowed only when a verified European Central Bank spot FX rate has been retrieved via `/api/market/fx`.
   - Historical portfolio time-series charts (`calculateVerifiedPortfolioHistory`) render exclusively from observed price records (`finsight_verified_prices`) or explicit Demo Sandbox records—never synthetic linear interpolation.
   - Demonstration data (`data/demoSandbox.ts`) is strictly isolated from real user workspaces (`localStorage` and Cloud Firestore).
3. **Database & Security Rules**:
   - Persistence uses Firebase Authentication + Cloud Firestore (`firebase-applet-config.json`), enforcing `firestore.rules` (default deny, owner-only PII isolation under `/users/{userId}`, verified email checks, immutable timestamps, and strict `affectedKeys().hasOnly(...)` action updates).
   - Cloud SQL is not used (permanently pivoted to Firebase Firestore for this project `elaborate-port-smbw7`).
   - API secrets (`GEMINI_API_KEY`, `ALPHA_VANTAGE_API_KEY`) stay server-side in `server.ts` environment variables and are never embedded in client source files.
4. **Documentation & Verification Discipline**:
   - Inspect current code and root documentation before starting new work.
   - Keep `FEATURE_STATUS.md`, `KNOWN_ISSUES.md`, `CHANGELOG.md`, `DATA_SOURCES.md`, and `TESTING.md` synchronized with actual code state and verified test results.


---

## Phase 1: FinSight Research Workspace (2026-12-28)
FinSight now supports two isolated workspaces (`FinSight Personal` and `FinSight Research`). See `RESEARCH_ARCHITECTURE.md`, `SECURITY_MASTER.md`, `RESEARCH_DATA_QUALITY.md`, `RESEARCH_METHODOLOGY.md`, `IMPORT_TEMPLATES.md`, and `PHASE_1_ACCEPTANCE_CHECKLIST.md`.
- IndexedDB persistence (`finsight_research_db_v1`) with `localStorage` fallback keeps Research data isolated from Personal data and Firestore rules.
- Live zero-key providers: AMFI daily NAV (`GET /api/market/mf/:schemeCode?full=1`, up to 1,500 rows) and ECB Frankfurter FX (`GET /api/market/fx/pair`).
- Zero-fabrication rule: missing expense ratios, ISINs, AUM, benchmarks, and factsheets always display `N/A` (never `0.00%`).

# FinSight

**Investment Research. Portfolio Intelligence. Real Wealth.**

FinSight is a full-stack React + TypeScript + Express web application for tracking personal inflation against Indian consumer benchmarks, analyzing portfolio allocation and inflation-adjusted ("real") returns, running 3D wealth projections, auditing external data provenance, and consulting a grounded Gemini financial research assistant.

---

## Core Capabilities

- **Dashboard (`components/Dashboard.tsx`)**: Net worth summary, personal vs. national inflation rate comparison, asset allocation breakdown, and interactive projection charts with multi-currency (`INR` / ECB-verified `USD`) toggling.
- **Personal Inflation Calculator (`components/PersonalInflationCalculator.tsx`)**: Category-weighted personal inflation rate using user expenses, regional/national benchmarks, World Bank official India CPI (`FP.CPI.TOTL.ZG`), user-imported CSV CPI tables, or transparently labeled static category proxies.
- **Portfolio Analytics (`components/InvestmentPortfolio.tsx`)**: Holdings management across custom categories, deterministic weighted CAGR diagnostics (flagging short holding periods `< 1 year`), optional Alpha Vantage quote refreshes (`/api/market/quote`), and strictly observed time-series valuation (`calculateVerifiedPortfolioHistory`—no synthetic interpolation).
- **Data Quality Centre (`components/DataQualityCentre.tsx`)**: Full provider registry (auth, coverage, frequency, last sync, errors, rate limits, licensing, fallbacks, cost), CSV/TSV importer & template loader for holdings/prices/CPI, verified dataset CSV export, Figure Provenance Inspector, and Isolated Demo Sandbox toggle.
- **AI Financial Research Assistant (`components/AiAdvisor.tsx`, `components/Chatbot.tsx`, `components/VoiceAssistant.tsx`)**: Server-proxied Gemini Interactions API (`gemini-helium`) research assistant with Google Search grounding citations, qualitative budget/portfolio reviews bounded by deterministic metrics, and live WebSocket audio mode.
- **Reality Check, Emergency Fund & 3D Wealth Trajectory (`components/InvestmentRealityCheck.tsx`, `components/EmergencyFundTool.tsx`, `components/WealthTrajectory3D.tsx`)**: Nominal vs. real compounding projection tools and an interactive Three.js 3D trajectory visualization (no silent prefilled mock baselines unless explicitly toggled).
- **Firebase Auth & Cloud Firestore Sync (`lib/firebase.ts`, `services/firestoreService.ts`, `components/AccountPage.tsx`)**: Optional Google Sign-In syncing user profile, expenses, investments, budgets, and categories securely to Cloud Firestore with offline `localStorage` support when signed out.

---

## Local Setup & Commands

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env` / `.env.local` (see `.env.example`):
   ```env
   GEMINI_API_KEY=""
   ALPHA_VANTAGE_API_KEY=""
   PORT="3000"
   ```
3. Run development server (Express + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```
4. Type-check & run tests:
   ```bash
   npm run lint
   npx eslint firestore.rules
   npx --yes tsx --test firestore.rules.test.ts utils/calculations.test.ts utils/csvImport.test.ts
   ```
5. Build & start production bundle:
   ```bash
   npm run build
   npm start
   ```

---

## Root Documentation Index

- `PROJECT_INSTRUCTIONS.md` — Engineering mandates & deterministic/AI boundaries
- `ARCHITECTURE.md` — Frontend, backend Express proxy, Firebase & data-flow architecture
- `FINANCIAL_METHODOLOGY.md` — Exact mathematical formulas & edge-case behavior
- `DATA_SOURCES.md` — Complete audit of all 7 market, macro, AI & storage providers
- `DESIGN_SYSTEM.md` — Visual tokens, typography, CSS/theme system & UI guidelines
- `DATABASE_SCHEMA.md` — Cloud Firestore blueprint, collections, validation & security rules
- `API_DOCUMENTATION.md` — Express server REST endpoints & request/response contracts
- `FEATURE_STATUS.md` — Verified status of every feature (`COMPLETED`, `PARTIALLY COMPLETED`, `REQUIRES CONFIGURATION`, `NOT IMPLEMENTED`)
- `DEVELOPMENT_ROADMAP.md` — Multi-phase roadmap (Phase 1 Foundation & Phase 2+)
- `DEPLOYMENT.md` — Build, server execution, environment config & Firebase rules deploy
- `TESTING.md` — Automated test suites, build verification & live browser audit records
- `KNOWN_ISSUES.md` — Current external dependencies, limitations & tracked gaps
- `CHANGELOG.md` — Chronological record of verified changes

# FinSight Development Roadmap

## Phase 1 — Application Foundation & Financial Data Verification (Completed)
- Single deterministic calculation engine (`utils/calculations.ts`) with exact Fisher real returns, weighted CAGR `< 1y` diagnostics, and FX conversion safety.
- Eliminated hardcoded secrets (`ALPHA_VANTAGE_API_KEY`), silent FX defaults (`83.5`), synthetic price interpolation curves, and hidden 3D mock baselines.
- Verified public macro APIs (`/api/market/fx` via Frankfurter ECB, `/api/market/cpi` via World Bank India CPI) and server-side equity proxy (`/api/market/quote`).
- Data Quality Centre with provider audit telemetry, CSV/TSV validated importer, verified dataset CSV export, Figure Provenance Inspector, and Isolated Demo Sandbox.
- Gemini qualitative research assistant (`ai.interactions.create`, `gemini-helium`, `store: false`, `url_citation` extraction) bounded strictly to supplied deterministic numbers.

---

## Phase 2 — Senior Fintech Design System & Analyst Workflow Upgrade (Completed)
- Implemented the Navy/Slate/Emerald visual design system (`#0B1426` / `#162238` / `#2563EB` / `#059669`) with explicit Light & Dark tokens (removing CSS `invert(1)`).
- Added collapsible desktop sidebar, breadcrumb navigation, global `Ctrl+K` / `Cmd+K` Command Palette (`utils/analyst.ts`, `CommandPalette.tsx`), tabular numerals, customizable Watchlists (`WatchlistView.tsx`), expandable fullscreen chart modal (`ChartModal.tsx`), dynamic date range filters, portfolio table column customizer, CSV export, and contextual methodology tooltips (`MethodologyTooltip.tsx`).
- Embedded explicit 3-Question Analyst Briefings (*What happened? Why does it matter? What should the analyst investigate next?*) inside `Dashboard.tsx`.

---

## Phase 3 — Live Indian Mutual Fund NAVs, KYC Onboarding & Google Forms Sync (Completed)
- Integrated zero-key live Indian Mutual Fund search & daily NAV series (`GET /api/market/mf/search` & `GET /api/market/mf/:schemeCode` via `https://api.mfapi.in`) in `server.ts`, `marketDataService.ts`, `InvestmentForm.tsx`, `WatchlistView.tsx`, and `App.tsx`, feeding Provider #8 in `DataQualityCentre.tsx`.
- Built 4-step KYC Onboarding & Google Forms integration (`components/KycOnboarding.tsx`, `services/googleFormsService.ts`) with local PAN format validation + masking (`ABCDE****F`), deterministic suitability scoring, in-memory OAuth2 access tokens, and explicit confirmation modal before creating/updating Google Forms.
- Expanded `firebase-blueprint.json`, `firestore.rules`, `lib/firestoreValidation.ts`, and `services/firestoreService.ts` to persist `watchlists`, `verifiedPrices`, `importedInflation`, and masked `kycProfile` records per owner, deployed to project `elaborate-port-smbw7`.

---

## Phase 4 — Risk Analytics, Macro History Charts, Calculators & Audit Logs (Completed)
- Added live zero-key macro trend APIs (`GET /api/market/cpi/history` via World Bank Open Data 15Y India CPI and `GET /api/market/fx/history?range=1Y|3Y|5Y` via Frankfurter ECB USD/INR with annualized INR drift).
- Built decoupled pure analytics engine (`utils/portfolioAnalytics.ts` + 11 unit tests in `utils/portfolioAnalytics.test.ts`): HHI concentration scoring, single-holding overweight warnings, KYC-aligned Actual vs. Target rebalancing plan, inflation-adjusted SIP goal planner, post-tax Fisher real return calculator, and Demo-Sandbox-excluding JSON workspace backup.
- Upgraded `InvestmentPortfolio.tsx` (Risk Profile tab), `EmergencyFundTool.tsx`, `PersonalInflationCalculator.tsx` (CPI history chart + fullscreen modal), `InvestmentRealityCheck.tsx` (USD/INR trend chart), and `DataQualityCentre.tsx` (live `GET /api/audit-logs` viewer + JSON Backup export).

---

## Phase 5 — Live Regional CPI & External Audit Sinks (Future Backlog)
- Connect a live monthly Indian retail inflation API (MoSPI CPI-Urban / Truflation programmatic endpoint when licensed) to replace the static 19-category proxy estimates in `services/truflationService.ts`.
- Optional Google Sheets Service Account append sink for `/api/sheets/log` audit telemetry and clean removal of legacy root `.js` patch scripts.


---

## Phase 1 Research Status & Phase 2+ Roadmap (2026-12-28)
- **Phase 1 (Complete — Foundation)**: Dual-workspace shell, 3-level Security Master, live AMFI/ECB proxies, zero-fabrication Fund Universe, Fund Detail, Investment Mandates, Collections & Snapshots, Documents, Research Data Quality, 12-template XLSX/CSV Import Engine, isolated Public Case Study Demo.
- **Phase 2+ (Planned — Not Yet Built)**: Formal quantitative Fund Screener, Side-by-Side Fund Comparison, Risk-Adjusted Metrics (Sharpe/Sortino/Max Drawdown/Alpha), Due Diligence Workflow, Scoring Matrix, Investment Committee Pack, Decision Journal, and authenticated Firestore cloud sync for Research records.

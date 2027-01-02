# FinSight Financial Data Sources Audit

All financial, macroeconomic, AI, and persistence providers tracked in `services/dataQualityService.ts` and exposed in the **Data Quality Centre** (`components/DataQualityCentre.tsx`).

| # | Provider | Endpoint / File Source | Auth Requirements | Data Coverage | Frequency | Licensing & Quality Limitations | Fallback Mechanism | Cost Tier |
|---|---|---|---|---|---|---|---|---|
| 1 | **European Central Bank (Frankfurter API)** | `GET /api/market/fx` -> `https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR` | None (Public Open Data) | Spot USD/INR reference FX rate | Daily (~16:00 CET TARGET business days) | Analytical reference rates only; prior business day rate on weekends/holidays | Refuses silent hardcoded FX; keeps display in `INR` until synced | Free (Public Open API) |
| 2 | **World Bank Open Data (Official India CPI)** | `GET /api/market/cpi` -> `https://api.worldbank.org/v2/country/IND/indicator/FP.CPI.TOTL.ZG?format=json&mrv=5` | None (Public Open Data) | Official India annual CPI % (`FP.CPI.TOTL.ZG`) | Annual | World Bank CC BY-4.0; annual reporting lag compared to monthly MoSPI releases | Falls back to labeled Static Reference Proxy (`5.1%`) only when unsynced | Free (Public Open API) |
| 3 | **Alpha Vantage Equity Quotes** | `GET /api/market/quote?symbol=...` -> `https://www.alphavantage.co/query?function=GLOBAL_QUOTE` | Server env `ALPHA_VANTAGE_API_KEY` | BSE/NSE & global equity/ETF latest quote | End-of-day / 15-min delayed | Non-commercial personal research; does not supply Indian mutual fund NAV series | Preserves last verified price, surfaces explicit `503`/`429`/error notice; never substitutes fake quotes | Free tier (25 req/day, 5 req/min) / Paid tiers |
| 4 | **Manual CSV / Excel-Compatible Import** | Client-side parser (`utils/csvImport.ts`) | None (local / owner cloud) | Holdings, historical close/NAV observations, category CPI overrides | User-triggered upload/paste | Validates required headers, ISO dates, currency match (`INR`/`USD`), duplicate skip, and `>3σ` outlier checks; user responsible for source license | Unverified charts omit missing historical series cleanly with CTA to Data Quality Centre | Free (Built-in) |
| 5 | **Static Reference Inflation Proxy** | `services/truflationService.ts` | None | 19 expenditure categories + 4 Indian city estimates (`2026-04-01` snapshot) | Static snapshot | **Not** a live Truflation or MoSPI feed; stale reference estimates | Explicitly labeled `'Static Proxy (Unverified)'` unless overridden via CSV Import | Free (Built-in reference) |
| 6 | **Gemini Financial Research Assistant** | `POST /api/gemini` (`server.ts`, `@google/genai` `gemini-helium`) | Server env `GEMINI_API_KEY` | Qualitative commentary & Google Search grounding citations (`url_citation`) | On-demand | Educational guidance only; forbidden from computing or inventing financial figures | Returns explicit status notice; deterministic math engine unaffected | Free / Pay-as-you-go Google AI Studio |
| 7 | **Firebase Auth & Cloud Firestore** | `lib/firebase.ts`, `services/firestoreService.ts` | Google Sign-In OAuth (`elaborate-port-smbw7`, DB `ai-studio-remixfinsightyou-508c92bf-6700-4d2f-b3de-225b8c024ff3`) | Owner-scoped profile (incl. masked KYC), expenses, holdings, budgets, categories, watchlists, verified prices & CPI overrides | Real-time write-through when signed in | Requires verified Google email (`email_verified == true`); Demo Sandbox writes blocked | Local `localStorage` persistence when signed out | Firebase Spark / Blaze |
| 8 | **AMFI India Mutual Fund NAV API (api.mfapi.in)** | `GET /api/market/mf/search` & `GET /api/market/mf/:schemeCode` -> `https://api.mfapi.in/mf/` | None (Public AMFI NAV Open Feed) | Indian Mutual Fund scheme search & daily historical NAV series (`AMFI:<code>`) | Daily AMFI end-of-day NAV updates | Public open wrapper over AMFI India NAVAll feed; non-trading days inherit prior NAV; response history capped to latest 400 observations per sync | Preserves last synced NAV or allows CSV historical NAV import; never fabricates NAVs | Free (Public Open API) |

---

## Audit Verification Summary (Eliminated Hardcoded / Synthetic Data)
- **Removed** hardcoded `ALPHA_VANTAGE_API_KEY` client constant (`constants.ts`); moved lookup server-side to `/api/market/quote`.
- **Removed** hardcoded `83.5` USD/INR fallback (`utils/calculations.ts`); currency switcher now requires verified ECB rate.
- **Removed** synthetic linear portfolio history interpolation (`components/InvestmentPortfolio.tsx`); replaced with strictly observed `calculateVerifiedPortfolioHistory` fed by AMFI NAVs, CSV closes, or Demo Sandbox.
- **Removed** silent prefilled mock baselines (`250000`, `100000`, `85000`, `30000`, `6.2`) in `components/WealthTrajectory3D.tsx`; now reflects real `PersonalFinanceData` (`0` when empty) unless user enables an explicit `"Preview with hypothetical baseline"` checkbox.
- **Removed** fabricated `MOCK_USER` identity (`constants.ts`); replaced with empty `GUEST_DEFAULT_USER` and isolated sample portfolio in `data/demoSandbox.ts`.
- **Enforced KYC Privacy**: `components/KycOnboarding.tsx` and `lib/firestoreValidation.ts` validate PAN strings locally and store only masked PANs (`ABCDE****F`). Google Forms OAuth access tokens remain strictly in memory (`lib/firebase.ts`).


---

## Phase 1 Research Data Sources (2026-12-28)
- **AMFI Mutual Fund API (`api.mfapi.in`)** via `GET /api/market/mf/:schemeCode?full=1`: live scheme name, AMC, category, latest NAV, and up to 1,500 daily price-only NAV rows. Does not supply ISIN, OCF/TER, AUM, benchmark, manager name, or factsheets (left explicitly as `N/A`).
- **ECB Frankfurter API (`api.frankfurter.dev`)** via `GET /api/market/fx/pair?base=&quote=&range=1Y|3Y|5Y`: historical daily FX rates across all 10 Research currencies (`GBP`, `INR`, `USD`, `EUR`, `JPY`, `CHF`, `CAD`, `AUD`, `SGD`, `HKD`). Verified live: `INR → GBP` `1Y` returned 256 observations through `2026-12-24` (`0.0084266`).
- **User-Imported Official Disclosures**: 12 native `.xlsx` / `.csv` / `.tsv` / `.json` / Paste templates via `ResearchImportModal`.


---

## Phase 2.5 Live Provider Verification (`2027-01-01`)
- **AMFI Mutual Fund API** (`/api/market/mf/120716?full=1`): HTTP `200`, `1,500` daily INR NAV observations (`2020-11-23` to `2026-12-24`) for *UTI Nifty 50 Index Fund - Direct Plan - Growth*. Note: price-only NAV; ISIN, OCF/TER, AUM, benchmark, manager, and factsheets still require official disclosures.
- **ECB Frankfurter FX Proxy**:
  - `GBP/INR 1Y`: HTTP `200`, `256` observations (`2026-01-02` to `2026-12-31`).
  - `GBP/INR 5Y`: HTTP `200`, `1,280` observations (`2021-12-31` to `2026-12-31`).
  - `INR/GBP 5Y`: HTTP `200`, `1,280` observations (`2021-12-31` to `2026-12-31`).

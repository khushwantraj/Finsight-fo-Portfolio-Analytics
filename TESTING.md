# FinSight Testing & Verification Log

This file records verified automated tests, static checks, build checks, and live browser verification results executed after the final code changes.

---

## 1. Automated Test Suites
Command executed:
```bash
npx --yes tsx --test firestore.rules.test.ts utils/analyst.test.ts utils/calculations.test.ts utils/csvImport.test.ts services/googleFormsService.test.ts utils/portfolioAnalytics.test.ts
```

| Suite | File | Scope | Result |
|---|---|---|---|
| Firestore Security & Validation | `firestore.rules.test.ts` | Zero-trust rules structure (including `watchlists`, `verifiedPrices`, `importedInflation`), Dirty Dozen path/payload checks, `sanitizeKycProfile` raw PAN stripping, category/budget sanitization (7 subtests). | PASS (7/7) |
| Google Forms Suitability Mapper | `services/googleFormsService.test.ts` | Deterministic mapping of Google Form API responses (`answers`) into FinSight suitability fields (1 subtest). | PASS (1/1) |
| Analyst Utilities & KYC Helpers | `utils/analyst.test.ts` | Date range filtering (`1M`..`All`/`Custom`), watchlist entry alert evaluation, PAN validation/masking, risk tier scoring, 3-question briefing, command palette search (5 subtests). | PASS (5/5) |
| Deterministic Financial Engine | `utils/calculations.test.ts` | Weighted CAGR edge cases & `<1y` flag, Fisher real return, emergency targets, reality check projection, zero-interpolation `calculateVerifiedPortfolioHistory`, strict ECB FX currency formatting (6 subtests). | PASS (6/6) |
| CSV/TSV Importer & Outlier Detection | `utils/csvImport.test.ts` | Template schema parsing, holdings validation & duplicate skip, historical price validation, currency filter, `>3σ` outlier detection, category inflation parsing, `escapeCsvCell` formula-injection neutralization (5 subtests). | PASS (5/5) |
| Portfolio Analytics, Calculators, Backup & Benchmark | `utils/portfolioAnalytics.test.ts` | Empty/single/multi-holding HHI concentration, overweight warnings, zero-sum KYC rebalancing deltas, SIP goal planner (normal, 0%-return, already funded), post-tax Fisher real return, Demo-Sandbox backup exclusion, Zod-validated backup restore roundtrip & PAN/demo stripping, Base-100 benchmark alpha & non-overlap guard (15 subtests). | PASS (15/15) |
| **Total** | — | — | **39 / 39 Passing (0 failures)** |

---

## 2. Static & Build Verification
| Check | Command / Tool | Result |
|---|---|---|
| Firestore Rules Lint | `npx eslint firestore.rules` | PASS (exit code 0) |
| Firestore Rules Deployment | `deploy_firebase` (`elaborate-port-smbw7`) | PASS |
| TypeScript Type Check | `npm run lint` (`tsc --noEmit`) | PASS (exit code 0) |
| Production Client & Server Compile | `compile_applet` (`vite build` + `esbuild server.ts`) | PASS |

---

## 3. Live Headless Browser Verification (`playwright-cli` / Chromium)
Verified against live Express + Vite dev server at `http://localhost:3000/?autostart=1` with **0 console errors** and **0 Firestore warnings** after targeting Enterprise DB ID `ai-studio-remixfinsightyou-508c92bf-6700-4d2f-b3de-225b8c024ff3`:

1. **Executive Dashboard — Dark & Light Mode (`1440x900`)**:
   - Verified collapsible sidebar, breadcrumbs, `Ctrl+K` Command Palette trigger, Light/Dark switcher, `INR/USD` currency toggle, 3-question Analyst Briefing, KPI Methodology tooltips, `Print / PDF` button, Demo Sandbox `savingsGoals` isolation (`Real Goal` hidden in sandbox & preserved in `localStorage`), and 3D Wealth Trajectory Terrain render crisply in both Dark and Light themes.
2. **Customizable Watchlists & Live AMFI Lookup (`1440x900`)**:
   - Searched `"Parag Parikh"` via `GET /api/market/mf/search` (`https://api.mfapi.in`) and verified 15 live Indian AMFI Mutual Fund schemes returned and rendered cleanly.
3. **KYC Onboarding & Google Forms Sync (`1440x900`)**:
   - Verified 4-step KYC stepper, local PAN input validation, and official `.gsi-material-button` (`Sign in with Google`) in Step 4.
4. **Data Quality Centre, Backup Restore, Audit Log Filter/Export (`1440x900`)**:
   - Verified all 8 providers render live, `Export JSON Backup` & `Restore JSON Backup` controls behave cleanly with Demo Sandbox disabled state, Figure Provenance Inspector traces every figure, and `Audit Activity Log` renders filter input, `Export Audit CSV`, and live session events.
5. **Portfolio Overview, NIFTY 50 Benchmark Overlay & Risk Profile (`1440x900`, Demo Sandbox)**:
   - Verified crisp `CogIcon` gear icon and inline `(i)` tooltip alignment, live zero-key `AMFI:120716` (`UTI Nifty 50 Index Fund - Direct Plan - Growth`, latest observed NAV `2026-12-24`) Base-100 overlay (`Portfolio: +10.34%`, `NIFTY 50: +4.06%`, `Alpha: +6.28%`), Risk Score (`5.0 / 10`), HHI (`4,321`, `Concentrated`), overweight warning, Actual vs. Target bar chart, and zero-sum Buy/Trim deltas.
6. **Live Macro Charts (`1440x900`)**:
   - Verified World Bank 15Y India CPI bar chart (`2011`–`2025`, latest `2.4%`) vs. personal inflation line on `PersonalInflationCalculator`.
   - Verified ECB Frankfurter 3Y USD/INR area chart (`₹83.32` → `₹92.89`, `+11.49%`, `+3.70%/yr` drift) with `1Y`/`3Y`/`5Y` toggle on `InvestmentRealityCheck`.
7. **Financial Tools (`1440x900`)**:
   - Verified Inflation-Adjusted SIP Goal Planner (`₹24,549/mo` for ₹50L today over 15Y at 11% return / 5.5% inflation) and Post-Tax Real Return Calculator (`+0.47%` real on 7.5% nominal / 20% tax / 5.5% inflation).
8. **Responsive Mobile Check (`390x844`)**:
   - Confirmed clean mobile drawer and zero horizontal overflow (`scrollWidth <= innerWidth + 2`).


---

## Phase 1 Verification Summary (2026-12-28)
- **Unit tests**: `npx --yes tsx --test utils/*.test.ts services/*.test.ts` — **47 / 47 passed (0 failed)**, including new `utils/researchEngine.test.ts` (12 tests covering Security Master separation, missing-vs-failed filtering, `N/A` fee formatting, `GBX`/`GBP`, all 12 native XLSX templates, formula-safe CSV, validation + gap detection, immutable snapshots, import rollback, DQ warnings, and Case Study search isolation).
- **Build & Type Check**: `compile_applet` succeeded; `lint_applet` (`tsc --noEmit`) passed with 0 errors.
- **Headless Chromium Verification (`playwright-cli`)**: Verified Homepage, Research Overview (Light & Dark), Fund Universe, live AMFI add (`122639`, 1,500 daily NAVs), Fund Detail chart, Flagship Mandate (`GBP`), Public Case Study isolation, Research Settings (10 currencies), Command Palette (`Fund Universe`), Personal `INR` preservation, 3D Wealth Terrain (no WebGL crash), and responsive viewports (`1440x900`, `768x1024`, `390x844`, `360x800`) with **0 console errors, 0 warnings**.
- **API Probe**: `/api/market/mf/122639?full=1` (1,500 rows, latest `₹95.6431` on `2026-12-24`); `/api/market/fx/pair?base=INR&quote=GBP&range=1Y` (256 rows, latest `0.0084266` on `2026-12-24`).


---

## Phase 2.5 Testing & Verification Log
- **Unit & Regression Test Suite**: `npx --yes tsx --test utils/*.test.ts utils/research/*.test.ts services/*.test.ts` — **88 / 88 passed, 0 failed, 8 suites** (`2.1s`).
  - Covers exact Phase 2.5 FX offset/appreciation/depreciation (`+11.111111%` / `-9.090909%`), missing/future/stale FX, PIT `asOfDate` cutoff, future factsheet exclusion, 60 vs 61 monthly observations, drawdown recovery cutoff, future inception exclusion, UK accessibility enforcement, empty-set Jaccard `null`, exact sample volatility (`-10%, 0%, +10%` => `34.641016%` ann.), misaligned benchmark dates, zero benchmark variance, DQ severity invariant, showcase immutability, run comparison diff flags, share-class deduplication, 17-sheet XLSX reconciliation & numeric percentage cells (`0.015` with `0.00%`), snapshot immutability, methodology version increment, disabled-template preservation, and publication privacy scan.
- **Live Provider API Probes (`http://localhost:3000`)**:
  - `AMFI 120716` (`UTI Nifty 50 Index Fund - Direct Plan - Growth`): HTTP `200`, `1,500` daily observations (`2020-11-23` to `2026-12-24`).
  - `FX GBP/INR 1Y`: HTTP `200`, `256` observations (`2026-01-02` to `2026-12-31`).
  - `FX GBP/INR 5Y`: HTTP `200`, `1,280` observations (`2021-12-31` to `2026-12-31`).
  - `FX INR/GBP 5Y`: HTTP `200`, `1,280` observations (`2021-12-31` to `2026-12-31`).
- **Live Chromium Verification (`playwright-cli`)**:
  - Verified Showcase (`0` strategies, `Research in Preparation`, analyst-controlled status note) → Start Research Sandbox (isolated banner) → Disable mandatory UK accessibility rule (warning banner + justification input) → Execute Run (`4 Active Rules`) → Screening Results (`Modified From Default Template`, `Warning: Mandatory UK Accessibility Rule Bypassed`, zero-entering funnel `N/A`) → Sensitivity Analysis (`Empty-Set Stability Notice (N/A)`, `Universe: 0 (N/A retention)`) → Return to Published Research + Reload (`0` strategies, `Research in Preparation`, zero contamination).
  - **Responsive Overflow Check (8 Viewports)**: `1920×1080`, `1440×900`, `1366×768`, `1280×551`, `1024×768`, `768×1024`, `390×844`, `360×800` — **8 / 8 passed (`scrollWidth === innerWidth`)**.
  - **Console Errors / Warnings**: `0 errors, 0 warnings`.

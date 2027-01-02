# Phase 2.5 Status — Research Integrity & Quantitative Accuracy

**Engine Version:** `2.5.0`
**Flagship Study:** India Equity Fund Selection for UK Investors (`GBP` reporting currency)
**Verification Status:** 88/88 unit & regression tests passing (8 suites), `vite build` clean, `tsc --noEmit` 0 errors, headless Chromium verified across Workflow A/D/E & 8 responsive viewports (`1920×1080` down to `360×800`, 0 horizontal overflow, 0 console errors), live AMFI & ECB FX endpoints verified HTTP 200.

## Verified Defect Resolutions (7/7)
1. **Defect 1 — Identical GBP & INR Results:** Fixed in `utils/research/financialMetrics.ts`. When `fxStatus` is `unavailable_missing_fx` or `unavailable_stale_fx`, all reporting-currency metrics return `null` (`N/A`), while native domestic reference metrics are preserved separately (`nativeCumulativeReturnPct`, `nativeReturn1Y`, etc.).
2. **Defect 2 — Historical Look-Ahead Bias:** Fixed in `utils/research/screeningEngine.ts` and `financialMetrics.ts`. Point-in-time `asOfDate` filters NAV observations, FX observations, factsheet `publicationDate`, fund age (`computeFundAgeYears(inception, asOfDate)`), and future-inception strategies. Default 5Y template rule changed from `navObservationCount >= 1200` to `elapsedHistoryYears >= 5`.
3. **Defect 3 — UK Accessibility Disabled:** Fixed in `utils/research/screeningEngine.ts`. `tpl_uk_india_equity` enables mandatory `c_uk_access` (`verified_accessible`) by default. Disabling any mandatory accessibility rule flags `accessibilityBypassed` and `modifiedFromTemplate` with optional analyst justification while preserving the original template.
4. **Defect 4 — Public Showcase Contamination:** Fixed in `App.tsx` and `components/research/ResearchShowcaseView.tsx`. `publishedShowcaseState` is frozen (`Object.freeze`) and strictly isolated from mutable `sandboxResearchState` and private `localResearchState`. Showcase status is analyst-controlled (`Research in Preparation`).
5. **Defect 5 — Data Quality Count Ambiguity:** Fixed in `utils/research/researchQuality.ts`, `ResearchDataQualityView.tsx`, and `ResearchOverview.tsx`. Mutually exclusive primary severity totals strictly satisfy `totalFindings === criticalErrors + warnings + informationalNotices`; overlapping secondary tags are displayed separately with `overlappingNote`.
6. **Defect 6 — Empty Shortlist Stability:** Fixed in `utils/research/screeningEngine.ts`, `SensitivityAnalysisView.tsx`, and `researchExports.ts`. `computeJaccardSimilarity([], [])` returns `null` (`N/A`), never `100%`. Non-binding sweeps are flagged explicitly.
7. **Defect 7 — Screening Version Ambiguity:** Fixed in `utils/research/screeningEngine.ts` and `ScreeningResultsView.tsx`. Every snapshot records `engineVersion: '2.5.0'`, `displayTitle`, `calculationContext`, `isLegacyPreV25`, disabled-rule visibility, zero-entering funnel `N/A`, legacy re-run link, and comparison attribution flags (`currencyChanged`, `asOfDateChanged`, `benchmarkChanged`, `engineChanged`).

## Additional Phase 2.5 Hardening Verified
- **17-Sheet XLSX Export (`utils/research/researchExports.ts`)**: Percentages exported as native numeric decimal cells (`1.50%` => `0.015` with `0.00%` format), frozen header views (`ySplit: 1`), and complete `01_Read_Me` metadata (`Execution Date`, `Methodology Version`, `Benchmark`, `Workbook Value Mode`).
- **WebGL Fallback (`components/WealthTrajectory3D.tsx`)**: Full Three.js initialization guarded by `try/catch` with hoisted `onContextLost` falling back smoothly to 2D Recharts.

# FinSight Research Data Quality & Freshness Policy

## Single Reconciled Audit Service
Both `ResearchOverview`, `ResearchDataQualityView`, `ResearchShowcaseView`, and `App.tsx` consume **one centralised audit engine**: `computeResearchAudit(state)` in `utils/research/researchQuality.ts`. This guarantees identical finding counts across every screen.

## Separated Finding Dimensions
The Data Quality Centre reports 8 non-overlapping dimensions:
- `totalFindings` (sum of all structured findings)
- `criticalErrors` / `warnings` / `informational` (severity breakdown)
- `missingInformation` / `staleData` / `unverifiedStyle` / `conflicts` / `methodLimitations` (category counts)

## 9 Separated Dates (No System-Clock Substitution)
`computeResearchDateSummary(state)` strictly separates:
1. Research As-Of Date
2. Latest NAV Date
3. Latest Benchmark Date
4. Latest FX Date
5. Last Successful Sync Timestamp
6. Document Publication Date
7. Document Reporting Period
8. Last Analyst Verification Date
9. Data Retrieval Timestamp

When no market observation exists, market date fields strictly display **`N/A`** — never the browser's current system clock.

## NAV Freshness Thresholds (`DEFAULT_FRESHNESS_POLICY`)
Business-day freshness classification (`countBusinessDaysBetween` / `classifyFreshness`):
- **Current**: `≤ 3` business days
- **Delayed**: `4–7` business days
- **Stale**: `8–20` business days
- **Severely Stale**: `> 20` business days
- **Unknown**: no observation date

## Classification Integrity
- AMFI scheme name inference (`inferAmfiSchemeMetadata`) never assumes `Active`; non-passive schemes are labelled `Unknown` until verified via factsheet/KID evidence.
- Hedging status defaults to `Unknown` rather than assuming `Unhedged`.
- UK investor accessibility is never automatically promoted to `documented_accessible` from UCITS label, domicile, or GBP share class currency alone.


---

## Phase 2.5 Data Quality Reconciliation Invariant
- `summary.totalFindings === summary.criticalErrors + summary.warnings + summary.informationalNotices` strictly holds across engine, UI, and XLSX Sheet `15_Data_Quality`.
- Overlapping secondary classifications (e.g., methodological limitations) are displayed separately with an explicit `overlappingNote` so they are never double-counted into primary severity totals.

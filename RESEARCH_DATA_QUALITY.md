# FinSight Research Data Quality & Evidence Framework (Phase 1)

## 8 Evidence Classifications
Every record and field-level evidence entry carries an explicit text + colour classification (never colour alone):
1. `verified_official_disclosure` — Verified directly from an official AMC factsheet, prospectus, or KID/KIID.
2. `verified_provider_data` — Retrieved live from a public provider proxy (e.g., AMFI via `api.mfapi.in` or ECB Frankfurter FX).
3. `user_entered_reviewed` — Manually entered or imported and reviewed by the analyst with supporting URL/citation.
4. `user_entered_unverified` — Manually entered or imported without external verification.
5. `calculated` — Derived deterministically from underlying fields (e.g., fund age, completeness %).
6. `estimated` — Proxy or estimated value (explicitly labelled; never disguised as verified).
7. `synthetic_demonstration` — Educational demonstration placeholder (never mixed with real research records).
8. `missing` — Unavailable from the current source (`N/A` in UI; never defaulted to `0` or `0.00%`).

## Completeness vs Financial Quality
`computeStrategyCompleteness()` measures required-field coverage across 12 fields (Name, AMC, Manager, Benchmark, Inception, Domicile, AUM, ISIN, Ongoing Charges, Verified Historical NAV, Currency Hedging Status, Factsheet Linked). Completeness percentage reflects **data availability only** — never investment quality or recommendation score.

## Actionable Warnings (`computeResearchDataQualityWarnings`)
Every warning includes **What**, **Why**, **Affected Analysis**, and **How to Resolve**, and links directly to the affected fund where applicable:
- `SURVIVORSHIP_BIAS` (info) — Universe lacks closed/merged strategies.
- `HISTORICAL_FX_MISSING` (warning) — Non-INR reporting currency set without loaded historical FX series.
- `DUPLICATE_STRATEGY` / `DUPLICATE_SHARE_CLASS_ISIN` (error) — Duplicate names or ISINs distorting peer counts.
- `MISSING_BENCHMARK`, `MISSING_MANAGER`, `MISSING_FACTSHEET` (warning).
- `MISSING_ISIN`, `MISSING_OCF`, `MISSING_HEDGING`, `MISSING_NAV` (warning/info).
- `STALE_NAV` / `NAV_GAP` — Gaps exceeding 10 calendar days (`detectNavObservationGaps()`).

## Missing-Data vs Failed-Criteria Filtering
`applyUniverseFilters()` never substitutes `null` or `undefined` numeric values (AUM, age, ongoing charges, NAV count) with `0`. Strategies lacking the filtered metric are excluded and reported separately under `insufficientDataCount`.

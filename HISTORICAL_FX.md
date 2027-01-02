# Historical FX Conversion Specification

## Core Integrity Rules
- **No silent native substitution:** If `reportingCurrency !== sourceCurrency` and historical FX rates are missing (`unavailable_missing_fx`) or older than `maxFxAgeDays` (`unavailable_stale_fx`), all reporting-currency metrics (returns, CAGR, volatility, drawdown, ratios) return `null` (`N/A`). Native-currency summary figures are preserved in separate `native*` fields and never mixed into reporting-currency cells.
- **Point-in-time filtering:** When `asOfDate` is supplied, FX observations with `date > asOfDate` are strictly ignored (no future look-ahead bias).
- **Reciprocal pairs supported:** Supports both direct (`GBP/INR`) and inverted (`INR/GBP`) pairs cleanly without double conversion. Native currency matches (`GBP` -> `GBP`) bypass FX multiplication (`fxStatus: 'native'`).
- **Diagnostics & Decomposition:** `FxConversionDiagnostics` exposes `pairLabel`, `requiredDatesCount`, `convertedDatesCount`, `missingDatesCount`, `carriedForwardCount`, `oldestCarriedForwardAgeDays`, `coveragePct`, and exact return decomposition (`domesticTotalReturnPct`, `fxTotalReturnPct`, `interactionReturnPct`, `reportingTotalReturnPct`).

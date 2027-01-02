# Point-in-Time Research Specification

## Enforced Controls
1. **NAV & FX Cutoffs:** Observations strictly after `asOfDate` are excluded before calculating returns, volatility, drawdown, recovery dates, and observation counts.
2. **Metadata Override Prevention:** `navObservationCount` screening rules read strictly from `metrics.observationCount` (PIT-filtered), never from unfiltered share-class metadata.
3. **Elapsed History vs Observation Count:** The default UK–India template requires `elapsedHistoryYears >= 5` instead of raw observation counts so daily series spanning fewer than 5 calendar years cannot falsely pass a 5Y rule.
4. **Trailing Window Anchor Integrity:** Monthly trailing returns require `monthsBack + 1` anchors (e.g., 61 monthly points spanning 60 intervals for 5Y CAGR; 60 points spanning 59 intervals returns `null`).
5. **Document & Fund Inception Cutoffs:** Factsheets with `publicationDate > asOfDate` are excluded from `hasFactsheet`. Strategies with `inceptionDate > asOfDate` are excluded from historical screening universes.
6. **Date-Anchored Fund Age:** `computeFundAgeYears(inceptionDate, asOfDate)` evaluates age relative to `asOfDate`, never the system clock during historical screens.

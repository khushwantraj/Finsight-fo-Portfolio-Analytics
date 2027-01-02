# FinSight Research Methodology (Phase 1)

## Scope of Phase 1
Phase 1 establishes the **Investment Research Foundation**: Security Master, zero-fabrication fund discovery, mandate definition, collections with immutable snapshots, document/evidence registry, native XLSX/CSV/TSV/JSON import & export, live AMFI daily NAV retrieval, live ECB FX retrieval, and Research Data Quality governance.

Out of scope for Phase 1 (deferred to Phase 2+): formal quantitative scoring, peer ranking, correlation matrices, risk-adjusted ratios (Sharpe/Sortino/max drawdown), formal Fund Screener/Comparison modules, Due Diligence workflow, and Investment Committee decision journal.

## Zero-Fabrication Policy
- FinSight Research starts with **0 strategies** and **0 share classes** rather than pre-populated fake fund data.
- `api.mfapi.in` supplies live scheme name, AMC name, scheme category, latest NAV, and up to 1,500 daily price-only NAV observations. It does **not** supply ISIN, OCF/TER, AUM, benchmark, manager name, or official factsheets — those fields remain explicitly `N/A` until imported or extracted from official disclosures.
- Historical NAV charts are strictly labelled **price-only NAV** (distributions excluded — NOT labelled total return).

## Currency & Quote-Unit Discipline
- Research reporting currency supports 10 currencies (`GBP`, `INR`, `USD`, `EUR`, `JPY`, `CHF`, `CAD`, `AUD`, `SGD`, `HKD`) independently from FinSight Personal (`INR`/`USD`).
- Exchange listings explicitly separate **`GBX` (pence)** from **`GBP` (pounds)** via `formatQuoteValue()`.
- Historical currency conversion is never performed with today's spot rate; unverified FX leaves native currency values displayed with a data-quality warning.

## Flagship Research Mandate
Pre-seeded educational mandate: **`India Equity Fund Selection for UK Investors`**
- Reporting currency: `GBP` (separate from Personal `INR`).
- Horizon: 5 years or longer.
- Accessibility rule: UK investor accessibility is never assumed from domicile, UCITS status, or GBP denomination — every accessibility tag requires dated supporting evidence.
- Disclaimer: Independent educational research project (**Research in Progress**). No sponsorship, partnership, endorsement, or employment by TAM Asset Management is implied.


---

## Phase 2.5 Research Governance Updates
- **Public Showcase Isolation**: `publishedShowcaseState` is frozen (`Object.freeze`) and strictly separated from `sandboxResearchState` and private analyst research state.
- **Analyst-Controlled Publication Status**: `ResearchShowcaseView` displays explicit analyst-controlled mandate status (default `Research in Preparation`) and never auto-promotes status from visitor sandbox runs or strategy counts.
- **UK Investor Eligibility Enforcement**: `tpl_uk_india_equity` enables mandatory `c_uk_access` (`verified_accessible`) by default. Disabling any mandatory `accessibilityStatus` rule triggers a prominent warning, analyst justification input, and `accessibilityBypassed: true` snapshot badge while keeping the original template unmodified.
- **Point-in-Time Document & Strategy Filtering**: Factsheets with `publicationDate > asOfDate` and strategies with `inceptionDate > asOfDate` are excluded during historical evaluations.

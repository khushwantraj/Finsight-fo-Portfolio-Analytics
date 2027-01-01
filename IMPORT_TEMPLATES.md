# FinSight Research Import Templates (Phase 1)

All 12 templates are available inside the **11-Step Research Data Import Wizard** (`components/research/ResearchImportModal.tsx`) as genuine native Excel (`.xlsx` via SheetJS) and formula-injection-safe `.csv` downloads.

Accepted input formats: `.xlsx`, `.xls`, `.csv`, `.tsv`, `.json`, and direct clipboard spreadsheet paste.

| # | Dataset Key | Label | Purpose |
|---|---|---|---|
| 1 | `strategy_master` | Fund Strategy Master | Level 1 underlying strategy records |
| 2 | `share_class_master` | Share Class Master | Level 2 investible share classes / Indian mutual fund plans |
| 3 | `exchange_listings` | Exchange Listings | Level 3 exchange ticker, currency, and `GBX`/`GBP` quote unit |
| 4 | `historical_nav` | Historical NAV Series | Daily/periodic price-only NAV observations |
| 5 | `fund_expenses` | Fund Expenses & Fees | OCF, TER, management, transaction, performance, and exit fees |
| 6 | `fund_aum` | Fund Size (AUM) | Dated total AUM with explicit currency |
| 7 | `benchmark_info` | Benchmark Information | Official benchmark name and rationale |
| 8 | `fund_manager_info` | Fund Manager Information | Manager name, team, and tenure |
| 9 | `document_registry` | Document Registry | Official factsheets, KID/KIID, prospectus URLs & dates |
| 10 | `historical_fx` | Historical FX Rates | Dated FX pairs for cross-currency evaluation |
| 11 | `fund_holdings` | Fund Holdings | Dated top holdings snapshot metadata |
| 12 | `eligibility_evidence` | Accessibility / Eligibility Evidence | Dated UK/jurisdiction accessibility evidence |

## Validation & Security Rules
- Required column checks & manual column mapping (Step 4).
- Duplicate detection by `officialName + managementCompany` (strategies) and `ISIN` (share classes), with `skip` / `update` policy (Step 6).
- Rejects non-finite/negative NAVs, non-positive AUM, non-positive FX rates, invalid ISO dates, future dates, and unknown currency codes.
- Flags OCF vs TER differences `> 0.25%` as warnings.
- Outgoing CSV exports pass every cell through `escapeCsvCell()` (`buildSafeCsv`) to neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`).
- Every committed batch stores rollback metadata (`addedStrategyIds`, `addedShareClassIds`, `addedListingIds`, `addedDocumentIds`, previous strategies/share classes) so imports can be cleanly rolled back.

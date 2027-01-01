# FinSight Security Master Hierarchy (Phase 1)

FinSight Research separates investment instruments into three distinct relational levels so share-class variants and exchange listings never distort strategy counts or peer-group statistics:

## Level 1: `FundStrategy`
Represents the underlying investment strategy (e.g., `Parag Parikh Flexi Cap Fund`).
- Key fields: `strategyId`, `officialName`, `managementCompany`, `assetClass`, `category`, `activePassive`, `legalStructure`, `domicile`, `inceptionDate`, `fundStatus`, `researchStatus`, `accessibilityStatus`, `totalAum`, `aumCurrency`, `benchmark`, `investmentManager`, `sourceProvider`, `verificationStatus`, `fieldEvidence`.
- Strategy count metrics count unique `strategyId` records only.

## Level 2: `FundShareClass`
Represents an investible share class or Indian mutual fund plan linked by `strategyId` (e.g., `Direct Plan - Growth`, `Regular Plan - Growth`).
- Key fields: `shareClassId`, `strategyId`, `shareClassName`, `planType`, `distributionPolicy`, `baseCurrency`, `shareClassCurrency`, `hedgingStatus`, `isin`, `sedol`, `amfiSchemeCode`, `ongoingChargesPct`, `terPct`, `latestNav`, `navDate`, `navObservationCount`, `sourceProvider`, `verificationStatus`, `fieldEvidence`.
- Missing fee fields (`null` / `undefined`) **always display `N/A`** — never `0.00%`.

## Level 3: `ExchangeListing`
Represents a secondary-market exchange listing linked by `shareClassId` (for ETFs / closed-end funds / investment trusts).
- Key fields: `listingId`, `shareClassId`, `exchange`, `ticker`, `tradingCurrency`, `quoteUnit` (explicitly distinguishing `GBX` pence from `GBP` pounds!), `marketPrice`, `marketPriceDate`.

## AMFI Automatic Grouping
`inferAmfiSchemeMetadata()` (`utils/researchEngine.ts`) strips plan/option suffixes (`Direct Plan`, `Regular Plan`, `Growth`, `IDCW`, `Dividend`) so importing multiple plans for the same scheme attaches them as separate `FundShareClass` children under one `FundStrategy`.

## Immutable Snapshots & History
- `createResearchSnapshot()` produces a deep JSON-cloned copy (`JSON.parse(JSON.stringify(...))`) of collection instruments, NAVs, fees, AUM, and provenance at a point in time.
- Future edits to live Security Master records never mutate previously saved snapshots.

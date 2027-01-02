# Public Research Showcase & Publication Package

## Purpose
The **Public Research Showcase** (`#/research/showcase`, `components/research/ResearchShowcaseView.tsx`) presents the flagship study *"India Equity Fund Selection for UK Investors"* (prepared by **Khushwant Rajpurohit**) as a read-only, zero-login educational showcase isolated from Personal Finance data, KYC records, API credentials, and private analyst workspaces.

## Non-Endorsement & Educational Disclosure
The showcase explicitly states that it is an independent educational research project built inside FinSight, is **not investment advice**, **not a financial promotion**, and is **not affiliated with, sponsored by, or endorsed by TAM Asset Management**.

## Visitor Sandbox Cloning
Clicking **"Create a Private Copy of This Research Project"** deep-clones the showcase workspace into `localResearchState` (IndexedDB-backed), disables `isResearchDemoMode`, switches to the private Research Workspace, and preserves complete isolation from Personal Finance storage.

## Refresh-Safe Hash Routes
- `#/research/showcase` — Public Read-Only Research Showcase
- `#/research/overview` — Research Overview
- `#/research/universe` — Fund Universe (Strategy L1 / Share Class L2 / Listings L3)
- `#/research/screener` — Quantitative Fund Screener
- `#/research/results` — Screening Results & Funnel
- `#/research/sensitivity` — Sensitivity Analysis
- `#/research/shortlist` — Research Shortlist & Analyst Overrides
- `#/research/methodology` — Financial Methodology
- `#/research/mandates` — Investment Mandates
- `#/research/collections` — Research Collections
- `#/research/documents` — Research Documents
- `#/research/quality` — Research Data Quality Centre
- `#/research/settings` — Research Settings & Benchmark Registry

## Static Publication Package Export
`buildPublicationPackage()` in `utils/research/researchExports.ts` generates a versioned, sanitized JSON publication snapshot excluding personal holdings, emails, KYC data, private notes, and API keys.


---

## Phase 2.5 Publication Governance
- Published showcase snapshot is frozen (`Object.freeze(createPublicCaseStudyDemoState())`) and strictly isolated from temporary sandbox sessions and private user research.
- Showcase publication status is analyst-controlled (defaults to `Research in Preparation`) and never auto-promoted by visitor sandbox actions.
- 17-sheet XLSX export stores percentages numerically as decimals (`0.015` with `0.00%` format), freezes header rows (`ySplit: 1`), and documents `Execution Date`, `Methodology Version`, `Benchmark`, and `Workbook Value Mode` in `01_Read_Me`.

# FinSight Research Architecture (Phase 1)

## Dual-Workspace Separation
FinSight operates two isolated workspaces inside a single React + TypeScript + Vite SPA sharing the Variation 3 Editorial Broadsheet design language:

- **FinSight Personal** (`workspaceMode === 'personal'`): Household expenses, personal inflation basket, portfolio holdings, watchlists, KYC & Google Forms, 3D Wealth Terrain, and personal reporting currency (`INR` / `USD`).
- **FinSight Research** (`workspaceMode === 'research'`): Institutional-style investment research workspace covering Security Master, Fund Universe, Individual Fund Overview, Investment Mandates, Research Collections & immutable Snapshots, Fund Documents, Research Data Quality, and 10-currency Research Settings (`GBP`, `INR`, `USD`, `EUR`, `JPY`, `CHF`, `CAD`, `AUD`, `SGD`, `HKD`).

Switching workspaces preserves each workspace's currency, state, and storage boundaries independently. The floating `Chatbot` and `VoiceAssistant` are intentionally suppressed on Research pages so dense analytical tables, filters, and modals are never obstructed.

## Public Case Study Demo Isolation
- Activated from the Homepage button **Explore Investment Research Case Study**.
- Uses `createPublicCaseStudyDemoState()` (`data/researchSeed.ts`), completely read-only against persisted Personal and local Research data.
- Clearly labelled **Public Case Study Demo (Research in Progress)** with an **Exit Case Study** banner.
- Global Command Palette (`buildSearchResults` in `utils/analyst.ts`) suppresses all Personal holdings, watchlists, and expenses when `isResearchDemoMode === true`.

## Persistence Layer (`services/researchStorage.ts`)
- Primary: Browser **IndexedDB** (`finsight_research_db_v1`) isolated from Personal `localStorage` and Firestore user collections.
- Fallback: `localStorage` (`finsight_research_local_v1`) if IndexedDB is unavailable.
- Explicit persistence badge in UI: `saved_local`, `sync_error`, or `read_only_demo`.
- Note: Authenticated cross-device Firestore cloud sync for Research records is not enabled in Phase 1 to avoid weakening existing `firestore.rules`.

## Module Inventory
- Types: `types/research.ts`, `types.ts`
- Seed & Flagship Mandate: `data/researchSeed.ts`
- Pure Engine, Templates & XLSX/CSV Utilities: `utils/researchEngine.ts`
- Persistence: `services/researchStorage.ts`
- Server Proxy Extensions: `server.ts` (`/api/market/mf/:schemeCode?full=1`, `/api/market/fx/pair`)
- Market Client: `services/marketDataService.ts`
- Views & Modals (`components/research/`):
  - `WorkspaceSwitcher.tsx`
  - `ResearchBadges.tsx`
  - `ResearchOverview.tsx`
  - `FundUniverseView.tsx`
  - `FundDetailView.tsx`
  - `ResearchMandatesView.tsx`
  - `ResearchCollectionsView.tsx`
  - `ResearchDocumentsView.tsx`
  - `ResearchDataQualityView.tsx`
  - `ResearchSettingsView.tsx`
  - `AmfiAddModal.tsx`
  - `ManualSecurityModal.tsx`
  - `ResearchImportModal.tsx`

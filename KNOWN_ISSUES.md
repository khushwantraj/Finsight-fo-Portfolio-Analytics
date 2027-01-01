# FinSight Known Issues & Limitations

| ID | Area | Severity | Description | Status / Workaround |
|---|---|---|---|---|
| **KI-01** | Category & City Inflation Feeds | Medium | Built-in 19-category & 4-city CPI figures in `services/truflationService.ts` are a static reference snapshot (`2026-04-01`), not a live Truflation or MoSPI API feed. | Labeled `Static Proxy (Unverified)` in UI & Data Quality Centre; World Bank annual headline CPI syncs live via `/api/market/cpi`, and users can override per-category CPI via CSV Import (persisted to Firestore when signed in). |
| **KI-02** | Optional External Keys (`GEMINI_API_KEY`, `ALPHA_VANTAGE_API_KEY`) | Medium | Live AI research (`/api/gemini`), live audio (`/api/key`), and equity quote lookup (`/api/market/quote`) return HTTP `503` if server env secrets are not configured. | Surfaced transparently with configuration guidance; deterministic engine, AMFI Mutual Fund NAV API, CSV import, ECB FX, and World Bank CPI work with zero keys. |
| **KI-03** | Alpha Vantage Free-Tier Rate Limit & Equity Coverage | Low | Alpha Vantage `GLOBAL_QUOTE` limits free keys to 25 req/day (5 req/min) and targets stocks/ETFs rather than Indian mutual fund NAVs. | Indian mutual fund NAVs now use the live zero-key AMFI Mutual Fund NAV API (`AMFI:<code>` via `api.mfapi.in`); historical equity closes can also be imported via CSV. |
| **KI-04** | Audit Log Storage | Low | `POST /api/sheets/log` stores the latest 200 events in server memory (`AUDIT_LOGS`) rather than writing to an external Google Sheet unless Sheets credentials are added. | Accessible via `GET /api/audit-logs` with search filtering & CSV export in Data Quality Centre; external Sheets persistence remains deferred. |
| **KI-05** | Google OAuth & Live Mic Verification Scope | Low | Interactive Google OAuth popup (`Sign in with Google` / Google Forms scopes) and physical microphone WebSocket streaming require a live signed-in user session and microphone permissions beyond automated headless tests. | Static rules, schema validators, OAuth token memory isolation, and `googleFormsService.ts` mapping logic verified via unit tests and headless DOM checks. |
| **KI-06** | Legacy Root Scratch Files | Low | Root directory contains legacy `.js` patch scripts (`patch_*.js`, `fix_portfolio*.js`, `test_*.js`) from prior history. | Ignored by build/tests and left untouched to minimize unrelated file churn. |
| **KI-07** | CSV Formula Injection & Sandbox Goal Leak | Resolved | Unescaped spreadsheet cells in CSV exports and unconditional `savingsGoals` `localStorage` access in Demo Sandbox. | **Resolved in Phase 5** via `escapeCsvCell` across all CSV exports and `isDemoSandbox` guards in `Dashboard.tsx`. |


---

## Phase 1 Known Limitations (2026-12-28)
1. **AMFI metadata coverage**: `api.mfapi.in` returns scheme name, AMC, category, and daily price-only NAVs only; ISIN, OCF/TER, AUM, benchmark, manager name, and factsheets remain `N/A` until imported or extracted from official AMC disclosures.
2. **Research cloud sync**: FinSight Research persists locally via IndexedDB (`localStorage` fallback). Authenticated Firestore sync is deferred so existing Personal `firestore.rules` remain untouched.
3. **Interactive import wizard E2E**: Engine validation, all 12 native `.xlsx` templates, and rollback logic are unit-tested; full interactive browser file-upload + rollback click-through was not separately recorded in Chromium this session.
4. **Dark mode checkbox tint**: Native `<input type="checkbox">` in the Fund Universe header displays a light browser background in Dark Mode (cosmetic only).
5. **Phase 2+ modules not yet built**: Fund Screener, Fund Comparison, Due Diligence, Scoring, Committee, and Decision Journal are intentionally excluded from Phase 1 navigation to prevent dead links.

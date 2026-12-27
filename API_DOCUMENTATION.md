# FinSight API Documentation

All backend API routes are served by Express 5 in `server.ts` on `process.env.PORT || 3000`.

---

## 1. Health & Telemetry

### `GET /health` (via `middleware/healthCheck.ts`)
Returns server liveness response for Cloud Run startup/liveness probes.

### `POST /api/sheets/log`
Records client UI/mutation audit events into server-side ring buffer (`AUDIT_LOGS`, max 200 entries).
- **Request JSON**: `{ "page": string, "action": string, ...details }`
- **Response `200`**: `{ "ok": true, "recordedAt": "<ISO8601>" }`

### `GET /api/audit-logs`
Returns up to 50 recent server-side audit log entries.
- **Response `200`**: `{ "logs": AuditLogEntry[] }`

---

## 2. Verified Market & Macroeconomic Data Proxies

### `GET /api/market/fx`
Fetches latest European Central Bank reference spot `USD/INR` exchange rate from Frankfurter (`https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR`).
- **Auth**: None (Public Open Data).
- **Response `200`**:
  ```json
  {
    "base": "USD",
    "quote": "INR",
    "usdToInr": 92.31,
    "observationDate": "2026-12-18",
    "source": "European Central Bank (Frankfurter API)"
  }
  ```
- **Errors**: `502` / upstream HTTP status with `{ "error": string }`.

### `GET /api/market/cpi`
Fetches official India Consumer Price Index annual percentage (`FP.CPI.TOTL.ZG`) from World Bank Open Data (`mrv=5`).
- **Auth**: None (Public Open Data).
- **Response `200`**:
  ```json
  {
    "country": "IND",
    "indicator": "FP.CPI.TOTL.ZG",
    "year": "2025",
    "rate": 2.4,
    "source": "World Bank Open Data (Official India CPI)"
  }
  ```
- **Errors**: `502` / upstream HTTP status with `{ "error": string }`.

### `GET /api/market/fx/history?range=1Y|3Y|5Y`
Fetches historical European Central Bank `USD/INR` spot series from Frankfurter (`https://api.frankfurter.dev/v1/<start>..<end>?base=USD&symbols=INR`), downsampled to at most 90 points preserving exact endpoints, with deterministic total move and annualized INR depreciation %.
- **Auth**: None (Public Open Data).
- **Query Params**: `range` (`1Y`, `3Y`, or `5Y`; defaults to `3Y`).
- **Response `200`**: `{ "range": "3Y", "base": "USD", "quote": "INR", "startDate": "...", "endDate": "...", "startRate": 83.32, "endRate": 92.89, "totalChangePct": 11.49, "annualizedInrDepreciationPct": 3.7, "points": [{ "date": "...", "rate": 83.32 }], "totalObservations": ..., "source": "European Central Bank (Frankfurter API)" }`.
- **Errors**: `400` invalid range, `502` upstream error.

### `GET /api/market/cpi/history`
Fetches up to 15 years of official annual India CPI (`FP.CPI.TOTL.ZG`) observations sorted chronologically from World Bank Open Data (`mrv=15`).
- **Auth**: None (Public Open Data).
- **Response `200`**: `{ "country": "IND", "indicator": "FP.CPI.TOTL.ZG", "points": [{ "year": "2011", "rate": 8.91 }, ...], "source": "World Bank Open Data (FP.CPI.TOTL.ZG)" }`.
- **Errors**: `502` upstream error.

### `GET /api/market/mf/search?q=<query>`
Searches Indian AMFI Mutual Fund schemes via `https://api.mfapi.in/mf/search?q=...` (returns up to 15 matching schemes).
- **Auth**: None (Zero-key Public AMFI Open API).
- **Query Params**: `q` (required, minimum 2 characters).
- **Response `200`**:
  ```json
  {
    "items": [
      { "schemeCode": 122639, "schemeName": "Parag Parikh Flexi Cap Fund - Direct Plan - Growth" }
    ],
    "source": "AMFI India Mutual Fund NAV API (api.mfapi.in)"
  }
  ```
- **Errors**: `400` short/missing query, `502` upstream error.

### `GET /api/market/mf/:schemeCode`
Fetches verified scheme metadata and chronological historical NAV points (`YYYY-MM-DD`, converted from AMFI `dd-mm-yyyy`, capped at the latest 400 observations) from `https://api.mfapi.in/mf/:schemeCode`.
- **Auth**: None (Zero-key Public AMFI Open API).
- **Params**: `schemeCode` (`4–8` numeric digits, e.g., `122639`).
- **Response `200`**:
  ```json
  {
    "schemeCode": "122639",
    "schemeName": "Parag Parikh Flexi Cap Fund - Direct Plan - Growth",
    "fundHouse": "PPFAS Mutual Fund",
    "schemeCategory": "Equity Scheme - Flexi Cap Fund",
    "latestNav": 84.12,
    "latestDate": "2026-12-18",
    "points": [
      {
        "symbol": "AMFI:122639",
        "date": "2026-12-18",
        "closePrice": 84.12,
        "currency": "INR",
        "source": "AMFI Mutual Fund API",
        "importedAt": "2026-12-21T..."
      }
    ]
  }
  ```
- **Errors**: `400` invalid scheme code, `404` scheme not found / empty NAV history, `502` upstream failure.

### `GET /api/market/quote?symbol=<TICKER>`
Proxies Alpha Vantage `GLOBAL_QUOTE` using server-side `process.env.ALPHA_VANTAGE_API_KEY`.
- **Query Params**: `symbol` (required, e.g., `RELIANCE.BSE`, `NIFTYBEES.BSE`).
- **Response `200`**:
  ```json
  {
    "symbol": "RELIANCE.BSE",
    "price": 1410.25,
    "latestTradingDay": "2026-12-18",
    "changePercent": "0.84%",
    "source": "Alpha Vantage"
  }
  ```
- **Error Statuses**:
  - `400`: Missing `symbol` or invalid symbol message from upstream.
  - `404`: Quote object empty for symbol.
  - `429`: `{ "rateLimited": true, "error": string }` (Alpha Vantage 25 req/day or 5 req/min limit reached).
  - `503`: `{ "notConfigured": true, "error": "ALPHA_VANTAGE_API_KEY is not configured on the server..." }`.

---

## 3. Gemini AI Proxy & Live Voice Key

### `POST /api/gemini`
Executes server-side Gemini Interactions API (`ai.interactions.create` on `@google/genai`, `store: false`, model normalized to `gemini-helium`). Injects strict research-assistant boundary prohibiting invented numbers/NAVs/returns.
- **Request JSON**:
  ```json
  {
    "prompt": "string (required)",
    "schema": "optional JSON schema object",
    "modelName": "gemini-helium",
    "tools": [{ "type": "google_search" }],
    "systemInstruction": "optional contextual system instructions"
  }
  ```
- **Response `200`**:
  ```json
  {
    "text": "...",
    "sources": [{ "uri": "https://...", "title": "..." }]
  }
  ```
- **Error Statuses**: `400` missing prompt, `429` quota exceeded, `503` `{ "notConfigured": true, "error": "Gemini API key is missing on the server..." }`.

### `GET /api/key`
Returns `{ "apiKey": process.env.GEMINI_API_KEY || process.env.API_KEY || "" }` strictly for client-side WebSocket `VoiceAssistant` live audio connection (`ai.live.connect`). Standard text/JSON research uses `POST /api/gemini`.

---

## 4. Client-Side Google Forms & Drive OAuth2 Integration (`services/googleFormsService.ts`)
- Calls Google Forms REST API v1 (`https://forms.googleapis.com/v1/forms`) directly from the browser using the in-memory `accessToken` granted via `connectGoogleWorkspace()` (`lib/firebase.ts`).
- **Authorized Scopes**: `drive`, `drive.file`, `drive.readonly`, `forms.body`, `forms.body.readonly`, `forms.responses.readonly`.
- **Operations**: `createFinSightKycForm`, `getGoogleForm`, `updateGoogleFormInfo` (gated behind explicit user confirmation modal in `KycOnboarding.tsx`), and `fetchGoogleFormResponses` mapped via deterministic `mapFormResponsesToSuitability`.

# FinSight Deployment & Configuration Guide

## 1. Prerequisites
- Node.js 20+ and npm.
- Firebase project (`elaborate-port-smbw7`) configured via `firebase-applet-config.json`.
- Optional Server Secrets in `.env` / `.env.local` (or hosting secret manager):
  - `GEMINI_API_KEY`: Enables `/api/gemini` (`AiAdvisor`, `Chatbot`) and `/api/key` (`VoiceAssistant`).
  - `ALPHA_VANTAGE_API_KEY`: Enables live equity/ETF quote lookup via `/api/market/quote`.
  - `PORT`: HTTP server port (defaults to `3000`).

---

## 2. Build & Production Start
```bash
npm install
npm run build
NODE_ENV=production npm start
```
- `npm run build` runs `vite build` (outputs static client SPA into `dist/`) and bundles `server.ts` into `dist/server.cjs` via `esbuild`.
- `npm start` executes `node dist/server.cjs`, binding `0.0.0.0:3000`.
- `middleware/healthCheck.ts` responds cleanly to startup/liveness probes.

---

## 3. Firebase Firestore Security Rules Deployment
Before changing `firestore.rules`, validate syntax and rule tests locally:
```bash
npx eslint firestore.rules
npx --yes tsx --test firestore.rules.test.ts
```
Deploy updated rules to project `elaborate-port-smbw7` via Firebase CLI or AI Studio `deploy_firebase` tool.

---

## 4. Zero-Key Startup Behavior
Even when `GEMINI_API_KEY` and `ALPHA_VANTAGE_API_KEY` are unset:
- Application boots directly into FinSight without crashing.
- Public endpoints `/api/market/fx` (ECB Frankfurter) and `/api/market/cpi` (World Bank) operate with zero API keys.
- Manual entry, CSV/TSV imports, deterministic calculators, 3D trajectory, Data Quality Centre, and Isolated Demo Sandbox operate locally with zero external API keys.
- Unconfigured AI/quote endpoints return explicit `503` notices surfaced in the UI without silent fake data substitution.

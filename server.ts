import 'dotenv/config';
import express from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { healthCheckMiddleware } from './middleware/healthCheck.ts';

interface AuditLogEntry {
  timestamp: string;
  page: string;
  action: string;
  details: Record<string, unknown>;
}

const AUDIT_LOGS: AuditLogEntry[] = [];
const MAX_AUDIT_LOGS = 200;

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // Mount lightweight health-check middleware first for Cloud Run startup/liveness probes
  app.use(healthCheckMiddleware);
  app.use(express.json({ limit: '2mb' }));

  // ---------- API ROUTES ----------

  // Note: Used only by the live-audio VoiceAssistant WebSocket component when runtime key is injected.
  app.get('/api/key', (_req, res) => {
    res.json({ apiKey: process.env.GEMINI_API_KEY || process.env.API_KEY || '' });
  });

  // Audit Log endpoint (replaces broken 404 on /api/sheets/log)
  app.post('/api/sheets/log', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const { page = 'unknown', action = 'event', ...rest } = body;
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      page: String(page),
      action: String(action),
      details: rest,
    };
    AUDIT_LOGS.unshift(entry);
    if (AUDIT_LOGS.length > MAX_AUDIT_LOGS) {
      AUDIT_LOGS.length = MAX_AUDIT_LOGS;
    }
    res.status(200).json({ ok: true, recordedAt: entry.timestamp });
  });

  app.get('/api/audit-logs', (_req, res) => {
    res.json({ logs: AUDIT_LOGS.slice(0, 50) });
  });

  // Verified Spot FX Rate from European Central Bank (via Frankfurter Open API)
  app.get('/api/market/fx', async (_req, res) => {
    try {
      const upstream = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR');
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Frankfurter ECB FX request failed (${upstream.status}).` });
        return;
      }
      const data = (await upstream.json()) as {
        base?: string;
        date?: string;
        rates?: { INR?: number };
      };
      const rate = data.rates?.INR;
      if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
        res.status(502).json({ error: 'ECB FX response did not include a valid USD/INR rate.' });
        return;
      }
      res.json({
        base: 'USD',
        quote: 'INR',
        usdToInr: rate,
        observationDate: data.date || new Date().toISOString().split('T')[0],
        source: 'European Central Bank (Frankfurter API)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach ECB FX endpoint.';
      res.status(502).json({ error: message });
    }
  });

  // Verified Official India Consumer Price Index (Annual %) from World Bank Open Data
  app.get('/api/market/cpi', async (_req, res) => {
    try {
      const upstream = await fetch(
        'https://api.worldbank.org/v2/country/IND/indicator/FP.CPI.TOTL.ZG?format=json&mrv=5'
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `World Bank CPI request failed (${upstream.status}).` });
        return;
      }
      const payload = (await upstream.json()) as unknown;
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        res.status(502).json({ error: 'Unexpected World Bank CPI payload format.' });
        return;
      }
      const observations = (payload[1] as Array<{ value?: number | null; date?: string }>).filter(
        (row) => typeof row.value === 'number' && Number.isFinite(row.value) && typeof row.date === 'string'
      );
      if (observations.length === 0) {
        res.status(502).json({ error: 'No non-null India CPI observations returned by World Bank.' });
        return;
      }
      const latest = observations[0];
      res.json({
        country: 'IND',
        indicator: 'FP.CPI.TOTL.ZG',
        year: latest.date,
        rate: Number(latest.value),
        source: 'World Bank Open Data (Official India CPI)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach World Bank Open Data API.';
      res.status(502).json({ error: message });
    }
  });

  // Verified Multi-Year India CPI History from World Bank Open Data (up to 15 years)
  app.get('/api/market/cpi/history', async (_req, res) => {
    try {
      const upstream = await fetch(
        'https://api.worldbank.org/v2/country/IND/indicator/FP.CPI.TOTL.ZG?format=json&mrv=15'
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `World Bank CPI history request failed (${upstream.status}).` });
        return;
      }
      const payload = (await upstream.json()) as unknown;
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        res.status(502).json({ error: 'Unexpected World Bank CPI history payload format.' });
        return;
      }
      const points = (payload[1] as Array<{ value?: number | null; date?: string }>)
        .filter(
          (row): row is { value: number; date: string } =>
            typeof row.value === 'number' && Number.isFinite(row.value) && typeof row.date === 'string'
        )
        .map((row) => ({ year: row.date, rate: Number(row.value.toFixed(2)) }))
        .sort((a, b) => a.year.localeCompare(b.year));

      if (points.length === 0) {
        res.status(502).json({ error: 'No historical India CPI observations returned by World Bank.' });
        return;
      }

      res.json({
        country: 'IND',
        indicator: 'FP.CPI.TOTL.ZG',
        points,
        source: 'World Bank Open Data (FP.CPI.TOTL.ZG)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach World Bank CPI history API.';
      res.status(502).json({ error: message });
    }
  });

  // Verified Historical USD/INR FX Series from European Central Bank (via Frankfurter Open API)
  app.get('/api/market/fx/history', async (req, res) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range.trim().toUpperCase() : '3Y';
    const rangeYearsMap: Record<string, number> = { '1Y': 1, '3Y': 3, '5Y': 5 };
    const years = rangeYearsMap[rawRange];
    if (!years) {
      res.status(400).json({ error: 'Invalid range parameter. Use 1Y, 3Y, or 5Y.' });
      return;
    }

    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setFullYear(endDate.getFullYear() - years);
    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    try {
      const upstream = await fetch(
        `https://api.frankfurter.dev/v1/${encodeURIComponent(startStr)}..${encodeURIComponent(endStr)}?base=USD&symbols=INR`
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Frankfurter ECB FX history request failed (${upstream.status}).` });
        return;
      }
      const data = (await upstream.json()) as {
        rates?: Record<string, { INR?: number }>;
      };
      if (!data.rates || typeof data.rates !== 'object') {
        res.status(502).json({ error: 'Unexpected ECB FX history response format.' });
        return;
      }

      const rawPoints = Object.entries(data.rates)
        .map(([date, obj]) => ({ date, rate: obj?.INR }))
        .filter(
          (row): row is { date: string; rate: number } =>
            typeof row.rate === 'number' && Number.isFinite(row.rate) && row.rate > 0
        )
        .sort((a, b) => a.date.localeCompare(b.date));

      if (rawPoints.length < 2) {
        res.status(502).json({ error: 'Insufficient historical USD/INR observations returned by ECB.' });
        return;
      }

      // Downsample cleanly to <= 90 observations while always preserving exact start and end points
      const maxPoints = 90;
      const step = rawPoints.length > maxPoints ? Math.ceil((rawPoints.length - 1) / (maxPoints - 1)) : 1;
      const sampled: Array<{ date: string; rate: number }> = [];
      for (let i = 0; i < rawPoints.length; i += step) {
        sampled.push({ date: rawPoints[i].date, rate: Number(rawPoints[i].rate.toFixed(4)) });
      }
      const last = rawPoints[rawPoints.length - 1];
      if (sampled[sampled.length - 1].date !== last.date) {
        sampled.push({ date: last.date, rate: Number(last.rate.toFixed(4)) });
      }

      const first = rawPoints[0];
      const elapsedYears =
        (new Date(last.date).getTime() - new Date(first.date).getTime()) /
        (1000 * 60 * 60 * 24 * 365.25);
      const totalChangePct = ((last.rate / first.rate) - 1) * 100;
      const annualizedInrDepreciationPct =
        elapsedYears > 0 ? (Math.pow(last.rate / first.rate, 1 / elapsedYears) - 1) * 100 : 0;

      res.json({
        range: rawRange,
        base: 'USD',
        quote: 'INR',
        startDate: first.date,
        endDate: last.date,
        startRate: Number(first.rate.toFixed(4)),
        endRate: Number(last.rate.toFixed(4)),
        totalChangePct: Number(totalChangePct.toFixed(2)),
        annualizedInrDepreciationPct: Number(annualizedInrDepreciationPct.toFixed(2)),
        points: sampled,
        totalObservations: rawPoints.length,
        source: 'European Central Bank (Frankfurter API)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach ECB FX history API.';
      res.status(502).json({ error: message });
    }
  });

  // Verified Multi-Currency Historical FX Pair from ECB (Frankfurter API)
  const SUPPORTED_FX_CODES = new Set(['GBP', 'INR', 'USD', 'EUR', 'JPY', 'CHF', 'CAD', 'AUD', 'SGD', 'HKD']);
  app.get('/api/market/fx/pair', async (req, res) => {
    const base = typeof req.query.base === 'string' ? req.query.base.trim().toUpperCase() : '';
    const quote = typeof req.query.quote === 'string' ? req.query.quote.trim().toUpperCase() : '';
    const rawRange = typeof req.query.range === 'string' ? req.query.range.trim().toUpperCase() : '1Y';
    const yearsMap: Record<string, number> = { '1Y': 1, '3Y': 3, '5Y': 5 };
    const years = yearsMap[rawRange];

    if (!SUPPORTED_FX_CODES.has(base) || !SUPPORTED_FX_CODES.has(quote) || base === quote) {
      res.status(400).json({ error: 'Provide two distinct supported currency codes (GBP, INR, USD, EUR, JPY, CHF, CAD, AUD, SGD, HKD).' });
      return;
    }
    if (!years) {
      res.status(400).json({ error: 'Invalid range. Use 1Y, 3Y, or 5Y.' });
      return;
    }

    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setFullYear(endDate.getFullYear() - years);
    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    try {
      const upstream = await fetch(
        `https://api.frankfurter.dev/v1/${encodeURIComponent(startStr)}..${encodeURIComponent(endStr)}?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(quote)}`
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `ECB Frankfurter pair ${base}/${quote} unavailable (${upstream.status}).` });
        return;
      }
      const data = (await upstream.json()) as { rates?: Record<string, Record<string, number>> };
      if (!data.rates || typeof data.rates !== 'object') {
        res.status(502).json({ error: 'Unexpected ECB FX pair response format.' });
        return;
      }
      const points = Object.entries(data.rates)
        .map(([date, obj]) => ({ date, rate: obj?.[quote] }))
        .filter((r): r is { date: string; rate: number } => typeof r.rate === 'number' && Number.isFinite(r.rate) && r.rate > 0)
        .sort((a, b) => a.date.localeCompare(b.date));

      if (points.length === 0) {
        res.status(404).json({ error: `No historical FX data returned for ${base}/${quote}.` });
        return;
      }
      res.json({
        base,
        quote,
        range: rawRange,
        source: 'European Central Bank (Frankfurter API)',
        totalObservations: points.length,
        points,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach ECB FX API.';
      res.status(502).json({ error: message });
    }
  });

  // Server-proxied Alpha Vantage GLOBAL_QUOTE (never exposes secret key to browser)
  app.get('/api/market/quote', async (req, res) => {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : '';
    if (!symbol) {
      res.status(400).json({ error: 'Query parameter "symbol" is required.' });
      return;
    }

    const alphaKey = process.env.ALPHA_VANTAGE_API_KEY;
    if (!alphaKey) {
      res.status(503).json({
        notConfigured: true,
        error: 'ALPHA_VANTAGE_API_KEY is not configured on the server. Use manual entry or CSV Import.',
      });
      return;
    }

    try {
      const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(
        symbol
      )}&apikey=${encodeURIComponent(alphaKey)}`;
      const upstream = await fetch(url);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Alpha Vantage upstream failed (${upstream.status}).` });
        return;
      }
      const data = (await upstream.json()) as Record<string, any>;
      if (data['Note'] || data['Information']) {
        res.status(429).json({
          rateLimited: true,
          error: data['Note'] || data['Information'] || 'Alpha Vantage API rate limit reached.',
        });
        return;
      }
      if (data['Error Message']) {
        res.status(400).json({ error: String(data['Error Message']) });
        return;
      }

      const quote = data['Global Quote'];
      if (!quote || !quote['05. price']) {
        res.status(404).json({
          error: `No market quote returned for symbol "${symbol}". Verify exchange suffix (e.g. .BSE).`,
        });
        return;
      }

      const price = parseFloat(quote['05. price']);
      if (!Number.isFinite(price) || price <= 0) {
        res.status(502).json({ error: `Invalid price returned for "${symbol}".` });
        return;
      }

      res.json({
        symbol: quote['01. symbol'] || symbol,
        price,
        latestTradingDay: quote['07. latest trading day'] || new Date().toISOString().split('T')[0],
        changePercent: quote['10. change percent'] || null,
        source: 'Alpha Vantage',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach Alpha Vantage.';
      res.status(502).json({ error: message });
    }
  });

  // Live Indian Mutual Fund Scheme Search (AMFI via api.mfapi.in - Public Open Data)
  app.get('/api/market/mf/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2) {
      res.status(400).json({ error: 'Search query "q" must be at least 2 characters.' });
      return;
    }

    try {
      const upstream = await fetch(
        `https://api.mfapi.in/mf/search?q=${encodeURIComponent(query)}`
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `AMFI scheme search failed (${upstream.status}).` });
        return;
      }
      const payload = (await upstream.json()) as Array<{
        schemeCode?: number | string;
        schemeName?: string;
      }>;
      if (!Array.isArray(payload)) {
        res.status(502).json({ error: 'Unexpected AMFI scheme search response format.' });
        return;
      }
      const items = payload
        .map((row) => ({
          schemeCode: Number(row.schemeCode),
          schemeName: typeof row.schemeName === 'string' ? row.schemeName.trim() : '',
        }))
        .filter((row) => Number.isInteger(row.schemeCode) && row.schemeCode > 0 && row.schemeName.length > 0)
        .slice(0, 20);

      res.json({
        items,
        source: 'AMFI Mutual Fund API (api.mfapi.in)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach AMFI scheme search API.';
      res.status(502).json({ error: message });
    }
  });

  // Live Indian Mutual Fund NAV & Historical Series by AMFI Scheme Code
  app.get('/api/market/mf/:schemeCode', async (req, res) => {
    const schemeCode = typeof req.params.schemeCode === 'string' ? req.params.schemeCode.trim() : '';
    if (!/^[0-9]{4,8}$/.test(schemeCode)) {
      res.status(400).json({ error: 'AMFI schemeCode must be a 4-8 digit numeric code.' });
      return;
    }

    try {
      const upstream = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(schemeCode)}`);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `AMFI NAV lookup failed (${upstream.status}).` });
        return;
      }
      const payload = (await upstream.json()) as {
        meta?: {
          fund_house?: string;
          scheme_type?: string;
          scheme_category?: string;
          scheme_code?: number | string;
          scheme_name?: string;
        };
        data?: Array<{ date?: string; nav?: string }>;
        status?: string;
      };

      if (!payload || payload.status !== 'SUCCESS' || !Array.isArray(payload.data) || payload.data.length === 0) {
        res.status(404).json({ error: `No NAV observations found for AMFI scheme ${schemeCode}.` });
        return;
      }

      const importedAt = new Date().toISOString();
      const parsedPoints: Array<{
        symbol: string;
        date: string;
        closePrice: number;
        currency: 'INR';
        source: string;
        importedAt: string;
      }> = [];

      const seenDates = new Set<string>();
      const maxRows = req.query.full === '1' ? 1500 : 400;
      // AMFI returns newest-first; take up to maxRows daily points and sort chronologically ascending
      for (const row of payload.data.slice(0, maxRows)) {
        if (!row.date || !row.nav) continue;
        const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(row.date.trim());
        if (!match) continue;
        const isoDate = `${match[3]}-${match[2]}-${match[1]}`;
        const nav = parseFloat(row.nav);
        if (!Number.isFinite(nav) || nav <= 0 || seenDates.has(isoDate)) continue;
        seenDates.add(isoDate);
        parsedPoints.push({
          symbol: `AMFI:${schemeCode}`,
          date: isoDate,
          closePrice: nav,
          currency: 'INR',
          source: 'AMFI Mutual Fund API',
          importedAt,
        });
      }

      if (parsedPoints.length === 0) {
        res.status(502).json({ error: `AMFI scheme ${schemeCode} returned no valid NAV records.` });
        return;
      }

      parsedPoints.sort((a, b) => a.date.localeCompare(b.date));
      const latestPoint = parsedPoints[parsedPoints.length - 1];

      res.json({
        schemeCode,
        schemeName: payload.meta?.scheme_name || `AMFI Scheme ${schemeCode}`,
        fundHouse: payload.meta?.fund_house || 'AMFI Registered AMC',
        schemeCategory: payload.meta?.scheme_category || payload.meta?.scheme_type || 'Mutual Fund',
        latestNav: latestPoint.closePrice,
        latestDate: latestPoint.date,
        points: parsedPoints,
        source: 'AMFI Mutual Fund API (api.mfapi.in)',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reach AMFI Mutual Fund NAV API.';
      res.status(502).json({ error: message });
    }
  });

  // Gemini Integration (server-side via Interactions API with telemetry User-Agent)
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  const ai = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  app.post('/api/gemini', async (req, res) => {
    if (!ai) {
      res.status(503).json({
        notConfigured: true,
        error: 'Gemini API key is missing on the server (GEMINI_API_KEY). Configure it in environment secrets.',
      });
      return;
    }

    try {
      const { prompt, schema, modelName, tools, systemInstruction } = (req.body || {}) as {
        prompt?: string;
        schema?: Record<string, unknown>;
        modelName?: string;
        tools?: unknown[];
        systemInstruction?: string;
      };

      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Prompt string is required.' });
        return;
      }

      const selectedModel =
        !modelName ||
        modelName === 'gemini-helium' ||
        modelName === 'gemini-3.8-flash' ||
        modelName === 'gemini-2.5-flash' ||
        modelName === 'gemini-2.5-flash-lite'
          ? 'gemini-helium'
          : modelName;

      const baseResearchBoundary =
        'You are the FinSight financial research assistant. Your deterministic mathematical engine handles all financial calculations. Never invent NAVs, stock prices, CAGRs, savings rupee figures, fund holdings, or URL citations. Only interpret numbers supplied in the prompt or cite verified search results. Educational guidance only, not regulated financial advice.';

      const mergedSystemInstruction = systemInstruction
        ? `${baseResearchBoundary}\n\n${systemInstruction}`
        : baseResearchBoundary;

      const interactionParams: Record<string, any> = {
        model: selectedModel,
        input: prompt,
        system_instruction: mergedSystemInstruction,
        store: false,
      };

      if (schema && typeof schema === 'object') {
        interactionParams.response_format = {
          type: 'text',
          mime_type: 'application/json',
          schema,
        };
      }

      if (Array.isArray(tools) && tools.length > 0) {
        interactionParams.tools = tools.map((t: any) => {
          if (t && ('googleSearch' in t || t.type === 'google_search')) {
            return { type: 'google_search' };
          }
          return t;
        });
      }

      const interaction = await ai.interactions.create(interactionParams as any);
      const text = interaction.output_text ?? '';

      const sources: Array<{ uri: string; title: string }> = [];
      const seenUris = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of (step as any).content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !seenUris.has(ann.url)) {
                  seenUris.add(ann.url);
                  sources.push({ uri: ann.url, title: ann.title || ann.url });
                }
              }
            }
          }
        }
      }

      res.json({ text, sources });
    } catch (error: any) {
      console.error('Error with Gemini:', error);
      const statusCode = error?.status === 429 ? 429 : 500;
      res.status(statusCode).json({ error: error?.message || 'Failed to generate content' });
    }
  });

  // ---------- VITE MIDDLEWARE ----------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();

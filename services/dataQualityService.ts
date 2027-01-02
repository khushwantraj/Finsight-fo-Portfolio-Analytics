import type {
  DataProviderRecord,
  ImportedInflationRate,
  Investment,
  VerifiedMarketState,
  VerifiedPricePoint,
} from '../types';
import { TRUFLATION_PROXY_METADATA } from './truflationService';

export interface ProviderTelemetry {
  failedCalls: number;
  lastSuccess: string | null;
  lastError: string | null;
  rateLimited: boolean;
  rateLimitMessage?: string | null;
}

export interface DataQualityInput {
  investments: Investment[];
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
  marketState: VerifiedMarketState;
  alphaVantageTelemetry: ProviderTelemetry;
  amfiTelemetry?: ProviderTelemetry;
  geminiTelemetry: ProviderTelemetry;
  isAuthenticated: boolean;
  isDemoSandbox: boolean;
}

export function isRecordStale(isoTimestamp?: string | null, maxAgeDays = 30): boolean {
  if (!isoTimestamp) return true;
  const ts = new Date(isoTimestamp).getTime();
  if (Number.isNaN(ts)) return true;
  const ageDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  return ageDays > maxAgeDays;
}

export function buildDataQualityRegistry(input: DataQualityInput): DataProviderRecord[] {
  const {
    investments,
    verifiedPrices,
    importedInflation,
    marketState,
    alphaVantageTelemetry,
    amfiTelemetry,
    geminiTelemetry,
    isAuthenticated,
    isDemoSandbox,
  } = input;

  const symbolsInPortfolio = investments.map((i) => (i.symbol || '').trim().toUpperCase()).filter(Boolean);
  const equitySymbolsInPortfolio = symbolsInPortfolio.filter((s) => !s.startsWith('AMFI:'));
  const amfiHoldings = investments.filter(
    (i) => (i.symbol || '').trim().toUpperCase().startsWith('AMFI:') || i.priceSource === 'AMFI Mutual Fund API'
  );
  const holdingsWithoutSymbol = investments.filter((i) => !(i.symbol || '').trim()).length;
  const staleHoldingsCount = investments.filter((i) => isRecordStale(i.lastRefreshed || i.purchaseDate, 30)).length;

  const coveredSeriesSymbols = new Set(verifiedPrices.map((p) => p.symbol.toUpperCase()));
  const missingSeriesForPortfolio = symbolsInPortfolio.filter((sym) => !coveredSeriesSymbols.has(sym)).length;
  const sortedDates = verifiedPrices.map((p) => p.date).sort();
  const seriesCoverage =
    sortedDates.length > 0 ? `${sortedDates[0]} to ${sortedDates[sortedDates.length - 1]}` : 'No observations imported';

  const avWarnings: string[] = [];
  if (alphaVantageTelemetry.rateLimited) {
    avWarnings.push(alphaVantageTelemetry.rateLimitMessage || 'Alpha Vantage API rate limit reached.');
  }
  if (alphaVantageTelemetry.lastError && !alphaVantageTelemetry.rateLimited) {
    avWarnings.push(alphaVantageTelemetry.lastError);
  }
  if (holdingsWithoutSymbol > 0) {
    avWarnings.push(`${holdingsWithoutSymbol} portfolio holding(s) have no ticker symbol and cannot be queried.`);
  }

  const avStatus: DataProviderRecord['status'] = alphaVantageTelemetry.rateLimited
    ? 'rate_limited'
    : alphaVantageTelemetry.lastError?.includes('not configured')
      ? 'not_configured'
      : alphaVantageTelemetry.lastSuccess
        ? 'connected'
        : alphaVantageTelemetry.lastError
          ? 'error'
          : 'not_configured';

  const fxWarnings: string[] = [];
  if (marketState.fxError) fxWarnings.push(marketState.fxError);
  if (marketState.fxUsdToInr === null) {
    fxWarnings.push('USD/INR rate not yet synced; USD conversion is disabled rather than guessing a fixed rate.');
  }

  const cpiWarnings: string[] = [];
  if (marketState.officialCpiError) cpiWarnings.push(marketState.officialCpiError);

  const proxyWarnings: string[] = [
    'Built-in category inflation figures are static reference estimates (2026-04-01), not a live Truflation or MoSPI API.',
  ];
  if (importedInflation.length > 0) {
    proxyWarnings.push(`${importedInflation.length} category rate(s) overridden by user-imported CSV data.`);
  }

  const priceWarnings: string[] = [];
  if (investments.length > 0 && missingSeriesForPortfolio > 0) {
    priceWarnings.push(
      `${missingSeriesForPortfolio} portfolio symbol(s) have no verified historical price series; Portfolio Growth chart will not interpolate fake points.`
    );
  }
  if (isDemoSandbox) {
    priceWarnings.push('Isolated Demo Sandbox is currently active; sample observations are isolated from user storage.');
  }

  return [
    {
      id: 'frankfurter-fx',
      provider: 'European Central Bank via Frankfurter API',
      endpointOrSource: 'GET /api/market/fx -> https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR',
      authRequirements: 'None (Public Open Data)',
      dataCoverage: 'ECB reference spot exchange rates (USD/INR)',
      dataFrequency: 'Daily ECB reference update (~16:00 CET business days)',
      lastSuccessfulSync: marketState.fxLastSynced,
      status: marketState.fxUsdToInr !== null ? 'connected' : marketState.fxError ? 'error' : 'not_configured',
      instrumentsAvailable: marketState.fxUsdToInr !== null ? 1 : 0,
      historicalCoverage: marketState.fxObservationDate ? `Latest spot: ${marketState.fxObservationDate}` : 'Not synced',
      missingObservations: marketState.fxUsdToInr === null ? 1 : 0,
      staleRecords: marketState.fxObservationDate && isRecordStale(marketState.fxObservationDate, 7) ? 1 : 0,
      failedApiCalls: marketState.fxError ? 1 : 0,
      lastError: marketState.fxError,
      rateLimitStatus: 'No API key required; reasonable usage',
      licensingLimitations: 'ECB reference rates are for informational & analytical use, not execution settlement.',
      dataQualityLimitations: 'Published once per TARGET business day; weekend/holiday rates reflect prior business day.',
      fallbackMechanism: 'Refuses silent hardcoded FX substitution; displays INR until synced.',
      costTier: 'Free (Open Public API)',
      warnings: fxWarnings,
    },
    {
      id: 'worldbank-cpi',
      provider: 'World Bank Open Data (Official India CPI)',
      endpointOrSource: 'GET /api/market/cpi -> https://api.worldbank.org/v2/country/IND/indicator/FP.CPI.TOTL.ZG',
      authRequirements: 'None (Public Open Data)',
      dataCoverage: 'India National Consumer Price Index Annual % (FP.CPI.TOTL.ZG)',
      dataFrequency: 'Annual official macroeconomic series',
      lastSuccessfulSync: marketState.officialCpiLastSynced,
      status: marketState.officialIndiaCpi !== null ? 'connected' : marketState.officialCpiError ? 'error' : 'not_configured',
      instrumentsAvailable: marketState.officialIndiaCpi !== null ? 1 : 0,
      historicalCoverage: marketState.officialCpiYear ? `Latest annual release: ${marketState.officialCpiYear}` : 'Not synced',
      missingObservations: marketState.officialIndiaCpi === null ? 1 : 0,
      staleRecords: 0,
      failedApiCalls: marketState.officialCpiError ? 1 : 0,
      lastError: marketState.officialCpiError,
      rateLimitStatus: 'Public REST API',
      licensingLimitations: 'CC BY-4.0 World Bank Open Data.',
      dataQualityLimitations: 'Annual reporting lag compared to monthly MoSPI releases.',
      fallbackMechanism: 'Falls back to labeled Static Reference Proxy only when unsynced, with warning.',
      costTier: 'Free (Open Public API)',
      warnings: cpiWarnings,
    },
    {
      id: 'alpha-vantage',
      provider: 'Alpha Vantage Equity Quotes',
      endpointOrSource: 'GET /api/market/quote -> https://www.alphavantage.co/query?function=GLOBAL_QUOTE',
      authRequirements: 'Server environment variable ALPHA_VANTAGE_API_KEY',
      dataCoverage: 'Global & BSE/NSE listed equities & ETFs by ticker symbol',
      dataFrequency: 'End-of-day / 15-min delayed depending on tier',
      lastSuccessfulSync: alphaVantageTelemetry.lastSuccess,
      status: avStatus,
      instrumentsAvailable: equitySymbolsInPortfolio.length,
      historicalCoverage: 'Latest quote snapshot only on GLOBAL_QUOTE',
      missingObservations: holdingsWithoutSymbol,
      staleRecords: staleHoldingsCount,
      failedApiCalls: alphaVantageTelemetry.failedCalls,
      lastError: alphaVantageTelemetry.lastError,
      rateLimitStatus: alphaVantageTelemetry.rateLimited
        ? alphaVantageTelemetry.rateLimitMessage || 'Rate Limit Reached (25 req/day free tier)'
        : 'Free tier: 25 requests/day, 5 requests/minute',
      licensingLimitations: 'Non-commercial / personal research under Alpha Vantage Terms of Service.',
      dataQualityLimitations: 'Does not supply adjusted Indian mutual fund NAV series (handled by AMFI API below).',
      fallbackMechanism: 'Preserves last user-verified holding price and displays explicit API error; never substitutes random quotes.',
      costTier: 'Free tier (rate-limited) / Paid tiers from $49.99/mo',
      warnings: avWarnings,
    },
    {
      id: 'amfi-mfapi',
      provider: 'AMFI India Mutual Fund NAV API (api.mfapi.in)',
      endpointOrSource: 'GET /api/market/mf/search & /api/market/mf/:schemeCode -> https://api.mfapi.in/mf/',
      authRequirements: 'None (Public Open Data Proxy)',
      dataCoverage: 'Indian SEBI-registered Mutual Fund schemes (Direct & Regular plans) by AMFI scheme code',
      dataFrequency: 'End-of-day AMFI NAV publication (Mon-Fri business days)',
      lastSuccessfulSync: amfiTelemetry?.lastSuccess || null,
      status: amfiTelemetry?.lastError
        ? 'error'
        : amfiTelemetry?.lastSuccess
          ? 'connected'
          : 'not_configured',
      instrumentsAvailable: amfiHoldings.length,
      historicalCoverage: 'Up to 400 recent daily NAV observations per synced AMFI scheme',
      missingObservations: 0,
      staleRecords: amfiHoldings.filter((i) => isRecordStale(i.lastRefreshed || i.purchaseDate, 7)).length,
      failedApiCalls: amfiTelemetry?.failedCalls || 0,
      lastError: amfiTelemetry?.lastError || null,
      rateLimitStatus: 'Public REST API (reasonable query rate)',
      licensingLimitations: 'AMFI India public NAV disclosures; informational & research use.',
      dataQualityLimitations: 'NAVs publish once per business day after ~21:00 IST; weekend queries return last trading day NAV.',
      fallbackMechanism: 'Displays upstream AMFI error cleanly and retains last verified NAV; never fabricates NAV curves.',
      costTier: 'Free (Public AMFI Mirror)',
      warnings: amfiTelemetry?.lastError
        ? [amfiTelemetry.lastError]
        : !amfiTelemetry?.lastSuccess && amfiHoldings.length > 0
          ? ['Saved AMFI holding(s) present, but no live AMFI API sync has succeeded in this session yet.']
          : [],
    },
    {
      id: 'csv-import',
      provider: 'Manual CSV / Excel-Compatible Import',
      endpointOrSource: 'Client-side validated importer (utils/csvImport.ts)',
      authRequirements: 'None (Local workspace / owner-scoped cloud workspace)',
      dataCoverage: 'Portfolio holdings, historical close/NAV observations, and category CPI tables',
      dataFrequency: 'User-controlled upload',
      lastSuccessfulSync: verifiedPrices[0]?.importedAt || null,
      status: verifiedPrices.length > 0 || importedInflation.length > 0 ? 'user_imported' : 'not_configured',
      instrumentsAvailable: coveredSeriesSymbols.size,
      historicalCoverage: seriesCoverage,
      missingObservations: missingSeriesForPortfolio,
      staleRecords: sortedDates.length > 0 && isRecordStale(sortedDates[sortedDates.length - 1], 30) ? 1 : 0,
      failedApiCalls: 0,
      lastError: null,
      rateLimitStatus: 'Unlimited (local deterministic parsing)',
      licensingLimitations: 'User is responsible for upstream data license (AMFI, NSE, Morningstar, etc.).',
      dataQualityLimitations: 'Validates schema, duplicates, date order, currency match, and >3σ outliers at import time.',
      fallbackMechanism: 'When absent, historical line charts omit unverified interpolated curves.',
      costTier: 'Free (Built-in)',
      warnings: priceWarnings,
    },
    {
      id: 'static-inflation-proxy',
      provider: TRUFLATION_PROXY_METADATA.provider,
      endpointOrSource: 'services/truflationService.ts (Built-in static table)',
      authRequirements: 'None',
      dataCoverage: '19 expenditure sub-categories + 4 Indian city multipliers',
      dataFrequency: `Static snapshot (${TRUFLATION_PROXY_METADATA.snapshotDate})`,
      lastSuccessfulSync: TRUFLATION_PROXY_METADATA.snapshotDate,
      status: importedInflation.length > 0 ? 'user_imported' : 'static_proxy',
      instrumentsAvailable: 19,
      historicalCoverage: `Single snapshot (${TRUFLATION_PROXY_METADATA.snapshotDate})`,
      missingObservations: 0,
      staleRecords: 19,
      failedApiCalls: 0,
      lastError: null,
      rateLimitStatus: 'N/A (static local lookup)',
      licensingLimitations: 'Not an official Truflation or MoSPI feed; reference estimate only.',
      dataQualityLimitations: 'Stale static snapshot until overridden via user CPI CSV import or live MoSPI integration.',
      fallbackMechanism: 'Explicitly labeled Static Proxy (Unverified) in category breakdown.',
      costTier: 'Free (Built-in reference)',
      warnings: proxyWarnings,
    },
    {
      id: 'gemini-research',
      provider: 'Gemini Financial Research Assistant',
      endpointOrSource: 'POST /api/gemini (Server-side @google/genai)',
      authRequirements: 'Server environment variable GEMINI_API_KEY',
      dataCoverage: 'Qualitative research synthesis, educational explanations, and Google Search grounding',
      dataFrequency: 'On-demand',
      lastSuccessfulSync: geminiTelemetry.lastSuccess,
      status: geminiTelemetry.lastError?.includes('missing')
        ? 'not_configured'
        : geminiTelemetry.lastError
          ? 'error'
          : geminiTelemetry.lastSuccess
            ? 'connected'
            : 'not_configured',
      instrumentsAvailable: 0,
      historicalCoverage: 'Qualitative commentary only — never computes financial metrics',
      missingObservations: 0,
      staleRecords: 0,
      failedApiCalls: geminiTelemetry.failedCalls,
      lastError: geminiTelemetry.lastError,
      rateLimitStatus: geminiTelemetry.rateLimited ? 'Quota exceeded' : 'Managed by server GEMINI_API_KEY tier',
      licensingLimitations: 'Educational assistance only; subject to Gemini API terms.',
      dataQualityLimitations: 'Strictly forbidden from inventing NAVs, CAGRs, or return calculations.',
      fallbackMechanism: 'Returns explicit error notice; deterministic calculation engine continues unaffected.',
      costTier: 'Free / Pay-as-you-go Google AI Studio tier',
      warnings: geminiTelemetry.lastError ? [geminiTelemetry.lastError] : [],
    },
    {
      id: 'firebase-firestore',
      provider: 'Firebase Authentication & Cloud Firestore',
      endpointOrSource: 'lib/firebase.ts & services/firestoreService.ts',
      authRequirements: 'Google Sign-In OAuth (owner-only verified UID)',
      dataCoverage: 'User profile, expenses, portfolio holdings, budgets, investment categories',
      dataFrequency: 'Real-time write-through sync when signed in',
      lastSuccessfulSync: null,
      status: isAuthenticated ? 'connected' : 'not_configured',
      instrumentsAvailable: isAuthenticated ? investments.length : 0,
      historicalCoverage: 'User-entered records scoped under /users/{uid}',
      missingObservations: 0,
      staleRecords: 0,
      failedApiCalls: 0,
      lastError: null,
      rateLimitStatus: 'Spark / Blaze Firestore quota',
      licensingLimitations: 'User-owned workspace isolated by Firestore Security Rules.',
      dataQualityLimitations: 'Demo Sandbox data is strictly blocked from writing to Firestore.',
      fallbackMechanism: 'Local browser storage when signed out.',
      costTier: 'Firebase Spark / Blaze',
      warnings: isAuthenticated
        ? ['Signed in; per-operation Firestore sync timestamp is not yet tracked by this client session.']
        : ['Currently using local browser storage (sign in on Account page for Cloud Firestore sync).'],
    },
  ];
}

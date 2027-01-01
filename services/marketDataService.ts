import type {
  AmfiNavSeriesResult,
  AmfiSchemeSearchItem,
  AuditLogEntry,
  CpiHistoryPoint,
  FxHistoryPoint,
  FxHistoryRange,
} from '../types';

export interface FxSyncResult {
  ok: boolean;
  usdToInr?: number;
  observationDate?: string;
  source?: string;
  syncedAt: string;
  error?: string;
}

export interface CpiSyncResult {
  ok: boolean;
  rate?: number;
  year?: string;
  source?: string;
  syncedAt: string;
  error?: string;
}

export interface AmfiSearchResult {
  ok: boolean;
  items: AmfiSchemeSearchItem[];
  syncedAt: string;
  error?: string;
}

export interface AmfiNavFetchResult {
  ok: boolean;
  result?: AmfiNavSeriesResult;
  syncedAt: string;
  error?: string;
}

export async function fetchVerifiedFxRate(): Promise<FxSyncResult> {
  const syncedAt = new Date().toISOString();
  try {
    const res = await fetch('/api/market/fx');
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, syncedAt, error: data?.error || `HTTP ${res.status}` };
    }
    if (typeof data.usdToInr !== 'number' || !Number.isFinite(data.usdToInr) || data.usdToInr <= 0) {
      return { ok: false, syncedAt, error: 'Invalid FX rate returned by upstream provider.' };
    }
    return {
      ok: true,
      usdToInr: data.usdToInr,
      observationDate: data.observationDate,
      source: data.source || 'European Central Bank (Frankfurter API)',
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error fetching verified FX rate.',
    };
  }
}

export async function fetchVerifiedIndiaCpi(): Promise<CpiSyncResult> {
  const syncedAt = new Date().toISOString();
  try {
    const res = await fetch('/api/market/cpi');
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, syncedAt, error: data?.error || `HTTP ${res.status}` };
    }
    if (typeof data.rate !== 'number' || !Number.isFinite(data.rate)) {
      return { ok: false, syncedAt, error: 'Invalid CPI indicator returned by World Bank API.' };
    }
    return {
      ok: true,
      rate: data.rate,
      year: String(data.year || ''),
      source: data.source || 'World Bank Open Data (FP.CPI.TOTL.ZG - India)',
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error fetching World Bank India CPI.',
    };
  }
}

export async function searchAmfiSchemes(query: string): Promise<AmfiSearchResult> {
  const syncedAt = new Date().toISOString();
  const clean = query.trim();
  if (clean.length < 2) {
    return { ok: false, items: [], syncedAt, error: 'Enter at least 2 characters to search AMFI schemes.' };
  }
  try {
    const res = await fetch(`/api/market/mf/search?q=${encodeURIComponent(clean)}`);
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, items: [], syncedAt, error: data?.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      items: Array.isArray(data.items) ? data.items : [],
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      items: [],
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error searching AMFI schemes.',
    };
  }
}

export async function fetchAmfiSchemeNavSeries(
  schemeCode: string,
  options?: { fullHistory?: boolean }
): Promise<AmfiNavFetchResult> {
  const syncedAt = new Date().toISOString();
  const cleanCode = schemeCode.replace(/^AMFI:/i, '').trim();
  if (!/^[0-9]{4,8}$/.test(cleanCode)) {
    return { ok: false, syncedAt, error: 'Invalid AMFI scheme code (expected 4-8 digits).' };
  }
  try {
    const suffix = options?.fullHistory ? '?full=1' : '';
    const res = await fetch(`/api/market/mf/${encodeURIComponent(cleanCode)}${suffix}`);
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, syncedAt, error: data?.error || `HTTP ${res.status}` };
    }
    if (typeof data.latestNav !== 'number' || !Array.isArray(data.points)) {
      return { ok: false, syncedAt, error: 'Unexpected AMFI NAV response payload.' };
    }
    return {
      ok: true,
      result: {
        schemeCode: String(data.schemeCode || cleanCode),
        schemeName: String(data.schemeName || `AMFI ${cleanCode}`),
        fundHouse: String(data.fundHouse || 'AMFI Registered AMC'),
        schemeCategory: String(data.schemeCategory || 'Mutual Fund'),
        latestNav: data.latestNav,
        latestDate: String(data.latestDate || ''),
        points: data.points,
      },
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error fetching AMFI NAV series.',
    };
  }
}

export interface CpiHistoryResult {
  ok: boolean;
  points: CpiHistoryPoint[];
  source: string;
  syncedAt: string;
  error?: string;
}

export interface FxHistoryResult {
  ok: boolean;
  range: FxHistoryRange;
  points: FxHistoryPoint[];
  startDate?: string;
  endDate?: string;
  startRate?: number;
  endRate?: number;
  totalChangePct?: number;
  annualizedInrDepreciationPct?: number;
  totalObservations?: number;
  source: string;
  syncedAt: string;
  error?: string;
}

export interface AuditLogsResult {
  ok: boolean;
  logs: AuditLogEntry[];
  fetchedAt: string;
  error?: string;
}

export async function fetchIndiaCpiHistory(): Promise<CpiHistoryResult> {
  const syncedAt = new Date().toISOString();
  try {
    const res = await fetch('/api/market/cpi/history');
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        points: [],
        source: 'World Bank Open Data (FP.CPI.TOTL.ZG)',
        syncedAt,
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    if (!Array.isArray(data.points) || data.points.length === 0) {
      return {
        ok: false,
        points: [],
        source: 'World Bank Open Data (FP.CPI.TOTL.ZG)',
        syncedAt,
        error: 'No CPI history observations returned.',
      };
    }
    return {
      ok: true,
      points: data.points,
      source: data.source || 'World Bank Open Data (FP.CPI.TOTL.ZG)',
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      points: [],
      source: 'World Bank Open Data (FP.CPI.TOTL.ZG)',
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error fetching India CPI history.',
    };
  }
}

export async function fetchFxHistory(range: FxHistoryRange = '3Y'): Promise<FxHistoryResult> {
  const syncedAt = new Date().toISOString();
  try {
    const res = await fetch(`/api/market/fx/history?range=${encodeURIComponent(range)}`);
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        range,
        points: [],
        source: 'European Central Bank (Frankfurter API)',
        syncedAt,
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    if (!Array.isArray(data.points) || data.points.length < 2) {
      return {
        ok: false,
        range,
        points: [],
        source: 'European Central Bank (Frankfurter API)',
        syncedAt,
        error: 'Insufficient FX history observations returned.',
      };
    }
    return {
      ok: true,
      range,
      points: data.points,
      startDate: data.startDate,
      endDate: data.endDate,
      startRate: data.startRate,
      endRate: data.endRate,
      totalChangePct: data.totalChangePct,
      annualizedInrDepreciationPct: data.annualizedInrDepreciationPct,
      totalObservations: data.totalObservations,
      source: data.source || 'European Central Bank (Frankfurter API)',
      syncedAt,
    };
  } catch (err) {
    return {
      ok: false,
      range,
      points: [],
      source: 'European Central Bank (Frankfurter API)',
      syncedAt,
      error: err instanceof Error ? err.message : 'Network error fetching USD/INR FX history.',
    };
  }
}

export async function fetchAuditLogs(): Promise<AuditLogsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const res = await fetch('/api/audit-logs');
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, logs: [], fetchedAt, error: data?.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      logs: Array.isArray(data.logs) ? data.logs : [],
      fetchedAt,
    };
  } catch (err) {
    return {
      ok: false,
      logs: [],
      fetchedAt,
      error: err instanceof Error ? err.message : 'Network error loading audit logs.',
    };
  }
}

export async function fetchHistoricalFxPair(
  base: string,
  quote: string,
  range: FxHistoryRange = '1Y'
): Promise<{
  ok: boolean;
  base: string;
  quote: string;
  points: Array<{ date: string; rate: number }>;
  source: string;
  error?: string;
}> {
  try {
    const res = await fetch(
      `/api/market/fx/pair?base=${encodeURIComponent(base)}&quote=${encodeURIComponent(quote)}&range=${encodeURIComponent(range)}`
    );
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        base,
        quote,
        points: [],
        source: 'European Central Bank (Frankfurter API)',
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      base: data.base || base,
      quote: data.quote || quote,
      points: Array.isArray(data.points) ? data.points : [],
      source: data.source || 'European Central Bank (Frankfurter API)',
    };
  } catch (err) {
    return {
      ok: false,
      base,
      quote,
      points: [],
      source: 'European Central Bank (Frankfurter API)',
      error: err instanceof Error ? err.message : 'Network error fetching historical FX pair.',
    };
  }
}

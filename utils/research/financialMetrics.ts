import type {
  BenchmarkRecord,
  DrawdownStats,
  FundShareClass,
  FundStrategy,
  FxConversionDiagnostics,
  HistoricalNavSeries,
  ResearchCurrency,
  ResearchWorkspaceState,
  ReturnFrequency,
  StrategyFinancialMetrics,
} from '../../types/research';

export const ANNUALISATION_FACTORS: Record<ReturnFrequency, number> = {
  daily: 252,
  weekly: 52,
  monthly: 12,
  quarterly: 4,
};

export interface DatedValuePoint {
  date: string; // YYYY-MM-DD
  value: number;
}

export function finiteOrNull(val: number | null | undefined): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export function computeElapsedYears(startIso: string, endIso: string): number {
  const s = new Date(`${startIso.slice(0, 10)}T00:00:00Z`).getTime();
  const e = new Date(`${endIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / (1000 * 60 * 60 * 24 * 365.25);
}

/**
 * Sample mean & sample standard deviation (n - 1 denominator).
 */
export function computeSampleMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = values.reduce((acc, v) => acc + v, 0);
  return finiteOrNull(s / values.length);
}

export function computeSampleStdDev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = computeSampleMean(values);
  if (mean === null) return null;
  const sumSq = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  return finiteOrNull(Math.sqrt(sumSq / (values.length - 1)));
}

/**
 * Converts a dated valuation series to a target reporting currency using strictly
 * historical FX observations (never future dates, never spot rate across history).
 *
 * Quotation convention:
 * Each FX row stores { base, quote, rate } meaning 1 base = rate quote.
 * Example: if base='GBP', quote='INR', rate=100 -> 1 GBP = 100 INR -> INR 10,000 / 100 = GBP 100.
 * Handles reciprocal pairs automatically (if base='INR', quote='GBP', rate=0.01 -> INR 10,000 * 0.01 = GBP 100).
 */
export function convertSeriesWithHistoricalFx(params: {
  observations: DatedValuePoint[];
  sourceCurrency: ResearchCurrency;
  targetCurrency: ResearchCurrency;
  fxRates: ResearchWorkspaceState['historicalFx'];
  asOfDate?: string | null;
  maxFxAgeDays?: number;
}): {
  points: DatedValuePoint[];
  status: 'native' | 'converted_historical' | 'unavailable_missing_fx' | 'unavailable_stale_fx';
  note?: string;
  diagnostics: FxConversionDiagnostics;
} {
  const { observations, sourceCurrency, targetCurrency, fxRates, asOfDate = null, maxFxAgeDays = 10 } = params;
  const pairLabel = `${sourceCurrency}→${targetCurrency}`;

  // Double-conversion guard
  if (sourceCurrency === targetCurrency) {
    return {
      points: observations,
      status: 'native',
      diagnostics: {
        nativeCurrency: sourceCurrency,
        reportingCurrency: targetCurrency,
        pairLabel,
        requiredDatesCount: observations.length,
        convertedDatesCount: observations.length,
        missingDatesCount: 0,
        carriedForwardCount: 0,
        oldestCarriedForwardAgeDays: 0,
        earliestFxDate: null,
        latestFxDate: null,
        coveragePct: observations.length > 0 ? 100 : null,
        maxFxAgeDaysUsed: maxFxAgeDays,
        domesticTotalReturnPct:
          observations.length >= 2 && observations[0].value > 0
            ? finiteOrNull((observations[observations.length - 1].value / observations[0].value - 1) * 100)
            : null,
        fxTotalReturnPct: 0,
        interactionReturnPct: 0,
        reportingTotalReturnPct:
          observations.length >= 2 && observations[0].value > 0
            ? finiteOrNull((observations[observations.length - 1].value / observations[0].value - 1) * 100)
            : null,
      },
    };
  }

  // Build sorted multiplier table strictly <= asOfDate (no future FX look-ahead!)
  const multipliers: Array<{ date: string; mult: number }> = [];
  const cutoff = asOfDate ? asOfDate.slice(0, 10) : null;
  for (const row of fxRates) {
    if (!Number.isFinite(row.rate) || row.rate <= 0) continue;
    const rowDate = row.date.slice(0, 10);
    if (cutoff && rowDate > cutoff) continue;
    if (row.base === sourceCurrency && row.quote === targetCurrency) {
      multipliers.push({ date: rowDate, mult: row.rate });
    } else if (row.base === targetCurrency && row.quote === sourceCurrency) {
      multipliers.push({ date: rowDate, mult: 1 / row.rate });
    }
  }
  multipliers.sort((a, b) => a.date.localeCompare(b.date));

  const emptyDiag: FxConversionDiagnostics = {
    nativeCurrency: sourceCurrency,
    reportingCurrency: targetCurrency,
    pairLabel,
    requiredDatesCount: observations.length,
    convertedDatesCount: 0,
    missingDatesCount: observations.length,
    carriedForwardCount: 0,
    oldestCarriedForwardAgeDays: null,
    earliestFxDate: multipliers.length > 0 ? multipliers[0].date : null,
    latestFxDate: multipliers.length > 0 ? multipliers[multipliers.length - 1].date : null,
    coveragePct: observations.length > 0 ? 0 : null,
    maxFxAgeDaysUsed: maxFxAgeDays,
    domesticTotalReturnPct:
      observations.length >= 2 && observations[0].value > 0
        ? finiteOrNull((observations[observations.length - 1].value / observations[0].value - 1) * 100)
        : null,
    fxTotalReturnPct: null,
    interactionReturnPct: null,
    reportingTotalReturnPct: null,
  };

  if (multipliers.length === 0) {
    return {
      points: [],
      status: 'unavailable_missing_fx',
      note: `Historical ${targetCurrency}/${sourceCurrency} exchange rates are unavailable for the selected period.`,
      diagnostics: emptyDiag,
    };
  }

  const converted: DatedValuePoint[] = [];
  const usedMults: number[] = [];
  const matchedNative: DatedValuePoint[] = [];
  let fxIdx = 0;
  let staleDropped = 0;
  let missingBeforeStart = 0;
  let carriedForwardCount = 0;
  let oldestCarriedAge = 0;

  for (const pt of observations) {
    const ptDate = pt.date.slice(0, 10);
    // Advance pointer strictly up to ptDate (NO future FX look-ahead!)
    while (fxIdx + 1 < multipliers.length && multipliers[fxIdx + 1].date <= ptDate) {
      fxIdx++;
    }
    const candidate = multipliers[fxIdx];
    if (!candidate || candidate.date > ptDate) {
      missingBeforeStart++;
      continue;
    }
    const ageMs =
      new Date(`${ptDate}T00:00:00Z`).getTime() -
      new Date(`${candidate.date}T00:00:00Z`).getTime();
    const ageDays = Math.round(ageMs / 86400000);
    if (ageDays > maxFxAgeDays) {
      staleDropped++;
      continue;
    }
    if (ageDays > 0) {
      carriedForwardCount++;
      if (ageDays > oldestCarriedAge) oldestCarriedAge = ageDays;
    }
    converted.push({ date: ptDate, value: pt.value * candidate.mult });
    usedMults.push(candidate.mult);
    matchedNative.push(pt);
  }

  if (converted.length === 0) {
    return {
      points: [],
      status: 'unavailable_stale_fx',
      note: `Available ${sourceCurrency}→${targetCurrency} FX rates were stale (>${maxFxAgeDays}d) or later than NAV observation dates.`,
      diagnostics: {
        ...emptyDiag,
        missingDatesCount: missingBeforeStart + staleDropped,
      },
    };
  }

  let domesticTotalReturnPct: number | null = emptyDiag.domesticTotalReturnPct;
  let fxTotalReturnPct: number | null = null;
  let interactionReturnPct: number | null = null;
  let reportingTotalReturnPct: number | null = null;

  if (matchedNative.length >= 2 && matchedNative[0].value > 0 && usedMults[0] > 0) {
    const dRet = matchedNative[matchedNative.length - 1].value / matchedNative[0].value - 1;
    const fxRet = usedMults[usedMults.length - 1] / usedMults[0] - 1;
    const inter = dRet * fxRet;
    const repRet = converted[converted.length - 1].value / converted[0].value - 1;
    domesticTotalReturnPct = finiteOrNull(dRet * 100);
    fxTotalReturnPct = finiteOrNull(fxRet * 100);
    interactionReturnPct = finiteOrNull(inter * 100);
    reportingTotalReturnPct = finiteOrNull(repRet * 100);
  }

  const coveragePct =
    observations.length > 0 ? finiteOrNull((converted.length / observations.length) * 100) : null;

  return {
    points: converted,
    status: 'converted_historical',
    note:
      staleDropped > 0 || missingBeforeStart > 0
        ? `Converted using historical FX (${staleDropped} stale, ${missingBeforeStart} pre-FX skipped; max gap ${maxFxAgeDays}d).`
        : `Converted using historical ${sourceCurrency}→${targetCurrency} FX (no look-ahead).`,
    diagnostics: {
      nativeCurrency: sourceCurrency,
      reportingCurrency: targetCurrency,
      pairLabel,
      requiredDatesCount: observations.length,
      convertedDatesCount: converted.length,
      missingDatesCount: observations.length - converted.length,
      carriedForwardCount,
      oldestCarriedForwardAgeDays: carriedForwardCount > 0 ? oldestCarriedAge : 0,
      earliestFxDate: multipliers[0].date,
      latestFxDate: multipliers[multipliers.length - 1].date,
      coveragePct,
      maxFxAgeDaysUsed: maxFxAgeDays,
      domesticTotalReturnPct,
      fxTotalReturnPct,
      interactionReturnPct,
      reportingTotalReturnPct,
    },
  };
}

/**
 * Downsamples daily observations to month-end / quarter-end / week-end strictly using
 * real observed valuations (never synthesising missing months).
 */
export function resampleSeries(
  observations: DatedValuePoint[],
  frequency: ReturnFrequency
): DatedValuePoint[] {
  const sorted = [...observations]
    .filter((o) => Number.isFinite(o.value) && o.value > 0 && /^\d{4}-\d{2}-\d{2}/.test(o.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Deduplicate identical dates keeping latest entry
  const dedupedMap = new Map<string, number>();
  for (const pt of sorted) {
    dedupedMap.set(pt.date.slice(0, 10), pt.value);
  }
  const deduped = Array.from(dedupedMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));

  if (frequency === 'daily') return deduped;

  const buckets = new Map<string, DatedValuePoint>();
  for (const pt of deduped) {
    const [y, m, d] = pt.date.split('-').map(Number);
    let key = pt.date;
    if (frequency === 'monthly') {
      key = `${y}-${String(m).padStart(2, '0')}`;
    } else if (frequency === 'quarterly') {
      const q = Math.floor((m - 1) / 3) + 1;
      key = `${y}-Q${q}`;
    } else if (frequency === 'weekly') {
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayNum = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((dt.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      key = `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }
    buckets.set(key, pt);
  }
  return Array.from(buckets.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function computePeriodicReturns(series: DatedValuePoint[]): Array<{ date: string; ret: number }> {
  const out: Array<{ date: string; ret: number }> = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1].value;
    const curr = series[i].value;
    if (prev > 0 && Number.isFinite(curr) && curr >= 0) {
      out.push({ date: series[i].date, ret: curr / prev - 1 });
    }
  }
  return out;
}

/**
 * Exact maximum drawdown, peak, trough, recovery, and time underwater.
 * Returns signed negative maxDrawdownPct (e.g. -25.0) AND positive magnitude (25.0).
 */
export function computeDrawdownStats(series: DatedValuePoint[]): DrawdownStats {
  if (series.length < 2) {
    return {
      maxDrawdownPct: null,
      maxDrawdownMagnitudePct: null,
      currentDrawdownPct: null,
      avgDrawdownPct: null,
      peakDate: null,
      peakValue: null,
      troughDate: null,
      troughValue: null,
      recoveryDate: null,
      maxRecoveryDays: null,
      timeUnderwaterDays: null,
      isUnrecovered: false,
    };
  }

  let runningPeak = series[0].value;
  let runningPeakDate = series[0].date;

  let maxDd = 0; // negative
  let bestPeakDate = series[0].date;
  let bestPeakVal = series[0].value;
  let bestTroughDate = series[0].date;
  let bestTroughVal = series[0].value;
  let recoveryDate: string | null = null;
  let peakIdxOfMax = 0;
  let troughIdxOfMax = 0;

  let ddSum = 0;
  let maxUnderwaterDays = 0;
  let currentUnderwaterStart: string | null = null;

  for (let i = 0; i < series.length; i++) {
    const pt = series[i];
    if (pt.value >= runningPeak) {
      if (currentUnderwaterStart) {
        const uwDays = Math.round(
          (new Date(`${pt.date}T00:00:00Z`).getTime() -
            new Date(`${currentUnderwaterStart}T00:00:00Z`).getTime()) /
            86400000
        );
        if (uwDays > maxUnderwaterDays) maxUnderwaterDays = uwDays;
        currentUnderwaterStart = null;
      }
      runningPeak = pt.value;
      runningPeakDate = pt.date;
    } else if (!currentUnderwaterStart) {
      currentUnderwaterStart = runningPeakDate;
    }

    const dd = pt.value / runningPeak - 1;
    ddSum += dd;
    if (dd < maxDd) {
      maxDd = dd;
      bestPeakDate = runningPeakDate;
      bestPeakVal = runningPeak;
      bestTroughDate = pt.date;
      bestTroughVal = pt.value;
      troughIdxOfMax = i;
      peakIdxOfMax = series.findIndex((p) => p.date === runningPeakDate);
    }
  }

  // Locate recovery date strictly after trough
  if (maxDd < 0) {
    for (let i = troughIdxOfMax + 1; i < series.length; i++) {
      if (series[i].value >= bestPeakVal) {
        recoveryDate = series[i].date;
        break;
      }
    }
  } else {
    recoveryDate = series[0].date;
  }

  const endDate = series[series.length - 1].date;
  const maxRecoveryDays =
    maxDd < 0
      ? Math.round(
          (new Date(`${recoveryDate || endDate}T00:00:00Z`).getTime() -
            new Date(`${bestPeakDate}T00:00:00Z`).getTime()) /
            86400000
        )
      : 0;

  if (currentUnderwaterStart) {
    const uwDays = Math.round(
      (new Date(`${endDate}T00:00:00Z`).getTime() -
        new Date(`${currentUnderwaterStart}T00:00:00Z`).getTime()) /
        86400000
    );
    if (uwDays > maxUnderwaterDays) maxUnderwaterDays = uwDays;
  }

  const currentDd = (series[series.length - 1].value / runningPeak - 1) * 100;
  const avgDd = (ddSum / series.length) * 100;

  void peakIdxOfMax;

  return {
    maxDrawdownPct: finiteOrNull(maxDd * 100),
    maxDrawdownMagnitudePct: finiteOrNull(Math.abs(maxDd * 100)),
    currentDrawdownPct: finiteOrNull(currentDd),
    avgDrawdownPct: finiteOrNull(avgDd),
    peakDate: bestPeakDate,
    peakValue: bestPeakVal,
    troughDate: bestTroughDate,
    troughValue: bestTroughVal,
    recoveryDate: maxDd < 0 ? recoveryDate : series[0].date,
    maxRecoveryDays,
    timeUnderwaterDays: maxUnderwaterDays,
    isUnrecovered: maxDd < 0 && recoveryDate === null,
  };
}

/**
 * Exact CAGR from value pair and elapsed years (never extrapolates invalid dates).
 */
export function computeExactCagrPct(
  startValue: number,
  endValue: number,
  elapsedYears: number
): number | null {
  if (!Number.isFinite(startValue) || !Number.isFinite(endValue) || startValue <= 0 || endValue < 0) {
    return null;
  }
  if (!Number.isFinite(elapsedYears) || elapsedYears <= 0) return null;
  return finiteOrNull((Math.pow(endValue / startValue, 1 / elapsedYears) - 1) * 100);
}

/**
 * Date-aligned paired return series between fund and benchmark.
 * Never truncates two series independently by length!
 */
export function alignReturnPairsByDate(
  fundReturns: Array<{ date: string; ret: number }>,
  benchReturns: Array<{ date: string; ret: number }>
): Array<{ date: string; fundRet: number; benchRet: number }> {
  const benchMap = new Map<string, number>();
  for (const b of benchReturns) benchMap.set(b.date, b.ret);
  const pairs: Array<{ date: string; fundRet: number; benchRet: number }> = [];
  for (const f of fundReturns) {
    const br = benchMap.get(f.date);
    if (br !== undefined && Number.isFinite(br) && Number.isFinite(f.ret)) {
      pairs.push({ date: f.date, fundRet: f.ret, benchRet: br });
    }
  }
  return pairs;
}

function getValueAtOrBefore(series: DatedValuePoint[], targetIso: string, maxLagDays = 15): DatedValuePoint | null {
  let candidate: DatedValuePoint | null = null;
  for (const pt of series) {
    if (pt.date <= targetIso) candidate = pt;
    else break;
  }
  if (!candidate) return null;
  const lag =
    (new Date(`${targetIso}T00:00:00Z`).getTime() -
      new Date(`${candidate.date}T00:00:00Z`).getTime()) /
    86400000;
  return lag <= maxLagDays ? candidate : null;
}

function computeTrailingReturn(
  dailySeries: DatedValuePoint[],
  monthsBack: number,
  annualise: boolean
): number | null {
  if (dailySeries.length < 2) return null;
  const endPt = dailySeries[dailySeries.length - 1];
  const target = new Date(`${endPt.date}T00:00:00Z`);
  target.setUTCMonth(target.getUTCMonth() - monthsBack);
  const targetIso = target.toISOString().slice(0, 10);
  if (dailySeries[0].date > targetIso) return null; // Insufficient trailing history!
  // Also validate elapsed monthly anchors (e.g. 5Y requires 61 monthly points = 60 full intervals)
  const monthlyAnchors = resampleSeries(dailySeries, 'monthly');
  if (monthlyAnchors.length < monthsBack + 1 && dailySeries.length <= monthsBack + 1) {
    return null;
  }
  const startPt = getValueAtOrBefore(dailySeries, targetIso, 20);
  if (!startPt || startPt.value <= 0) return null;
  if (!annualise) {
    return finiteOrNull((endPt.value / startPt.value - 1) * 100);
  }
  const years = computeElapsedYears(startPt.date, endPt.date);
  return computeExactCagrPct(startPt.value, endPt.value, years);
}

function computeQuantile(sortedAsc: number[], q: number): number | null {
  if (sortedAsc.length === 0) return null;
  const pos = (sortedAsc.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sortedAsc[base + 1] !== undefined) {
    return sortedAsc[base] + rest * (sortedAsc[base + 1] - sortedAsc[base]);
  }
  return sortedAsc[base];
}

function emptyMetrics(
  strategyId: string,
  shareClass: FundShareClass | undefined,
  reportingCurrency: ResearchCurrency,
  frequency: ReturnFrequency,
  fxStatus: StrategyFinancialMetrics['fxStatus'],
  fxNote?: string
): StrategyFinancialMetrics {
  return {
    strategyId,
    shareClassId: shareClass?.shareClassId || null,
    shareClassName: shareClass?.shareClassName || null,
    currency: shareClass?.shareClassCurrency || null,
    reportingCurrency,
    fxApplied: false,
    fxStatus,
    fxNote,
    isPriceOnlyNav: true,
    observationCount: 0,
    startDate: null,
    endDate: null,
    elapsedYears: null,
    frequency,
    return1M: null,
    return3M: null,
    return6M: null,
    returnYtd: null,
    return1Y: null,
    cagr3Y: null,
    cagr5Y: null,
    cagr10Y: null,
    cagrSinceInception: null,
    cumulativeReturnPct: null,
    calendarYearReturns: {},
    rolling1YWindows: 0,
    rolling3YWindows: 0,
    rolling5YWindows: 0,
    bestRolling1Y: null,
    worstRolling1Y: null,
    medianRolling1Y: null,
    pctPositiveMonths: null,
    pctPositiveYears: null,
    annualisedVolatilityPct: null,
    downsideDeviationPct: null,
    semiVariance: null,
    drawdown: computeDrawdownStats([]),
    var95Pct: null,
    var99Pct: null,
    cvar95Pct: null,
    cvar99Pct: null,
    skewness: null,
    excessKurtosis: null,
    worstMonthPct: null,
    worstQuarterPct: null,
    worstCalendarYearPct: null,
    benchmarkId: null,
    pairedObservationCount: 0,
    beta: null,
    correlation: null,
    trackingErrorPct: null,
    informationRatio: null,
    jensensAlphaPct: null,
    avgExcessReturnPct: null,
    benchmarkOutperfFreqPct: null,
    upsideCapturePct: null,
    downsideCapturePct: null,
    captureSpreadPct: null,
    sharpeRatio: null,
    sortinoRatio: null,
    calmarRatio: null,
    treynorRatio: null,
    mSquaredPct: null,
    omegaRatio: null,
    riskFreeRatePctUsed: null,
    unavailableReasons: {},
  };
}

/**
 * Deterministic institutional financial metrics calculator for a single strategy & representative share class.
 * Never deducts OCF from net NAV returns twice; never silently assumes 0% risk-free rate.
 */
export function computeStrategyMetrics(params: {
  strategy: FundStrategy;
  shareClass?: FundShareClass;
  navSeries?: HistoricalNavSeries;
  reportingCurrency: ResearchCurrency;
  fxRates: ResearchWorkspaceState['historicalFx'];
  benchmark?: BenchmarkRecord;
  frequency?: ReturnFrequency;
  riskFreeRatePct?: number | null;
  asOfDate?: string | null;
  maxFxAgeDays?: number;
}): StrategyFinancialMetrics {
  const {
    strategy,
    shareClass,
    navSeries,
    reportingCurrency,
    fxRates,
    benchmark,
    frequency = 'monthly',
    riskFreeRatePct = null,
    asOfDate = null,
    maxFxAgeDays = 10,
  } = params;

  const rawObs: DatedValuePoint[] = (navSeries?.observations || [])
    .filter((o) => (!asOfDate || o.date.slice(0, 10) <= asOfDate.slice(0, 10)) && o.nav > 0 && Number.isFinite(o.nav))
    .map((o) => ({ date: o.date.slice(0, 10), value: o.nav }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (rawObs.length === 0 || !shareClass) {
    const rawScCcy = shareClass?.shareClassCurrency as string | undefined;
    const normScCcy = rawScCcy === 'GBX' ? 'GBP' : rawScCcy;
    const emptyFxStatus: StrategyFinancialMetrics['fxStatus'] =
      shareClass && normScCcy !== reportingCurrency
        ? 'unavailable_missing_fx'
        : 'native';
    const emptyNote =
      emptyFxStatus === 'unavailable_missing_fx'
        ? `No NAV series loaded; foreign-currency series (${shareClass?.shareClassCurrency}→${reportingCurrency}) cannot be marked native.`
        : 'No NAV series loaded.';
    return emptyMetrics(strategy.strategyId, shareClass, reportingCurrency, frequency, emptyFxStatus, emptyNote);
  }

  const rawCurrency = navSeries?.currency || shareClass.shareClassCurrency;
  const normalizedCurrency: ResearchCurrency =
    rawCurrency === 'GBX' ? 'GBP' : rawCurrency;
  const normalizedObs: DatedValuePoint[] =
    rawCurrency === 'GBX'
      ? rawObs.map((pt) => ({ date: pt.date, value: pt.value / 100 }))
      : rawObs;

  const fxConv = convertSeriesWithHistoricalFx({
    observations: normalizedObs,
    sourceCurrency: normalizedCurrency,
    targetCurrency: reportingCurrency,
    fxRates,
    asOfDate,
    maxFxAgeDays,
  });

  // Compute native currency summary strictly for transparent dual-display
  const nativeStart = normalizedObs[0].date;
  const nativeEnd = normalizedObs[normalizedObs.length - 1].date;
  const nativeElapsedYears = computeElapsedYears(nativeStart, nativeEnd);
  const nativeMonthly = resampleSeries(normalizedObs, 'monthly');
  const nativeMonthlyRets = computePeriodicReturns(nativeMonthly).map((r) => r.ret);
  const nativeVolStd = computeSampleStdDev(nativeMonthlyRets);
  const nativeDrawdown = computeDrawdownStats(normalizedObs);
  const nativeSummary = {
    nativeCumulativeReturnPct:
      normalizedObs.length >= 2
        ? finiteOrNull((normalizedObs[normalizedObs.length - 1].value / normalizedObs[0].value - 1) * 100)
        : null,
    nativeReturn1Y: computeTrailingReturn(normalizedObs, 12, false),
    nativeCagr3Y: computeTrailingReturn(normalizedObs, 36, true),
    nativeCagr5Y: computeTrailingReturn(normalizedObs, 60, true),
    nativeAnnualisedVolatilityPct:
      nativeVolStd !== null ? finiteOrNull(nativeVolStd * Math.sqrt(12) * 100) : null,
    nativeMaxDrawdownPct: nativeDrawdown.maxDrawdownPct,
  };

  // DEFECT 1 FIX: NEVER silently substitute native INR series into GBP reporting metrics!
  if (fxConv.status === 'unavailable_missing_fx' || fxConv.status === 'unavailable_stale_fx') {
    const empty = emptyMetrics(
      strategy.strategyId,
      shareClass,
      reportingCurrency,
      frequency,
      fxConv.status,
      fxConv.note
    );
    return {
      ...empty,
      currency: normalizedCurrency,
      fxDiagnostics: fxConv.diagnostics,
      ...nativeSummary,
      isPriceOnlyNav: navSeries?.isPriceOnly ?? true,
      observationCount: normalizedObs.length,
      startDate: nativeStart,
      endDate: nativeEnd,
      elapsedYears: finiteOrNull(nativeElapsedYears),
      unavailableReasons: {
        currencyConversion: fxConv.note || `Historical ${normalizedCurrency}→${reportingCurrency} FX unavailable.`,
        return1Y: `Unavailable in ${reportingCurrency} — missing historical FX.`,
        cagr3Y: `Unavailable in ${reportingCurrency} — missing historical FX.`,
        cagr5Y: `Unavailable in ${reportingCurrency} — missing historical FX.`,
        volatility: `Unavailable in ${reportingCurrency} — missing historical FX.`,
        drawdown: `Unavailable in ${reportingCurrency} — missing historical FX.`,
      },
    };
  }

  const effectiveSeries = fxConv.points;
  const fxApplied = fxConv.status === 'converted_historical';

  const periodicSeries = resampleSeries(effectiveSeries, frequency);
  const monthlySeries = resampleSeries(effectiveSeries, 'monthly');
  const quarterlySeries = resampleSeries(effectiveSeries, 'quarterly');
  const periodicReturns = computePeriodicReturns(periodicSeries);
  const monthlyReturns = computePeriodicReturns(monthlySeries);
  const quarterlyReturns = computePeriodicReturns(quarterlySeries);
  const retVals = periodicReturns.map((r) => r.ret);
  const annFactor = ANNUALISATION_FACTORS[frequency];

  const startDate = effectiveSeries[0].date;
  const endDate = effectiveSeries[effectiveSeries.length - 1].date;
  const elapsedYears = computeElapsedYears(startDate, endDate);
  const cumulativeReturnPct = finiteOrNull((effectiveSeries[effectiveSeries.length - 1].value / effectiveSeries[0].value - 1) * 100);
  const cagrSinceInception = elapsedYears >= 1 ? computeExactCagrPct(effectiveSeries[0].value, effectiveSeries[effectiveSeries.length - 1].value, elapsedYears) : null;

  // Calendar year returns
  const calendarYearReturns: Record<string, number> = {};
  const byYear = new Map<string, DatedValuePoint[]>();
  for (const pt of effectiveSeries) {
    const y = pt.date.slice(0, 4);
    const list = byYear.get(y) || [];
    list.push(pt);
    byYear.set(y, list);
  }
  const yearsSorted = Array.from(byYear.keys()).sort();
  for (let i = 0; i < yearsSorted.length; i++) {
    const yr = yearsSorted[i];
    const pts = byYear.get(yr)!;
    const prevYr = String(Number(yr) - 1);
    const prevPts = byYear.get(prevYr);
    const startPt = prevPts ? prevPts[prevPts.length - 1] : pts[0];
    const endPt = pts[pts.length - 1];
    if (startPt && endPt && startPt.date !== endPt.date && startPt.value > 0) {
      const r = (endPt.value / startPt.value - 1) * 100;
      if (Number.isFinite(r)) calendarYearReturns[yr] = r;
    }
  }

  // YTD anchored to previous calendar year-end
  const endYear = endDate.slice(0, 4);
  const prevYearPts = byYear.get(String(Number(endYear) - 1));
  const returnYtd =
    prevYearPts && prevYearPts.length > 0
      ? finiteOrNull((effectiveSeries[effectiveSeries.length - 1].value / prevYearPts[prevYearPts.length - 1].value - 1) * 100)
      : null;

  // Trailing rolling returns strictly by elapsed months
  const rolling1Ys: number[] = [];
  let rolling3YWindows = 0;
  let rolling5YWindows = 0;
  for (let i = 12; i < monthlySeries.length; i++) {
    const start = monthlySeries[i - 12];
    const end = monthlySeries[i];
    const yrs = computeElapsedYears(start.date, end.date);
    if (yrs >= 0.9 && yrs <= 1.15 && start.value > 0) {
      rolling1Ys.push((end.value / start.value - 1) * 100);
    }
  }
  for (let i = 36; i < monthlySeries.length; i++) {
    const yrs = computeElapsedYears(monthlySeries[i - 36].date, monthlySeries[i].date);
    if (yrs >= 2.85 && yrs <= 3.15) rolling3YWindows++;
  }
  for (let i = 60; i < monthlySeries.length; i++) {
    const yrs = computeElapsedYears(monthlySeries[i - 60].date, monthlySeries[i].date);
    if (yrs >= 4.85 && yrs <= 5.15) rolling5YWindows++;
  }
  const rolling1YSorted = [...rolling1Ys].sort((a, b) => a - b);

  // Risk metrics
  const meanRet = computeSampleMean(retVals);
  const stdRet = computeSampleStdDev(retVals);
  const annualisedVolatilityPct = stdRet !== null ? finiteOrNull(stdRet * Math.sqrt(annFactor) * 100) : null;

  const rfAnnual = riskFreeRatePct !== null && Number.isFinite(riskFreeRatePct) ? riskFreeRatePct / 100 : null;
  const rfPeriodic = rfAnnual !== null ? Math.pow(1 + rfAnnual, 1 / annFactor) - 1 : null;
  const marPeriodic = rfPeriodic ?? 0;

  // Downside deviation using all observations (target-shortfall convention)
  let downsideDeviationPct: number | null = null;
  let semiVariance: number | null = null;
  if (retVals.length >= 2) {
    const sumSqDown = retVals.reduce((acc, r) => acc + Math.min(0, r - marPeriodic) ** 2, 0);
    semiVariance = finiteOrNull(sumSqDown / retVals.length);
    if (semiVariance !== null) {
      downsideDeviationPct = finiteOrNull(Math.sqrt(semiVariance) * Math.sqrt(annFactor) * 100);
    }
  }

  // VaR / CVaR (minimum 20 obs for 95%, 60 obs for 99%)
  const retAsc = [...retVals].sort((a, b) => a - b);
  let var95Pct: number | null = null;
  let cvar95Pct: number | null = null;
  let var99Pct: number | null = null;
  let cvar99Pct: number | null = null;
  if (retAsc.length >= 20) {
    const q05 = computeQuantile(retAsc, 0.05);
    if (q05 !== null) {
      var95Pct = finiteOrNull(q05 * 100);
      const tail = retAsc.filter((v) => v <= q05);
      const tm = computeSampleMean(tail);
      cvar95Pct = tm !== null ? finiteOrNull(tm * 100) : null;
    }
  }
  if (retAsc.length >= 60) {
    const q01 = computeQuantile(retAsc, 0.01);
    if (q01 !== null) {
      var99Pct = finiteOrNull(q01 * 100);
      const tail = retAsc.filter((v) => v <= q01);
      const tm = computeSampleMean(tail);
      cvar99Pct = tm !== null ? finiteOrNull(tm * 100) : null;
    }
  }

  // Higher moments (skewness, excess kurtosis)
  let skewness: number | null = null;
  let excessKurtosis: number | null = null;
  if (retVals.length >= 4 && meanRet !== null && stdRet !== null && stdRet > 0) {
    const n = retVals.length;
    const m3 = retVals.reduce((acc, r) => acc + ((r - meanRet) / stdRet) ** 3, 0) / n;
    const m4 = retVals.reduce((acc, r) => acc + ((r - meanRet) / stdRet) ** 4, 0) / n;
    skewness = finiteOrNull(m3);
    excessKurtosis = finiteOrNull(m4 - 3);
  }

  const drawdown = computeDrawdownStats(effectiveSeries);
  const unavailableReasons: Record<string, string> = {};

  // Risk-adjusted metrics (strictly N/A if risk-free rate missing!)
  let sharpeRatio: number | null = null;
  let sortinoRatio: number | null = null;
  if (rfPeriodic === null) {
    unavailableReasons.sharpeRatio = 'Risk-free rate is unavailable (never silently assumed zero).';
    unavailableReasons.sortinoRatio = 'Risk-free rate is unavailable (never silently assumed zero).';
    unavailableReasons.treynorRatio = 'Risk-free rate is unavailable.';
    unavailableReasons.jensensAlphaPct = 'Risk-free rate is unavailable.';
    unavailableReasons.omegaRatio = 'Risk-free rate / MAR is unavailable (never silently assumed zero).';
    if (downsideDeviationPct !== null) {
      unavailableReasons.downsideDeviationPct =
        'Uses 0.00% absolute-loss threshold (MAR) because risk-free rate is unset.';
    }
  } else if (retVals.length >= 6 && stdRet !== null && stdRet > 0) {
    const excessRets = retVals.map((r) => r - rfPeriodic);
    const meanEx = computeSampleMean(excessRets);
    const stdEx = computeSampleStdDev(excessRets);
    if (meanEx !== null && stdEx !== null && stdEx > 0) {
      sharpeRatio = finiteOrNull((meanEx / stdEx) * Math.sqrt(annFactor));
    }
    if (meanEx !== null && downsideDeviationPct !== null && downsideDeviationPct > 0) {
      sortinoRatio = finiteOrNull((meanEx * annFactor) / (downsideDeviationPct / 100));
    }
  }

  const calmarRatio =
    cagrSinceInception !== null && drawdown.maxDrawdownMagnitudePct !== null && drawdown.maxDrawdownMagnitudePct > 0
      ? finiteOrNull(cagrSinceInception / drawdown.maxDrawdownMagnitudePct)
      : null;

  // Omega ratio (strictly gated on explicit risk-free rate / MAR; never silently assumed 0%)
  let omegaRatio: number | null = null;
  if (rfPeriodic !== null && retVals.length >= 6) {
    const gains = retVals.reduce((acc, r) => acc + Math.max(0, r - rfPeriodic), 0);
    const losses = retVals.reduce((acc, r) => acc + Math.max(0, rfPeriodic - r), 0);
    omegaRatio = losses > 0 ? finiteOrNull(gains / losses) : null;
  }

  // Benchmark-relative metrics (strictly date-aligned!)
  let pairedObservationCount = 0;
  let beta: number | null = null;
  let correlation: number | null = null;
  let trackingErrorPct: number | null = null;
  let informationRatio: number | null = null;
  let jensensAlphaPct: number | null = null;
  let avgExcessReturnPct: number | null = null;
  let benchmarkOutperfFreqPct: number | null = null;
  let upsideCapturePct: number | null = null;
  let downsideCapturePct: number | null = null;
  let captureSpreadPct: number | null = null;
  let treynorRatio: number | null = null;
  let mSquaredPct: number | null = null;

  if (benchmark && benchmark.observations.length > 1) {
    const benchRawCcy = benchmark.currency as string;
    const benchNormCcy: ResearchCurrency = benchRawCcy === 'GBX' ? 'GBP' : benchmark.currency;
    const benchObsNormalized: DatedValuePoint[] = benchmark.observations
      .filter((o) => (!asOfDate || o.date.slice(0, 10) <= asOfDate.slice(0, 10)) && o.value > 0 && Number.isFinite(o.value))
      .map((o) => ({
        date: o.date.slice(0, 10),
        value: benchRawCcy === 'GBX' ? o.value / 100 : o.value,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const benchFxConv = convertSeriesWithHistoricalFx({
      observations: benchObsNormalized,
      sourceCurrency: benchNormCcy,
      targetCurrency: reportingCurrency,
      fxRates,
      asOfDate,
      maxFxAgeDays,
    });

    if (benchFxConv.status === 'unavailable_missing_fx' || benchFxConv.status === 'unavailable_stale_fx') {
      unavailableReasons.benchmark =
        benchFxConv.note ||
        `Benchmark currency (${benchNormCcy}→${reportingCurrency}) cannot be converted due to missing or stale historical FX.`;
    } else if (benchFxConv.points.length > 1) {
      const benchPeriodic = resampleSeries(benchFxConv.points, frequency);
      const benchReturns = computePeriodicReturns(benchPeriodic);
      const pairs = alignReturnPairsByDate(periodicReturns, benchReturns);
      pairedObservationCount = pairs.length;

      if (pairs.length >= 6) {
        const fR = pairs.map((p) => p.fundRet);
        const bR = pairs.map((p) => p.benchRet);
        const activeR = pairs.map((p) => p.fundRet - p.benchRet);
        const meanF = computeSampleMean(fR)!;
        const meanB = computeSampleMean(bR)!;
        const meanA = computeSampleMean(activeR)!;
        const stdF = computeSampleStdDev(fR);
        const stdB = computeSampleStdDev(bR);
        const stdA = computeSampleStdDev(activeR);

        const ZERO_EPS = 1e-12;
        avgExcessReturnPct = Math.abs(meanA) <= ZERO_EPS ? 0 : finiteOrNull(meanA * annFactor * 100);
        benchmarkOutperfFreqPct = finiteOrNull(
          (activeR.filter((v) => v > ZERO_EPS).length / activeR.length) * 100
        );

        if (stdA !== null) {
          if (stdA <= ZERO_EPS) {
            trackingErrorPct = 0;
            informationRatio = null;
          } else {
            trackingErrorPct = finiteOrNull(stdA * Math.sqrt(annFactor) * 100);
            informationRatio = finiteOrNull((meanA / stdA) * Math.sqrt(annFactor));
          }
        }

        const cov =
          pairs.reduce((acc, p) => acc + (p.fundRet - meanF) * (p.benchRet - meanB), 0) /
          (pairs.length - 1);
        const varB = stdB !== null ? stdB ** 2 : 0;

        if (varB > ZERO_EPS) {
          beta = finiteOrNull(cov / varB);
          if (stdF !== null && stdF > ZERO_EPS && stdB !== null && stdB > ZERO_EPS) {
            correlation = finiteOrNull(cov / (stdF * stdB));
          }
        } else {
          unavailableReasons.beta = 'Benchmark variance is zero.';
        }

      if (rfPeriodic !== null && beta !== null) {
        const excessF = meanF - rfPeriodic;
        const excessB = meanB - rfPeriodic;
        jensensAlphaPct = finiteOrNull((excessF - beta * excessB) * annFactor * 100);
        if (beta !== 0) {
          treynorRatio = finiteOrNull((excessF * annFactor * 100) / beta);
        }
        if (sharpeRatio !== null && stdB !== null && stdB > 0) {
          mSquaredPct = finiteOrNull((rfAnnual! + sharpeRatio * stdB * Math.sqrt(annFactor)) * 100);
        }
      }

      // Upside / Downside capture
      const upPairs = pairs.filter((p) => p.benchRet > 0);
      const downPairs = pairs.filter((p) => p.benchRet < 0);
      if (upPairs.length > 0) {
        const upB = computeSampleMean(upPairs.map((p) => p.benchRet))!;
        const upF = computeSampleMean(upPairs.map((p) => p.fundRet))!;
        if (upB !== 0) upsideCapturePct = finiteOrNull((upF / upB) * 100);
      }
      if (downPairs.length > 0) {
        const dnB = computeSampleMean(downPairs.map((p) => p.benchRet))!;
        const dnF = computeSampleMean(downPairs.map((p) => p.fundRet))!;
        if (dnB !== 0) downsideCapturePct = finiteOrNull((dnF / dnB) * 100);
      }
      if (upsideCapturePct !== null && downsideCapturePct !== null) {
        captureSpreadPct = finiteOrNull(upsideCapturePct - downsideCapturePct);
      }
      } else {
        unavailableReasons.benchmark = 'Fewer than 6 date-aligned benchmark return pairs.';
      }
    } else {
      unavailableReasons.benchmark = 'Benchmark has fewer than 2 valid FX-converted observations.';
    }
  } else {
    unavailableReasons.benchmark = 'No benchmark series selected.';
  }

  const return1M = computeTrailingReturn(effectiveSeries, 1, false);
  const return3M = computeTrailingReturn(effectiveSeries, 3, false);
  const return6M = computeTrailingReturn(effectiveSeries, 6, false);
  const return1Y = computeTrailingReturn(effectiveSeries, 12, false);
  const cagr3Y = computeTrailingReturn(effectiveSeries, 36, true);
  const cagr5Y = computeTrailingReturn(effectiveSeries, 60, true);
  const cagr10Y = computeTrailingReturn(effectiveSeries, 120, true);

  if (cagr3Y === null) unavailableReasons.cagr3Y = 'Less than 3 full years of NAV history.';
  if (cagr5Y === null) unavailableReasons.cagr5Y = 'Less than 5 full years of NAV history.';
  if (cagr10Y === null) unavailableReasons.cagr10Y = 'Less than 10 full years of NAV history.';

  const calYearVals = Object.values(calendarYearReturns);
  const mRetVals = monthlyReturns.map((r) => r.ret * 100);
  const qRetVals = quarterlyReturns.map((r) => r.ret * 100);

  return {
    strategyId: strategy.strategyId,
    shareClassId: shareClass.shareClassId,
    shareClassName: shareClass.shareClassName,
    currency: normalizedCurrency,
    reportingCurrency,
    fxApplied,
    fxStatus: fxConv.status,
    fxNote: fxConv.note,
    fxDiagnostics: fxConv.diagnostics,
    ...nativeSummary,
    isPriceOnlyNav: navSeries?.isPriceOnly ?? true,
    observationCount: effectiveSeries.length,
    startDate,
    endDate,
    elapsedYears: finiteOrNull(elapsedYears),
    frequency,
    return1M,
    return3M,
    return6M,
    returnYtd,
    return1Y,
    cagr3Y,
    cagr5Y,
    cagr10Y,
    cagrSinceInception,
    cumulativeReturnPct,
    calendarYearReturns,
    rolling1YWindows: rolling1Ys.length,
    rolling3YWindows,
    rolling5YWindows,
    bestRolling1Y: rolling1YSorted.length > 0 ? finiteOrNull(rolling1YSorted[rolling1YSorted.length - 1]) : null,
    worstRolling1Y: rolling1YSorted.length > 0 ? finiteOrNull(rolling1YSorted[0]) : null,
    medianRolling1Y: rolling1YSorted.length > 0 ? finiteOrNull(computeQuantile(rolling1YSorted, 0.5)) : null,
    pctPositiveMonths: mRetVals.length > 0 ? finiteOrNull((mRetVals.filter((v) => v > 0).length / mRetVals.length) * 100) : null,
    pctPositiveYears: calYearVals.length > 0 ? finiteOrNull((calYearVals.filter((v) => v > 0).length / calYearVals.length) * 100) : null,
    annualisedVolatilityPct,
    downsideDeviationPct,
    semiVariance,
    drawdown,
    var95Pct,
    var99Pct,
    cvar95Pct,
    cvar99Pct,
    skewness,
    excessKurtosis,
    worstMonthPct: mRetVals.length > 0 ? finiteOrNull(Math.min(...mRetVals)) : null,
    worstQuarterPct: qRetVals.length > 0 ? finiteOrNull(Math.min(...qRetVals)) : null,
    worstCalendarYearPct: calYearVals.length > 0 ? finiteOrNull(Math.min(...calYearVals)) : null,
    benchmarkId: benchmark?.benchmarkId || null,
    pairedObservationCount,
    beta,
    correlation,
    trackingErrorPct,
    informationRatio,
    jensensAlphaPct,
    avgExcessReturnPct,
    benchmarkOutperfFreqPct,
    upsideCapturePct,
    downsideCapturePct,
    captureSpreadPct,
    sharpeRatio,
    sortinoRatio,
    calmarRatio,
    treynorRatio,
    mSquaredPct,
    omegaRatio,
    riskFreeRatePctUsed: rfAnnual !== null ? rfAnnual * 100 : null,
    unavailableReasons,
  };
}

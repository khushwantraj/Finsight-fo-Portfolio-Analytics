import type {
  StressPeriodWindow,
} from '../../types/research';
import {
  type DatedValuePoint,
  computeDrawdownStats,
  computeExactCagrPct,
  computePeriodicReturns,
  computeSampleMean,
  computeSampleStdDev,
  resampleSeries,
} from './financialMetrics';

export type ComparisonMode = 'common' | 'available';

export interface SeriesEntry {
  strategyId: string;
  label: string;
  points: DatedValuePoint[];
}

export interface ComparisonWindowResult {
  mode: ComparisonMode;
  commonStart: string | null;
  commonEnd: string | null;
  limitingStartStrategyId: string | null;
  limitingEndStrategyId: string | null;
  canRankDirectly: boolean;
  warning: string | null;
}

/**
 * TEST 01 — Resolves common vs available history comparison window.
 * Common period starts no earlier than the latest strategy start date and ends no later than the earliest end date.
 */
export function resolveComparisonWindow(
  entries: SeriesEntry[],
  mode: ComparisonMode = 'common',
  customStart?: string | null,
  customEnd?: string | null
): ComparisonWindowResult {
  const valid = entries.filter((e) => e.points.length >= 2);
  if (valid.length === 0) {
    return {
      mode,
      commonStart: customStart || null,
      commonEnd: customEnd || null,
      limitingStartStrategyId: null,
      limitingEndStrategyId: null,
      canRankDirectly: false,
      warning: 'No strategies with at least 2 valid observations available.',
    };
  }

  let maxStart = valid[0].points[0].date;
  let limitingStartStrategyId = valid[0].strategyId;
  let minEnd = valid[0].points[valid[0].points.length - 1].date;
  let limitingEndStrategyId = valid[0].strategyId;

  for (const entry of valid) {
    const first = entry.points[0].date;
    const last = entry.points[entry.points.length - 1].date;
    if (first > maxStart) {
      maxStart = first;
      limitingStartStrategyId = entry.strategyId;
    }
    if (last < minEnd) {
      minEnd = last;
      limitingEndStrategyId = entry.strategyId;
    }
  }

  const start = customStart && customStart > maxStart ? customStart : maxStart;
  const end = customEnd && customEnd < minEnd ? customEnd : minEnd;

  if (mode === 'available') {
    const startSet = new Set(valid.map((v) => v.points[0].date.slice(0, 7)));
    return {
      mode,
      commonStart: customStart || null,
      commonEnd: customEnd || null,
      limitingStartStrategyId,
      limitingEndStrategyId,
      canRankDirectly: startSet.size <= 1,
      warning:
        startSet.size > 1
          ? 'Available-history mode includes differing start dates; direct numerical ranking is suppressed.'
          : null,
    };
  }

  if (start >= end) {
    return {
      mode,
      commonStart: null,
      commonEnd: null,
      limitingStartStrategyId,
      limitingEndStrategyId,
      canRankDirectly: false,
      warning: 'Selected strategies have no overlapping common history window.',
    };
  }

  return {
    mode,
    commonStart: start,
    commonEnd: end,
    limitingStartStrategyId,
    limitingEndStrategyId,
    canRankDirectly: true,
    warning: null,
  };
}

export interface WealthGrowthSeriesPoint {
  date: string;
  value: number;
  cumulativePct: number;
  indexed100: number;
}

/**
 * TEST 02 — Growth of initial investment amount (default £10,000), cumulative %, indexed 100.
 */
export function buildWealthGrowthSeries(
  points: DatedValuePoint[],
  initialAmount = 10000
): {
  series: WealthGrowthSeriesPoint[];
  initialAmount: number;
  endingValue: number | null;
  totalGainLoss: number | null;
  cumulativeReturnPct: number | null;
  cagrPct: number | null;
  bestValue: number | null;
  worstValue: number | null;
} {
  const valid = points.filter((p) => Number.isFinite(p.value) && p.value > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (valid.length === 0) {
    return {
      series: [],
      initialAmount,
      endingValue: null,
      totalGainLoss: null,
      cumulativeReturnPct: null,
      cagrPct: null,
      bestValue: null,
      worstValue: null,
    };
  }
  const base = valid[0].value;
  const series = valid.map((p) => {
    const ratio = p.value / base;
    return {
      date: p.date,
      value: initialAmount * ratio,
      cumulativePct: (ratio - 1) * 100,
      indexed100: ratio * 100,
    };
  });
  const vals = series.map((s) => s.value);
  const endingValue = series[series.length - 1].value;
  const years =
    (new Date(`${valid[valid.length - 1].date}T00:00:00Z`).getTime() -
      new Date(`${valid[0].date}T00:00:00Z`).getTime()) /
    (365.25 * 24 * 60 * 60 * 1000);
  return {
    series,
    initialAmount,
    endingValue,
    totalGainLoss: endingValue - initialAmount,
    cumulativeReturnPct: (endingValue / initialAmount - 1) * 100,
    cagrPct: valid.length >= 2 && years > 0 ? computeExactCagrPct(base, valid[valid.length - 1].value, years) : null,
    bestValue: Math.max(...vals),
    worstValue: Math.min(...vals),
  };
}

export interface MonthlyHeatmapYear {
  year: number;
  months: Record<number, number | null>; // 1..12 -> % return
  fullYearPct: number | null;
  isIncompleteYear: boolean;
}

/**
 * Builds monthly & calendar-year return table, explicitly labelling incomplete partial years.
 */
export function buildMonthlyCalendarHeatmap(points: DatedValuePoint[]): MonthlyHeatmapYear[] {
  const monthly = resampleSeries(points, 'monthly');
  if (monthly.length < 2) return [];
  const rets = computePeriodicReturns(monthly);
  const byYear = new Map<number, Record<number, number | null>>();
  const firstLastByYear = new Map<number, { startVal: number; endVal: number; monthsCount: number }>();

  for (let i = 0; i < monthly.length; i++) {
    const yr = Number(monthly[i].date.slice(0, 4));
    const cur = firstLastByYear.get(yr);
    if (!cur) {
      const prevPt = i > 0 ? monthly[i - 1] : monthly[i];
      firstLastByYear.set(yr, { startVal: prevPt.value, endVal: monthly[i].value, monthsCount: 1 });
    } else {
      cur.endVal = monthly[i].value;
      cur.monthsCount += 1;
    }
  }

  for (const r of rets) {
    const yr = Number(r.date.slice(0, 4));
    const mo = Number(r.date.slice(5, 7));
    if (!byYear.has(yr)) byYear.set(yr, {});
    byYear.get(yr)![mo] = r.ret * 100;
  }

  return Array.from(byYear.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([year, months]) => {
      const span = firstLastByYear.get(year);
      const observedMonths = Object.keys(months).length;
      const isIncompleteYear = observedMonths < 12;
      const fullYearPct =
        span && span.startVal > 0 && observedMonths > 0
          ? (span.endVal / span.startVal - 1) * 100
          : null;
      return { year, months, fullYearPct, isIncompleteYear };
    });
}

export interface RollingWindowPoint {
  endDate: string;
  startDate: string;
  annualisedReturnPct: number;
  annualisedVolPct: number | null;
  sharpeRatio: number | null;
  maxDrawdownPct: number | null;
}

export interface RollingDistributionStats {
  windowMonths: number;
  validWindowsCount: number;
  minPct: number | null;
  maxPct: number | null;
  medianPct: number | null;
  meanPct: number | null;
  p10Pct: number | null;
  p25Pct: number | null;
  p75Pct: number | null;
  p90Pct: number | null;
  pctPositive: number | null;
  pctOutperformingBenchmark: number | null;
  overlappingDisclosure: string;
  points: RollingWindowPoint[];
}

function quantileSorted(sortedAsc: number[], q: number): number | null {
  if (sortedAsc.length === 0) return null;
  const pos = (sortedAsc.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (pos - lo);
}

/**
 * TEST 03 — Strictly trailing rolling analytics on monthly-resampled points.
 * 61 consecutive monthly valuation points => 49 valid 1Y, 25 valid 3Y, 1 valid 5Y rolling windows.
 */
export function computeRollingMonthlySeries(
  points: DatedValuePoint[],
  windowMonths: 12 | 36 | 60,
  riskFreeRatePct: number | null = null,
  benchmarkPoints?: DatedValuePoint[]
): RollingDistributionStats {
  const monthly = resampleSeries(points, 'monthly');
  const benchMonthly = benchmarkPoints ? resampleSeries(benchmarkPoints, 'monthly') : [];
  const benchByYm = new Map(benchMonthly.map((p) => [p.date.slice(0, 7), p.value]));

  const rollingPoints: RollingWindowPoint[] = [];
  const rfMonthly = riskFreeRatePct !== null ? Math.pow(1 + riskFreeRatePct / 100, 1 / 12) - 1 : null;
  let benchComparable = 0;
  let benchOutperf = 0;

  for (let i = windowMonths; i < monthly.length; i++) {
    const startPt = monthly[i - windowMonths];
    const endPt = monthly[i];
    if (startPt.value <= 0 || endPt.value <= 0) continue;
    const years = windowMonths / 12;
    const annRet = (Math.pow(endPt.value / startPt.value, 1 / years) - 1) * 100;
    const slice = monthly.slice(i - windowMonths, i + 1);
    const rets = computePeriodicReturns(slice).map((r) => r.ret);
    const std = computeSampleStdDev(rets);
    const annVol = std !== null ? std * Math.sqrt(12) * 100 : null;
    let sharpe: number | null = null;
    if (rfMonthly !== null && std !== null && std > 0) {
      const meanEx = computeSampleMean(rets.map((r) => r - rfMonthly));
      if (meanEx !== null) sharpe = (meanEx / std) * Math.sqrt(12);
    }
    const dd = computeDrawdownStats(slice);

    rollingPoints.push({
      startDate: startPt.date,
      endDate: endPt.date,
      annualisedReturnPct: annRet,
      annualisedVolPct: annVol,
      sharpeRatio: sharpe,
      maxDrawdownPct: dd.maxDrawdownPct,
    });

    if (benchByYm.size > 0) {
      const bStart = benchByYm.get(startPt.date.slice(0, 7));
      const bEnd = benchByYm.get(endPt.date.slice(0, 7));
      if (bStart && bEnd && bStart > 0 && bEnd > 0) {
        const bAnn = (Math.pow(bEnd / bStart, 1 / years) - 1) * 100;
        benchComparable++;
        if (annRet > bAnn) benchOutperf++;
      }
    }
  }

  const vals = rollingPoints.map((p) => p.annualisedReturnPct).sort((a, b) => a - b);
  return {
    windowMonths,
    validWindowsCount: rollingPoints.length,
    minPct: vals.length > 0 ? vals[0] : null,
    maxPct: vals.length > 0 ? vals[vals.length - 1] : null,
    medianPct: quantileSorted(vals, 0.5),
    meanPct: computeSampleMean(vals),
    p10Pct: quantileSorted(vals, 0.1),
    p25Pct: quantileSorted(vals, 0.25),
    p75Pct: quantileSorted(vals, 0.75),
    p90Pct: quantileSorted(vals, 0.9),
    pctPositive: vals.length > 0 ? (vals.filter((v) => v > 0).length / vals.length) * 100 : null,
    pctOutperformingBenchmark: benchComparable > 0 ? (benchOutperf / benchComparable) * 100 : null,
    overlappingDisclosure:
      'Rolling windows overlap substantially and do not represent independent statistical trials.',
    points: rollingPoints,
  };
}

/**
 * Section 10.2 — Performance Dependency Analysis (compounding-consistent counterfactual).
 */
export function computePerformanceDependency(points: DatedValuePoint[], topN = 3) {
  const monthly = resampleSeries(points, 'monthly');
  const rets = computePeriodicReturns(monthly);
  if (rets.length === 0) {
    return {
      fullCumulativeReturnPct: null,
      exBestNCumulativeReturnPct: null,
      exWorstNCumulativeReturnPct: null,
      bestMonths: [] as Array<{ date: string; retPct: number }>,
      worstMonths: [] as Array<{ date: string; retPct: number }>,
      disclaimer: 'Insufficient monthly returns for dependency analysis.',
    };
  }
  const prod = (arr: typeof rets) => arr.reduce((acc, r) => acc * (1 + r.ret), 1) - 1;
  const full = prod(rets) * 100;
  const sortedDesc = [...rets].sort((a, b) => b.ret - a.ret);
  const sortedAsc = [...rets].sort((a, b) => a.ret - b.ret);
  const bestSet = new Set(sortedDesc.slice(0, topN).map((r) => r.date));
  const worstSet = new Set(sortedAsc.slice(0, topN).map((r) => r.date));

  return {
    fullCumulativeReturnPct: full,
    exBestNCumulativeReturnPct: prod(rets.filter((r) => !bestSet.has(r.date))) * 100,
    exWorstNCumulativeReturnPct: prod(rets.filter((r) => !worstSet.has(r.date))) * 100,
    bestMonths: sortedDesc.slice(0, topN).map((r) => ({ date: r.date, retPct: r.ret * 100 })),
    worstMonths: sortedAsc.slice(0, topN).map((r) => ({ date: r.date, retPct: r.ret * 100 })),
    disclaimer:
      'Hypothetical counterfactual only. Investors cannot systematically avoid worst months or miss best months in real time using hindsight.',
  };
}

export interface DrawdownEpisode {
  peakDate: string;
  peakValue: number;
  troughDate: string;
  troughValue: number;
  recoveryDate: string | null;
  maxDrawdownPct: number; // negative %
  daysToTrough: number;
  recoveryDays: number | null;
  totalUnderwaterDays: number;
  isUnrecovered: boolean;
}

/**
 * TEST 04 — Extracts non-overlapping peak-to-trough-to-recovery drawdown episodes.
 */
export function extractDrawdownEpisodes(
  points: DatedValuePoint[],
  minMagnitudePct = 5
): DrawdownEpisode[] {
  const valid = points.filter((p) => Number.isFinite(p.value) && p.value > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (valid.length < 2) return [];
  const daysBetween = (a: string, b: string) =>
    Math.max(0, Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000));

  const episodes: DrawdownEpisode[] = [];
  let peakPt = valid[0];
  let inDd = false;
  let troughPt = valid[0];
  let deepestPct = 0;

  for (let i = 1; i < valid.length; i++) {
    const pt = valid[i];
    if (pt.value >= peakPt.value) {
      if (inDd && Math.abs(deepestPct) >= minMagnitudePct) {
        episodes.push({
          peakDate: peakPt.date,
          peakValue: peakPt.value,
          troughDate: troughPt.date,
          troughValue: troughPt.value,
          recoveryDate: pt.date,
          maxDrawdownPct: deepestPct,
          daysToTrough: daysBetween(peakPt.date, troughPt.date),
          recoveryDays: daysBetween(troughPt.date, pt.date),
          totalUnderwaterDays: daysBetween(peakPt.date, pt.date),
          isUnrecovered: false,
        });
      }
      peakPt = pt;
      troughPt = pt;
      deepestPct = 0;
      inDd = false;
    } else {
      const ddPct = (pt.value / peakPt.value - 1) * 100;
      inDd = true;
      if (ddPct < deepestPct) {
        deepestPct = ddPct;
        troughPt = pt;
      }
    }
  }

  if (inDd && Math.abs(deepestPct) >= minMagnitudePct) {
    const last = valid[valid.length - 1];
    episodes.push({
      peakDate: peakPt.date,
      peakValue: peakPt.value,
      troughDate: troughPt.date,
      troughValue: troughPt.value,
      recoveryDate: null,
      maxDrawdownPct: deepestPct,
      daysToTrough: daysBetween(peakPt.date, troughPt.date),
      recoveryDays: null,
      totalUnderwaterDays: daysBetween(peakPt.date, last.date),
      isUnrecovered: true,
    });
  }

  return episodes.sort((a, b) => a.maxDrawdownPct - b.maxDrawdownPct);
}

/**
 * Evaluates a strategy (and optional benchmark) over verified calendar stress periods without backfilling.
 */
export function evaluateStressPeriods(
  points: DatedValuePoint[],
  windows: StressPeriodWindow[],
  benchmarkPoints?: DatedValuePoint[]
) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const sortedBench = benchmarkPoints ? [...benchmarkPoints].sort((a, b) => a.date.localeCompare(b.date)) : [];

  return windows.map((w) => {
    const sub = sorted.filter((p) => p.date >= w.startDate && p.date <= w.endDate);
    if (sub.length < 2 || sorted[0].date > w.startDate) {
      return {
        windowId: w.id,
        label: w.label,
        startDate: w.startDate,
        endDate: w.endDate,
        available: false,
        fundReturnPct: null as number | null,
        benchmarkReturnPct: null as number | null,
        relativeReturnPct: null as number | null,
        maxDrawdownPct: null as number | null,
        note: 'Not Available — series starts after window start or lacks sufficient observations.',
      };
    }
    const fundRet = (sub[sub.length - 1].value / sub[0].value - 1) * 100;
    const dd = computeDrawdownStats(sub);
    const bSub = sortedBench.filter((p) => p.date >= w.startDate && p.date <= w.endDate);
    const benchRet =
      bSub.length >= 2 && sortedBench[0].date <= w.startDate
        ? (bSub[bSub.length - 1].value / bSub[0].value - 1) * 100
        : null;
    return {
      windowId: w.id,
      label: w.label,
      startDate: w.startDate,
      endDate: w.endDate,
      available: true,
      fundReturnPct: fundRet,
      benchmarkReturnPct: benchRet,
      relativeReturnPct: benchRet !== null ? fundRet - benchRet : null,
      maxDrawdownPct: dd.maxDrawdownPct,
      note: 'Historical observation from available reporting-currency series.',
    };
  });
}

export function buildUnderwaterSeries(points: DatedValuePoint[]): Array<{ date: string; drawdownPct: number }> {
  const sorted = points.filter((p) => Number.isFinite(p.value) && p.value > 0).sort((a, b) => a.date.localeCompare(b.date));
  let peak = 0;
  return sorted.map((p) => {
    if (p.value > peak) peak = p.value;
    return { date: p.date, drawdownPct: peak > 0 ? (p.value / peak - 1) * 100 : 0 };
  });
}

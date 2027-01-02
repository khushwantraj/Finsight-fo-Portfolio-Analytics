import type {
  BrinsonSegmentInput,
  PortfolioHoldingsSnapshot,
  StrategyFinancialMetrics,
} from '../../types/research';

/**
 * TEST 08 — Distinguishes arithmetic excess return from geometric relative return.
 */
export function computeRelativePerformance(fundReturnPct: number | null, benchmarkReturnPct: number | null) {
  if (fundReturnPct === null || benchmarkReturnPct === null) {
    return { arithmeticExcessPctPts: null, geometricRelativePct: null };
  }
  const f = fundReturnPct / 100;
  const b = benchmarkReturnPct / 100;
  return {
    arithmeticExcessPctPts: fundReturnPct - benchmarkReturnPct,
    geometricRelativePct: (1 + b) > 0 ? ((1 + f) / (1 + b) - 1) * 100 : null,
  };
}

/**
 * TEST 20 — Brinson-Fachler single-period holdings-based attribution model.
 * Allocation = (Wp - Wb) * (Rb_i - Rb_total)
 * Selection  = Wb * (Rp_i - Rb_i)
 * Interaction = (Wp - Wb) * (Rp_i - Rb_i)
 * Reconciles identically to arithmetic active return (Rp_total - Rb_total).
 */
export function computeBrinsonFachlerAttribution(segments: BrinsonSegmentInput[]) {
  if (segments.length === 0) {
    return {
      available: false,
      message:
        'Holdings-based attribution unavailable — additional historical holdings and benchmark segment information are required.',
      rows: [],
      totalPortfolioReturn: null as number | null,
      totalBenchmarkReturn: null as number | null,
      totalActiveReturn: null as number | null,
      totalAllocation: null as number | null,
      totalSelection: null as number | null,
      totalInteraction: null as number | null,
      reconciliationDiff: null as number | null,
    };
  }

  const totalPortfolioReturn = segments.reduce((s, r) => s + r.portfolioWeight * r.portfolioReturn, 0);
  const totalBenchmarkReturn = segments.reduce((s, r) => s + r.benchmarkWeight * r.benchmarkReturn, 0);
  const totalActiveReturn = totalPortfolioReturn - totalBenchmarkReturn;

  const rows = segments.map((seg) => {
    const allocation = (seg.portfolioWeight - seg.benchmarkWeight) * (seg.benchmarkReturn - totalBenchmarkReturn);
    const selection = seg.benchmarkWeight * (seg.portfolioReturn - seg.benchmarkReturn);
    const interaction = (seg.portfolioWeight - seg.benchmarkWeight) * (seg.portfolioReturn - seg.benchmarkReturn);
    return {
      segment: seg.segment,
      portfolioWeightPct: seg.portfolioWeight * 100,
      benchmarkWeightPct: seg.benchmarkWeight * 100,
      portfolioReturnPct: seg.portfolioReturn * 100,
      benchmarkReturnPct: seg.benchmarkReturn * 100,
      allocationPct: allocation * 100,
      selectionPct: selection * 100,
      interactionPct: interaction * 100,
      totalEffectPct: (allocation + selection + interaction) * 100,
    };
  });

  const totalAllocation = rows.reduce((s, r) => s + r.allocationPct, 0);
  const totalSelection = rows.reduce((s, r) => s + r.selectionPct, 0);
  const totalInteraction = rows.reduce((s, r) => s + r.interactionPct, 0);
  const reconciliationDiff = totalAllocation + totalSelection + totalInteraction - totalActiveReturn * 100;

  return {
    available: true,
    message: null,
    rows,
    totalPortfolioReturn: totalPortfolioReturn * 100,
    totalBenchmarkReturn: totalBenchmarkReturn * 100,
    totalActiveReturn: totalActiveReturn * 100,
    totalAllocation,
    totalSelection,
    totalInteraction,
    reconciliationDiff,
  };
}

/**
 * TEST 19 — Point-in-time holdings selector: never returns a disclosure published after asOfDate.
 */
export function selectPointInTimeHoldings(
  snapshots: PortfolioHoldingsSnapshot[] | undefined,
  strategyId: string,
  asOfDate: string
): PortfolioHoldingsSnapshot | null {
  const cutoff = asOfDate.slice(0, 10);
  const eligible = (snapshots || [])
    .filter((s) => s.strategyId === strategyId && s.publicationDate.slice(0, 10) <= cutoff)
    .sort((a, b) => b.disclosureDate.localeCompare(a.disclosureDate));
  return eligible[0] || null;
}

/**
 * TEST 06 & TEST 07 — Portfolio concentration metrics (HHI & effective number of holdings).
 * Suppresses full-portfolio HHI when disclosed coverage is incomplete (< 85%).
 */
export function computePortfolioConcentration(snapshot: PortfolioHoldingsSnapshot | null) {
  if (!snapshot || snapshot.holdings.length === 0) {
    return {
      available: false,
      holdingsCount: 0,
      disclosedCoveragePct: 0,
      largestPositionPct: null as number | null,
      top5Pct: null as number | null,
      top10Pct: null as number | null,
      top20Pct: null as number | null,
      hhi: null as number | null,
      effectiveNumberOfHoldings: null as number | null,
      warning: 'No holdings disclosure available.',
    };
  }
  const sorted = [...snapshot.holdings].sort((a, b) => b.weightPct - a.weightPct);
  const sumWeights = sorted.reduce((s, h) => s + Math.max(0, h.weightPct), 0);
  const coveragePct = snapshot.disclosedCoveragePct > 0 ? snapshot.disclosedCoveragePct : sumWeights;
  const sumTop = (n: number) => sorted.slice(0, n).reduce((s, h) => s + Math.max(0, h.weightPct), 0);
  const canComputeFullHhi = snapshot.isCompletePortfolio && coveragePct >= 85;
  const hhi = canComputeFullHhi
    ? sorted.reduce((s, h) => s + (Math.max(0, h.weightPct) / 100) ** 2, 0)
    : null;

  return {
    available: true,
    holdingsCount: sorted.length,
    disclosedCoveragePct: coveragePct,
    largestPositionPct: sorted[0]?.weightPct ?? null,
    top5Pct: sumTop(5),
    top10Pct: sumTop(10),
    top20Pct: sumTop(20),
    hhi,
    effectiveNumberOfHoldings: hhi && hhi > 0 ? 1 / hhi : null,
    warning: canComputeFullHhi
      ? null
      : `Partial holdings disclosure (${coveragePct.toFixed(1)}% coverage). Full-portfolio HHI and effective holdings are suppressed to prevent understatement of concentration.`,
  };
}

/**
 * TEST 05 — Pairwise weighted holdings overlap: sum of minimum weights for matched securities.
 * Prefers verified identifiers (ISIN/ticker) over normalised names.
 */
export function computeWeightedHoldingsOverlap(
  snapshotA: PortfolioHoldingsSnapshot | null,
  snapshotB: PortfolioHoldingsSnapshot | null
) {
  if (!snapshotA || !snapshotB || snapshotA.holdings.length === 0 || snapshotB.holdings.length === 0) {
    return {
      available: false,
      weightedOverlapPct: null as number | null,
      commonCount: 0,
      isLowerBound: false,
      coverageAPct: snapshotA?.disclosedCoveragePct ?? 0,
      coverageBPct: snapshotB?.disclosedCoveragePct ?? 0,
      sharedHoldings: [] as Array<{ key: string; name: string; weightA: number; weightB: number; overlap: number }>,
      note: 'Holdings disclosures required for both portfolios.',
    };
  }

  const keyFor = (h: { identifier?: string; securityName: string }) =>
    h.identifier && h.identifier.trim().length > 0
      ? `ID:${h.identifier.trim().toUpperCase()}`
      : `NAME:${h.securityName.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  const mapA = new Map<string, { name: string; w: number }>();
  for (const h of snapshotA.holdings) {
    const k = keyFor(h);
    const prev = mapA.get(k);
    mapA.set(k, { name: prev?.name || h.securityName, w: (prev?.w || 0) + Math.max(0, h.weightPct) });
  }
  const mapB = new Map<string, { name: string; w: number }>();
  for (const h of snapshotB.holdings) {
    const k = keyFor(h);
    const prev = mapB.get(k);
    mapB.set(k, { name: prev?.name || h.securityName, w: (prev?.w || 0) + Math.max(0, h.weightPct) });
  }

  const sharedHoldings: Array<{ key: string; name: string; weightA: number; weightB: number; overlap: number }> = [];
  let totalOverlap = 0;
  mapA.forEach((a, k) => {
    const b = mapB.get(k);
    if (b) {
      const ov = Math.min(a.w, b.w);
      totalOverlap += ov;
      sharedHoldings.push({ key: k, name: a.name, weightA: a.w, weightB: b.w, overlap: ov });
    }
  });
  sharedHoldings.sort((a, b) => b.overlap - a.overlap);

  const isLowerBound = !snapshotA.isCompletePortfolio || !snapshotB.isCompletePortfolio;
  const dateDiffWarning =
    snapshotA.disclosureDate !== snapshotB.disclosureDate
      ? ` Disclosure dates differ (${snapshotA.disclosureDate} vs ${snapshotB.disclosureDate}).`
      : '';

  return {
    available: true,
    weightedOverlapPct: totalOverlap,
    commonCount: sharedHoldings.length,
    isLowerBound,
    coverageAPct: snapshotA.disclosedCoveragePct,
    coverageBPct: snapshotB.disclosedCoveragePct,
    sharedHoldings,
    note: `${isLowerBound ? 'Lower-bound observed overlap based on partial disclosures.' : 'Full-portfolio weighted overlap.'}${dateDiffWarning}`,
  };
}

/**
 * Section 16.1 — Hypothetical multiplicative compounding fee impact calculator.
 * NEVER applied retroactively to historical net NAV returns!
 */
export function computeFeeImpactProjection(params: {
  initialAmount: number;
  grossAnnualReturnPct: number;
  annualRecurringChargePct: number;
  additionalAnnualFeePct?: number;
  entryChargePct?: number;
  exitChargePct?: number;
  horizonYears: number;
}) {
  const {
    initialAmount,
    grossAnnualReturnPct,
    annualRecurringChargePct,
    additionalAnnualFeePct = 0,
    entryChargePct = 0,
    exitChargePct = 0,
    horizonYears,
  } = params;
  const g = grossAnnualReturnPct / 100;
  const totalAnnualFee = Math.min(0.99, (annualRecurringChargePct + additionalAnnualFeePct) / 100);
  const netAnnualFactor = (1 + g) * (1 - totalAnnualFee);
  const grossTerminal = initialAmount * Math.pow(1 + g, horizonYears);
  const investedAfterEntry = initialAmount * (1 - entryChargePct / 100);
  const netBeforeExit = investedAfterEntry * Math.pow(netAnnualFactor, horizonYears);
  const netTerminal = netBeforeExit * (1 - exitChargePct / 100);
  const feeImpact = grossTerminal - netTerminal;
  return {
    grossTerminal,
    netTerminal,
    cumulativeFeeImpact: feeImpact,
    feeDragPctOfGross: grossTerminal > 0 ? (feeImpact / grossTerminal) * 100 : 0,
    netAnnualisedReturnPct: (Math.pow(netTerminal / initialAmount, 1 / Math.max(horizonYears, 1)) - 1) * 100,
    disclaimer:
      'Hypothetical multiplicative compounding illustration only. Never deduct OCF a second time from historical net NAV returns.',
  };
}

/**
 * TEST 16 — Active Management Break-Even Analysis (multiplicative annual fees).
 * Required active gross return = [(1 + Passive Gross Return) * (1 - Passive Fee) / (1 - Active Fee)] - 1
 */
export function computeActiveBreakEvenReturn(params: {
  passiveGrossReturnPct: number;
  passiveFeePct: number;
  activeFeePct: number;
}) {
  const gP = params.passiveGrossReturnPct / 100;
  const fP = params.passiveFeePct / 100;
  const fA = params.activeFeePct / 100;
  if (fA >= 1) return { requiredActiveGrossPct: null, additionalGrossNeededPctPts: null, feeSpreadPctPts: null };
  const required = ((1 + gP) * (1 - fP)) / (1 - fA) - 1;
  return {
    requiredActiveGrossPct: required * 100,
    additionalGrossNeededPctPts: (required - gP) * 100,
    feeSpreadPctPts: params.activeFeePct - params.passiveFeePct,
  };
}

/**
 * Section 15 — Active vs Passive comparison summary (with sample/survivorship caveats).
 */
export function summarizeActiveVsPassive(
  items: Array<{ activePassive: string; ongoingChargesPct: number | null; metrics: StrategyFinancialMetrics }>
) {
  const medianOf = (arr: Array<number | null | undefined>) => {
    const clean = arr.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
    if (clean.length === 0) return null;
    const mid = Math.floor(clean.length / 2);
    return clean.length % 2 === 1 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  };
  const active = items.filter((i) => i.activePassive === 'Active');
  const passive = items.filter((i) => i.activePassive === 'Passive');
  const passiveMed3Y = medianOf(passive.map((p) => p.metrics.cagr3Y));
  const activeWith3Y = active.filter((a) => a.metrics.cagr3Y !== null);
  const beatingPassive3Y =
    passiveMed3Y !== null && activeWith3Y.length > 0
      ? (activeWith3Y.filter((a) => a.metrics.cagr3Y! > passiveMed3Y).length / activeWith3Y.length) * 100
      : null;

  return {
    activeCount: active.length,
    passiveCount: passive.length,
    activeMedianOcfPct: medianOf(active.map((a) => a.ongoingChargesPct)),
    passiveMedianOcfPct: medianOf(passive.map((p) => p.ongoingChargesPct)),
    activeMedianCagr3YPct: medianOf(active.map((a) => a.metrics.cagr3Y)),
    passiveMedianCagr3YPct: passiveMed3Y,
    activeMedianMaxDdPct: medianOf(active.map((a) => a.metrics.drawdown.maxDrawdownPct)),
    passiveMedianMaxDdPct: medianOf(passive.map((p) => p.metrics.drawdown.maxDrawdownPct)),
    pctActiveBeatingPassive3Y: beatingPassive3Y,
    disclosure:
      'Small sample, survivorship bias, differing style tilts, and reporting currency effects limit generalisation. Historical net observations do not forecast future active outperformance.',
  };
}

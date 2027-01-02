import type { ResearchScoreModel, StrategyFinancialMetrics } from '../../types/research';
import { computeJaccardSimilarity } from './screeningEngine';

export interface StrategyScoreInput {
  strategyId: string;
  officialName: string;
  activePassive: 'Active' | 'Passive' | 'Unknown';
  metrics: StrategyFinancialMetrics;
  ongoingChargesPct: number | null;
  transactionCostsPct?: number | null;
  effectiveHoldings?: number | null;
  top10ConcentrationPct?: number | null;
}

/**
 * Default illustrative Active Equity scoring model (Section 17.1).
 * Independent research framework — NOT a TAM Asset Management rating or credit rating.
 */
export const DEFAULT_ACTIVE_SCORE_MODEL: ResearchScoreModel = {
  modelId: 'score_active_equity_v1',
  name: 'FinSight Active Equity Research Score',
  appliesTo: 'Active',
  version: 1,
  minPeerSample: 5,
  mode: 'strict',
  pillars: [
    {
      pillarId: 'risk_adjusted',
      label: 'Risk-Adjusted Performance',
      weightPct: 25,
      mandatory: true,
      metrics: [
        { metricKey: 'sharpeRatio', label: 'Sharpe Ratio', direction: 'higher_better', enabled: true, weightWithinPillarPct: 35 },
        { metricKey: 'sortinoRatio', label: 'Sortino Ratio', direction: 'higher_better', enabled: true, weightWithinPillarPct: 25 },
        { metricKey: 'informationRatio', label: 'Information Ratio', direction: 'higher_better', enabled: true, weightWithinPillarPct: 25 },
        { metricKey: 'calmarRatio', label: 'Calmar Ratio', direction: 'higher_better', enabled: true, weightWithinPillarPct: 15 },
      ],
    },
    {
      pillarId: 'downside',
      label: 'Downside Protection',
      weightPct: 20,
      mandatory: true,
      metrics: [
        { metricKey: 'maxDrawdownMagnitudePct', label: 'Max Drawdown Magnitude', direction: 'lower_better', enabled: true, weightWithinPillarPct: 40 },
        { metricKey: 'downsideDeviationPct', label: 'Downside Deviation', direction: 'lower_better', enabled: true, weightWithinPillarPct: 30 },
        { metricKey: 'downsideCapturePct', label: 'Downside Capture', direction: 'lower_better', enabled: true, weightWithinPillarPct: 30 },
      ],
    },
    {
      pillarId: 'consistency',
      label: 'Performance Consistency',
      weightPct: 20,
      mandatory: true,
      metrics: [
        { metricKey: 'benchmarkOutperfFreqPct', label: 'Benchmark Outperf. Freq.', direction: 'higher_better', enabled: true, weightWithinPillarPct: 40 },
        { metricKey: 'medianRolling1Y', label: 'Median Rolling 1Y', direction: 'higher_better', enabled: true, weightWithinPillarPct: 30 },
        { metricKey: 'pctPositiveMonths', label: '% Positive Months', direction: 'higher_better', enabled: true, weightWithinPillarPct: 30 },
      ],
    },
    {
      pillarId: 'long_term',
      label: 'Long-Term Performance',
      weightPct: 15,
      mandatory: true,
      metrics: [
        { metricKey: 'cagr3Y', label: '3Y CAGR', direction: 'higher_better', enabled: true, weightWithinPillarPct: 45 },
        { metricKey: 'cagr5Y', label: '5Y CAGR', direction: 'higher_better', enabled: true, weightWithinPillarPct: 55 },
      ],
    },
    {
      pillarId: 'cost',
      label: 'Cost Efficiency',
      weightPct: 10,
      mandatory: true,
      metrics: [
        { metricKey: 'ongoingChargesPct', label: 'Ongoing Charges (OCF)', direction: 'lower_better', enabled: true, weightWithinPillarPct: 100 },
      ],
    },
    {
      pillarId: 'diversification',
      label: 'Portfolio Diversification',
      weightPct: 10,
      mandatory: false,
      metrics: [
        { metricKey: 'effectiveHoldings', label: 'Effective Holdings (1/HHI)', direction: 'higher_better', enabled: true, weightWithinPillarPct: 50 },
        { metricKey: 'top10ConcentrationPct', label: 'Top 10 Concentration', direction: 'lower_better', enabled: true, weightWithinPillarPct: 50 },
      ],
    },
  ],
  disclaimers: [
    'Independent quantitative research prioritisation score — NOT an official TAM Asset Management methodology or investment recommendation.',
    'Missing metrics are never converted to zero. Strict mode suppresses composite scores when mandatory pillars are incomplete.',
  ],
};

export const DEFAULT_PASSIVE_SCORE_MODEL: ResearchScoreModel = {
  modelId: 'score_passive_equity_v1',
  name: 'FinSight Passive Strategy Research Score',
  appliesTo: 'Passive',
  version: 1,
  minPeerSample: 5,
  mode: 'strict',
  pillars: [
    {
      pillarId: 'tracking',
      label: 'Tracking Quality',
      weightPct: 30,
      mandatory: true,
      metrics: [
        { metricKey: 'trackingErrorPct', label: 'Tracking Error', direction: 'lower_better', enabled: true, weightWithinPillarPct: 100 },
      ],
    },
    {
      pillarId: 'cost',
      label: 'Cost Efficiency',
      weightPct: 25,
      mandatory: true,
      metrics: [
        { metricKey: 'ongoingChargesPct', label: 'TER / Ongoing Charges', direction: 'lower_better', enabled: true, weightWithinPillarPct: 100 },
      ],
    },
    {
      pillarId: 'downside',
      label: 'Downside & Risk Characteristics',
      weightPct: 15,
      mandatory: true,
      metrics: [
        { metricKey: 'maxDrawdownMagnitudePct', label: 'Max Drawdown Magnitude', direction: 'lower_better', enabled: true, weightWithinPillarPct: 50 },
        { metricKey: 'annualisedVolatilityPct', label: 'Annualised Volatility', direction: 'lower_better', enabled: true, weightWithinPillarPct: 50 },
      ],
    },
    {
      pillarId: 'consistency',
      label: 'Historical Consistency',
      weightPct: 15,
      mandatory: true,
      metrics: [
        { metricKey: 'pctPositiveMonths', label: '% Positive Months', direction: 'higher_better', enabled: true, weightWithinPillarPct: 100 },
      ],
    },
    {
      pillarId: 'implementation',
      label: 'Implementation & Liquidity',
      weightPct: 15,
      mandatory: false,
      metrics: [
        { metricKey: 'cagr3Y', label: '3Y Net Return', direction: 'higher_better', enabled: true, weightWithinPillarPct: 100 },
      ],
    },
  ],
  disclaimers: [
    'Separate passive scoring framework — do NOT rank passive composites directly against active composites without a shared framework.',
  ],
};

/**
 * TEST 10, 11, 12 — Transparent peer-relative average-rank normalisation (0..100).
 * Higher-better: 100 * (avgRank - 1) / (N - 1)
 * Lower-better:  100 * (N - avgRank) / (N - 1)
 * Identical values across all peers => neutral 50.
 */
export function normalizePeerRelativeScores(
  values: Array<{ id: string; value: number | null }>,
  direction: 'higher_better' | 'lower_better'
): Map<string, number | null> {
  const result = new Map<string, number | null>();
  const valid = values
    .filter((v): v is { id: string; value: number } => v.value !== null && Number.isFinite(v.value))
    .sort((a, b) => a.value - b.value);

  for (const v of values) {
    if (v.value === null || !Number.isFinite(v.value)) result.set(v.id, null);
  }
  const N = valid.length;
  if (N === 0) return result;
  if (N === 1) {
    result.set(valid[0].id, 50);
    return result;
  }

  // Assign average 1-based ascending ranks for ties
  let i = 0;
  while (i < N) {
    let j = i;
    while (j + 1 < N && Math.abs(valid[j + 1].value - valid[i].value) < 1e-12) {
      j++;
    }
    const avgRank = (i + 1 + (j + 1)) / 2;
    const score =
      direction === 'higher_better'
        ? (100 * (avgRank - 1)) / (N - 1)
        : (100 * (N - avgRank)) / (N - 1);
    for (let k = i; k <= j; k++) {
      result.set(valid[k].id, score);
    }
    i = j + 1;
  }
  return result;
}

/**
 * TEST 14 — Weighted composite calculation from pillar scores and decimal weights (strict vs provisional).
 */
export function computeWeightedComposite(
  pillarScores: Array<{ pillarId: string; weightPct: number; score: number | null; mandatory?: boolean }>,
  mode: 'strict' | 'provisional' = 'strict'
): {
  compositeScore: number | null;
  availableWeightPct: number;
  missingWeightPct: number;
  isProvisional: boolean;
  unavailablePillars: string[];
  weightValidationError: string | null;
} {
  const totalWeight = pillarScores.reduce((s, p) => s + p.weightPct, 0);
  if (Math.abs(totalWeight - 100) > 0.01) {
    return {
      compositeScore: null,
      availableWeightPct: 0,
      missingWeightPct: 100,
      isProvisional: false,
      unavailablePillars: [],
      weightValidationError: `Pillar weights must sum to 100% (currently ${totalWeight.toFixed(1)}%).`,
    };
  }
  const unavailablePillars = pillarScores.filter((p) => p.score === null).map((p) => p.pillarId);
  const availableWeightPct = pillarScores
    .filter((p) => p.score !== null)
    .reduce((s, p) => s + p.weightPct, 0);
  const missingWeightPct = 100 - availableWeightPct;

  if (mode === 'strict' && pillarScores.some((p) => p.mandatory !== false && p.score === null)) {
    return {
      compositeScore: null,
      availableWeightPct,
      missingWeightPct,
      isProvisional: false,
      unavailablePillars,
      weightValidationError: null,
    };
  }
  if (availableWeightPct <= 0) {
    return {
      compositeScore: null,
      availableWeightPct: 0,
      missingWeightPct: 100,
      isProvisional: true,
      unavailablePillars,
      weightValidationError: null,
    };
  }
  const weightedSum = pillarScores
    .filter((p) => p.score !== null)
    .reduce((s, p) => s + (p.score as number) * (p.weightPct / 100), 0);
  const composite = mode === 'provisional' ? weightedSum / (availableWeightPct / 100) : weightedSum;
  return {
    compositeScore: composite,
    availableWeightPct,
    missingWeightPct,
    isProvisional: mode === 'provisional' && missingWeightPct > 0,
    unavailablePillars,
    weightValidationError: null,
  };
}

function readScoreMetric(item: StrategyScoreInput, key: string): number | null {
  switch (key) {
    case 'sharpeRatio': return item.metrics.sharpeRatio;
    case 'sortinoRatio': return item.metrics.sortinoRatio;
    case 'informationRatio': return item.metrics.informationRatio;
    case 'calmarRatio': return item.metrics.calmarRatio;
    case 'maxDrawdownMagnitudePct': return item.metrics.drawdown.maxDrawdownMagnitudePct;
    case 'downsideDeviationPct': return item.metrics.downsideDeviationPct;
    case 'downsideCapturePct': return item.metrics.downsideCapturePct;
    case 'annualisedVolatilityPct': return item.metrics.annualisedVolatilityPct;
    case 'benchmarkOutperfFreqPct': return item.metrics.benchmarkOutperfFreqPct;
    case 'medianRolling1Y': return item.metrics.medianRolling1Y;
    case 'pctPositiveMonths': return item.metrics.pctPositiveMonths;
    case 'cagr3Y': return item.metrics.cagr3Y;
    case 'cagr5Y': return item.metrics.cagr5Y;
    case 'trackingErrorPct': return item.metrics.trackingErrorPct;
    case 'ongoingChargesPct': return item.ongoingChargesPct;
    case 'effectiveHoldings': return item.effectiveHoldings ?? null;
    case 'top10ConcentrationPct': return item.top10ConcentrationPct ?? null;
    default: return null;
  }
}

export interface StrategyResearchScoreResult {
  strategyId: string;
  officialName: string;
  compositeScore: number | null;
  rank: number | null;
  classification:
    | 'Priority for further research'
    | 'Additional review required'
    | 'Evidence incomplete'
    | 'Lower quantitative research priority';
  isProvisional: boolean;
  availableWeightPct: number;
  missingWeightPct: number;
  pillarScores: Record<string, number | null>;
  strengths: string[];
  weaknesses: string[];
  explanation: string;
}

/**
 * TEST 13 & TEST 15 — Full quantitative scoring engine with small-sample suppression.
 */
export function runResearchScoring(params: {
  items: StrategyScoreInput[];
  model: ResearchScoreModel;
  allowSmallSample?: boolean;
}) {
  const { items, model, allowSmallSample = false } = params;
  const peerCount = items.length;
  const smallSampleWarning = peerCount < model.minPeerSample;
  if (smallSampleWarning && !allowSmallSample) {
    return {
      model,
      peerCount,
      smallSampleWarning: true,
      suppressed: true,
      message: `Insufficient peer group (${peerCount} strategies; minimum ${model.minPeerSample} required). Default precise comparative scores are suppressed.`,
      results: items.map(
        (it): StrategyResearchScoreResult => ({
          strategyId: it.strategyId,
          officialName: it.officialName,
          compositeScore: null,
          rank: null,
          classification: 'Evidence incomplete',
          isProvisional: false,
          availableWeightPct: 0,
          missingWeightPct: 100,
          pillarScores: {},
          strengths: [],
          weaknesses: [],
          explanation: `Score suppressed: peer group has ${peerCount} strategies (< ${model.minPeerSample}).`,
        })
      ),
    };
  }

  // Pre-compute peer-relative scores per metric
  const metricScoreMaps = new Map<string, Map<string, number | null>>();
  for (const pillar of model.pillars) {
    for (const m of pillar.metrics) {
      if (!m.enabled) continue;
      metricScoreMaps.set(
        `${pillar.pillarId}:${m.metricKey}`,
        normalizePeerRelativeScores(
          items.map((it) => ({ id: it.strategyId, value: readScoreMetric(it, m.metricKey) })),
          m.direction
        )
      );
    }
  }

  const results: StrategyResearchScoreResult[] = items.map((it) => {
    const pillarScores: Record<string, number | null> = {};
    const pillarEntries: Array<{ pillarId: string; weightPct: number; score: number | null; mandatory?: boolean }> = [];
    const strengths: string[] = [];
    const weaknesses: string[] = [];

    for (const pillar of model.pillars) {
      const enabled = pillar.metrics.filter((m) => m.enabled);
      const validScores: Array<{ label: string; score: number; w: number }> = [];
      for (const m of enabled) {
        const sc = metricScoreMaps.get(`${pillar.pillarId}:${m.metricKey}`)?.get(it.strategyId) ?? null;
        if (sc !== null) validScores.push({ label: m.label, score: sc, w: m.weightWithinPillarPct });
      }
      const wSum = validScores.reduce((s, v) => s + v.w, 0);
      const pScore = wSum > 0 ? validScores.reduce((s, v) => s + v.score * v.w, 0) / wSum : null;
      pillarScores[pillar.pillarId] = pScore;
      pillarEntries.push({
        pillarId: pillar.pillarId,
        weightPct: pillar.weightPct,
        score: pScore,
        mandatory: pillar.mandatory,
      });
      if (pScore !== null && pScore >= 70) strengths.push(`${pillar.label} (${pScore.toFixed(0)}/100)`);
      if (pScore !== null && pScore <= 30) weaknesses.push(`${pillar.label} (${pScore.toFixed(0)}/100)`);
    }

    const comp = computeWeightedComposite(pillarEntries, model.mode);
    const classification: StrategyResearchScoreResult['classification'] =
      comp.compositeScore === null
        ? 'Evidence incomplete'
        : comp.compositeScore >= 65
          ? 'Priority for further research'
          : comp.compositeScore >= 45
            ? 'Additional review required'
            : 'Lower quantitative research priority';

    const explanation =
      comp.compositeScore === null
        ? `Composite suppressed (${comp.weightValidationError || `missing mandatory pillar data; ${comp.missingWeightPct.toFixed(0)}% weight unavailable`}). Missing values are never treated as zero.`
        : `Composite ${comp.compositeScore.toFixed(1)}/100 (${comp.isProvisional ? 'provisional, ' : ''}${comp.availableWeightPct.toFixed(0)}% weight covered across ${peerCount} peers, model v${model.version}). ${strengths.length > 0 ? `Relative strengths: ${strengths.join(', ')}. ` : ''}${weaknesses.length > 0 ? `Relative weaknesses: ${weaknesses.join(', ')}.` : ''}`;

    return {
      strategyId: it.strategyId,
      officialName: it.officialName,
      compositeScore: comp.compositeScore,
      rank: null,
      classification,
      isProvisional: comp.isProvisional,
      availableWeightPct: comp.availableWeightPct,
      missingWeightPct: comp.missingWeightPct,
      pillarScores,
      strengths,
      weaknesses,
      explanation,
    };
  });

  // Assign ranks strictly for non-null composite scores
  const ranked = results
    .filter((r) => r.compositeScore !== null)
    .sort((a, b) => (b.compositeScore as number) - (a.compositeScore as number));
  ranked.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  return {
    model,
    peerCount,
    smallSampleWarning,
    suppressed: false,
    message: smallSampleWarning ? `Provisional small sample (${peerCount} < ${model.minPeerSample}).` : null,
    results,
  };
}

/**
 * TEST 21 — Spearman rank correlation between two ranking lists (same strategy IDs).
 */
export function computeSpearmanRankCorrelation(
  ranksA: Array<{ id: string; rank: number }>,
  ranksB: Array<{ id: string; rank: number }>
): number | null {
  const mapB = new Map(ranksB.map((r) => [r.id, r.rank]));
  const pairs = ranksA
    .filter((a) => mapB.has(a.id))
    .map((a) => ({ x: a.rank, y: mapB.get(a.id)! }));
  const n = pairs.length;
  if (n < 2) return null;
  const meanX = pairs.reduce((s, p) => s + p.x, 0) / n;
  const meanY = pairs.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const p of pairs) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den === 0 ? null : num / den;
}

export function buildWeightScenarios(): Array<{ name: string; weights: Record<string, number> }> {
  return [
    { name: 'Balanced Research', weights: { risk_adjusted: 25, downside: 20, consistency: 20, long_term: 15, cost: 10, diversification: 10 } },
    { name: 'Downside Focused', weights: { risk_adjusted: 20, downside: 40, consistency: 15, long_term: 10, cost: 10, diversification: 5 } },
    { name: 'Cost Conscious', weights: { risk_adjusted: 20, downside: 15, consistency: 15, long_term: 10, cost: 30, diversification: 10 } },
    { name: 'Consistency Focused', weights: { risk_adjusted: 20, downside: 15, consistency: 35, long_term: 15, cost: 10, diversification: 5 } },
  ];
}

export function compareShortlistStability(idsA: string[], idsB: string[]): number | null {
  return computeJaccardSimilarity(idsA, idsB);
}

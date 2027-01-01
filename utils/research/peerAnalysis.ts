import { computeSampleMean, computeSampleStdDev } from './financialMetrics';

export type MetricDirection = 'higher_better' | 'lower_better';

export interface PeerGroupStats {
  count: number;
  excludedMissingCount: number;
  smallSampleWarning: boolean;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdDev: number | null;
  p25: number | null;
  p75: number | null;
  direction: MetricDirection;
  percentilesById: Record<string, number | null>;
  quartilesById: Record<string, 1 | 2 | 3 | 4 | null>;
}

function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const rest = pos - lo;
  return sorted[lo + 1] !== undefined ? sorted[lo] + rest * (sorted[lo + 1] - sorted[lo]) : sorted[lo];
}

/**
 * Computes transparent peer-group statistics with tie-consistent mid-rank percentiles.
 * When fewer than minSampleSize (default 5) valid strategies exist, sets smallSampleWarning
 * and suppresses precise percentile rankings by default.
 */
export function computePeerGroupStats(params: {
  observations: Array<{ id: string; value: number | null | undefined }>;
  direction?: MetricDirection;
  minSampleSize?: number;
}): PeerGroupStats {
  const { observations, direction = 'higher_better', minSampleSize = 5 } = params;
  const valid = observations.filter(
    (o): o is { id: string; value: number } => typeof o.value === 'number' && Number.isFinite(o.value)
  );
  const excludedMissingCount = observations.length - valid.length;
  const sortedVals = valid.map((v) => v.value).sort((a, b) => a - b);
  const smallSampleWarning = valid.length < minSampleSize;

  const percentilesById: Record<string, number | null> = {};
  const quartilesById: Record<string, 1 | 2 | 3 | 4 | null> = {};

  for (const obs of observations) {
    if (typeof obs.value !== 'number' || !Number.isFinite(obs.value) || smallSampleWarning) {
      percentilesById[obs.id] = null;
      quartilesById[obs.id] = null;
      continue;
    }
    const less = valid.filter((v) => (direction === 'higher_better' ? v.value < obs.value! : v.value > obs.value!)).length;
    const equal = valid.filter((v) => v.value === obs.value!).length;
    // Mid-rank tie-consistent percentile: 0..100 where 100 = best
    const pct = valid.length > 0 ? ((less + 0.5 * (equal - 1)) / Math.max(1, valid.length - 1)) * 100 : 50;
    const clamped = Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
    percentilesById[obs.id] = valid.length === 1 ? 50 : clamped;
    quartilesById[obs.id] =
      clamped >= 75 ? 1 : clamped >= 50 ? 2 : clamped >= 25 ? 3 : 4;
  }

  return {
    count: valid.length,
    excludedMissingCount,
    smallSampleWarning,
    mean: computeSampleMean(sortedVals),
    median: quantile(sortedVals, 0.5),
    min: sortedVals.length > 0 ? sortedVals[0] : null,
    max: sortedVals.length > 0 ? sortedVals[sortedVals.length - 1] : null,
    stdDev: computeSampleStdDev(sortedVals),
    p25: quantile(sortedVals, 0.25),
    p75: quantile(sortedVals, 0.75),
    direction,
    percentilesById,
    quartilesById,
  };
}

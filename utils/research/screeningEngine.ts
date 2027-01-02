import type {
  FunnelStage,
  FunnelStageKey,
  ResearchWorkspaceState,
  RuleEvaluationResult,
  ScreeningCriterion,
  ScreeningLogicGroup,
  ScreeningMethodology,
  ScreeningMetricId,
  ScreeningOutcomeStatus,
  ScreeningRunSnapshot,
  ScreeningSupplementFlag,
  StrategyFinancialMetrics,
  StrategyScreeningResult,
} from '../../types/research';
import { computeFundAgeYears, computeStrategyCompleteness, generateResearchId } from '../researchEngine';
import { computePeerGroupStats, type MetricDirection } from './peerAnalysis';
import { computeStrategyMetrics } from './financialMetrics';
import { computeResearchAudit } from './researchQuality';

export const SCREENING_ENGINE_VERSION = '2.5.0';

export const METRIC_META: Record<
  ScreeningMetricId,
  { label: string; unit: string; kind: 'number' | 'string' | 'boolean'; direction?: MetricDirection; stage: FunnelStageKey }
> = {
  assetClass: { label: 'Asset Class', unit: '', kind: 'string', stage: 'eligibility' },
  category: { label: 'Investment Category', unit: '', kind: 'string', stage: 'eligibility' },
  activePassive: { label: 'Active / Passive', unit: '', kind: 'string', stage: 'eligibility' },
  legalStructure: { label: 'Legal Structure', unit: '', kind: 'string', stage: 'eligibility' },
  domicile: { label: 'Fund Domicile', unit: '', kind: 'string', stage: 'eligibility' },
  shareClassCurrency: { label: 'Share Class Currency', unit: '', kind: 'string', stage: 'eligibility' },
  hedgingStatus: { label: 'Hedging Status', unit: '', kind: 'string', stage: 'eligibility' },
  distributionPolicy: { label: 'Distribution Policy', unit: '', kind: 'string', stage: 'eligibility' },
  planType: { label: 'Plan Type', unit: '', kind: 'string', stage: 'eligibility' },
  fundStatus: { label: 'Operational Status', unit: '', kind: 'string', stage: 'eligibility' },
  accessibilityStatus: { label: 'Investor Accessibility', unit: '', kind: 'string', stage: 'eligibility' },
  totalAum: { label: 'Fund Size (AUM)', unit: 'ccy', kind: 'number', direction: 'higher_better', stage: 'eligibility' },
  fundAgeYears: { label: 'Fund Age (as of date)', unit: 'yrs', kind: 'number', direction: 'higher_better', stage: 'history_coverage' },
  elapsedHistoryYears: { label: 'Elapsed NAV History', unit: 'yrs', kind: 'number', direction: 'higher_better', stage: 'history_coverage' },
  ongoingChargesPct: { label: 'Ongoing Charges (OCF)', unit: '%', kind: 'number', direction: 'lower_better', stage: 'cost' },
  terPct: { label: 'TER', unit: '%', kind: 'number', direction: 'lower_better', stage: 'cost' },
  navObservationCount: { label: 'Point-in-Time NAV Observations', unit: 'obs', kind: 'number', direction: 'higher_better', stage: 'history_coverage' },
  completenessPct: { label: 'Data Completeness', unit: '%', kind: 'number', direction: 'higher_better', stage: 'history_coverage' },
  hasFactsheet: { label: 'Factsheet Linked (PIT)', unit: '', kind: 'boolean', stage: 'eligibility' },
  hasBenchmark: { label: 'Benchmark Assigned', unit: '', kind: 'boolean', stage: 'eligibility' },
  return1Y: { label: '1Y Return', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  cagr3Y: { label: '3Y Annualised Return', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  cagr5Y: { label: '5Y Annualised Return', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  cagr10Y: { label: '10Y Annualised Return', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  cagrSinceInception: { label: 'Since-Inception CAGR', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  pctPositiveMonths: { label: '% Positive Months', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  pctPositiveYears: { label: '% Positive Calendar Years', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  benchmarkOutperfFreqPct: { label: 'Benchmark Outperf. Freq.', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  annualisedVolatilityPct: { label: 'Annualised Volatility', unit: '%', kind: 'number', direction: 'lower_better', stage: 'risk' },
  downsideDeviationPct: { label: 'Downside Deviation', unit: '%', kind: 'number', direction: 'lower_better', stage: 'risk' },
  maxDrawdownPct: { label: 'Max Drawdown (Signed)', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  maxDrawdownMagnitudePct: { label: 'Max Drawdown Magnitude', unit: '%', kind: 'number', direction: 'lower_better', stage: 'risk' },
  currentDrawdownPct: { label: 'Current Drawdown (Signed)', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  maxRecoveryDays: { label: 'Max Recovery Duration', unit: 'd', kind: 'number', direction: 'lower_better', stage: 'risk' },
  timeUnderwaterDays: { label: 'Time Underwater', unit: 'd', kind: 'number', direction: 'lower_better', stage: 'risk' },
  var95Pct: { label: 'Historical VaR (95%)', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  cvar95Pct: { label: 'Historical CVaR (95%)', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  sharpeRatio: { label: 'Sharpe Ratio', unit: 'x', kind: 'number', direction: 'higher_better', stage: 'risk' },
  sortinoRatio: { label: 'Sortino Ratio', unit: 'x', kind: 'number', direction: 'higher_better', stage: 'risk' },
  informationRatio: { label: 'Information Ratio', unit: 'x', kind: 'number', direction: 'higher_better', stage: 'performance' },
  calmarRatio: { label: 'Calmar Ratio', unit: 'x', kind: 'number', direction: 'higher_better', stage: 'risk' },
  treynorRatio: { label: 'Treynor Ratio', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  mSquaredPct: { label: 'Modigliani M²', unit: '%', kind: 'number', direction: 'higher_better', stage: 'risk' },
  omegaRatio: { label: 'Omega Ratio', unit: 'x', kind: 'number', direction: 'higher_better', stage: 'risk' },
  trackingErrorPct: { label: 'Tracking Error', unit: '%', kind: 'number', direction: 'lower_better', stage: 'risk' },
  beta: { label: 'Beta vs Benchmark', unit: 'x', kind: 'number', direction: 'lower_better', stage: 'risk' },
  downsideCapturePct: { label: 'Downside Capture', unit: '%', kind: 'number', direction: 'lower_better', stage: 'risk' },
  upsideCapturePct: { label: 'Upside Capture', unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
  jensensAlphaPct: { label: "Jensen's Alpha", unit: '%', kind: 'number', direction: 'higher_better', stage: 'performance' },
};

const STAGE_ORDER: Array<{ key: FunnelStageKey; label: string }> = [
  { key: 'eligibility', label: 'Eligibility Assessment' },
  { key: 'history_coverage', label: 'Historical Data Coverage' },
  { key: 'cost', label: 'Cost Screening' },
  { key: 'performance', label: 'Performance Screening' },
  { key: 'risk', label: 'Risk Screening' },
];

export function createScreeningTemplates(nowIso: string = new Date().toISOString()): ScreeningMethodology[] {
  const mk = (
    id: string,
    name: string,
    description: string,
    reportingCurrency: ScreeningMethodology['reportingCurrency'],
    criteria: ScreeningCriterion[],
    assumptions: string[]
  ): ScreeningMethodology => ({
    methodologyId: id,
    name,
    description,
    reportingCurrency,
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'FinSight Template (Editable)',
    assumptions,
    limitations: [
      'Template thresholds are illustrative analyst assumptions, not investment advice.',
      'Missing metrics are never treated as zero.',
    ],
    isTemplate: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    rootGroup: {
      groupId: `${id}_root`,
      logic: 'AND',
      criteria,
      nestedGroups: [],
    },
  });

  return [
    mk(
      'tpl_uk_india_equity',
      'India Equity Fund Selection for UK Investors',
      'Illustrative template evaluating Indian equity strategies for potential GBP multi-asset portfolio research.',
      'GBP',
      [
        {
          criterionId: 'c_uk_asset',
          label: 'Equity Asset Class',
          metric: 'assetClass',
          operator: 'eq',
          value: 'Equity',
          stage: 'eligibility',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Mandate targets equity exposure.',
        },
        {
          criterionId: 'c_uk_access',
          label: 'Documented Accessible (UK)',
          metric: 'accessibilityStatus',
          operator: 'eq',
          value: 'verified_accessible',
          stage: 'eligibility',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Flagship UK investor mandate requires dated UK investor accessibility evidence. Never inferred from GBP currency, domicile, or UCITS label.',
          isAnalystAssumption: false,
        },
        {
          criterionId: 'c_uk_obs',
          label: 'Minimum 5Y Elapsed History',
          metric: 'elapsedHistoryYears',
          operator: 'gte',
          value: 5,
          stage: 'history_coverage',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Five-year horizon requires at least 5 full elapsed years of point-in-time NAV history as of the research cutoff date (observation count alone is insufficient).',
          isAnalystAssumption: true,
        },
        {
          criterionId: 'c_uk_ocf',
          label: 'Maximum OCF ≤ 1.50%',
          metric: 'ongoingChargesPct',
          operator: 'lte',
          value: 1.5,
          stage: 'cost',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Illustrative cost discipline; missing OCF yields Insufficient Data.',
          isAnalystAssumption: true,
        },
        {
          criterionId: 'c_uk_dd',
          label: 'Max Drawdown Magnitude ≤ 35%',
          metric: 'maxDrawdownMagnitudePct',
          operator: 'lte',
          value: 35,
          stage: 'risk',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Illustrative downside-risk constraint.',
          isAnalystAssumption: true,
        },
      ],
      ['All numeric cutoffs are editable starting assumptions.', 'UK eligibility is never inferred from domicile, UCITS label, or GBP currency.']
    ),
    mk(
      'tpl_low_cost_passive',
      'Low-Cost Passive Equity Funds',
      'Identifies low-cost index trackers and ETFs with transparent fees.',
      'INR',
      [
        { criterionId: 'c_lcp_style', label: 'Passive Style', metric: 'activePassive', operator: 'eq', value: 'Passive', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Passive strategy mandate.' },
        { criterionId: 'c_lcp_ocf', label: 'OCF ≤ 0.50%', metric: 'ongoingChargesPct', operator: 'lte', value: 0.5, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Cost efficiency ceiling.', isAnalystAssumption: true },
      ],
      ['Requires verified active/passive classification and OCF disclosure.']
    ),
    mk(
      'tpl_risk_adj_active',
      'Risk-Adjusted Active Equity Funds',
      'Focuses on active equity funds exhibiting strong Sharpe ratio and controlled volatility.',
      'GBP',
      [
        { criterionId: 'c_raa_sharpe', label: 'Sharpe Ratio ≥ 0.50', metric: 'sharpeRatio', operator: 'gte', value: 0.5, stage: 'risk', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Risk-adjusted hurdle.', isAnalystAssumption: true },
        { criterionId: 'c_raa_3y', label: '3Y CAGR > Peer Median', metric: 'cagr3Y', operator: 'above_peer_median', stage: 'performance', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Relative medium-term consistency.' },
      ],
      ['Requires explicit risk-free rate configuration for Sharpe calculation.']
    ),
    mk(
      'tpl_downside_prot',
      'Downside Protection & Capital Preservation Research',
      'Prioritises lower drawdown magnitude and volatility.',
      'GBP',
      [
        { criterionId: 'c_dp_dd', label: 'Max Drawdown Magnitude ≤ 20%', metric: 'maxDrawdownMagnitudePct', operator: 'lte', value: 20, stage: 'risk', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Capital preservation cap.', isAnalystAssumption: true },
        { criterionId: 'c_dp_vol', label: 'Annualised Volatility ≤ 16%', metric: 'annualisedVolatilityPct', operator: 'lte', value: 16, stage: 'risk', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Volatility guardrail.', isAnalystAssumption: true },
      ],
      ['Historical drawdowns do not bound future losses.']
    ),
    mk(
      'tpl_consistent_outperf',
      'Long-Term Consistent Outperformance',
      'Screens for multi-horizon returns with benchmark coverage.',
      'GBP',
      [
        { criterionId: 'c_lco_5y', label: '5Y Annualised Return ≥ 8%', metric: 'cagr5Y', operator: 'gte', value: 8, stage: 'performance', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Long-term return hurdle.', isAnalystAssumption: true },
        { criterionId: 'c_lco_ir', label: 'Information Ratio ≥ 0.25', metric: 'informationRatio', operator: 'gte', value: 0.25, stage: 'performance', mandatory: false, enabled: true, missingPolicy: 'pending_review', rationale: 'Benchmark-relative efficiency.' },
      ],
      ['Requires benchmark return series for Information Ratio.']
    ),
    mk(
      'tpl_em_equity',
      'Emerging Market Equity Research',
      'Broad emerging market equity strategy screening framework.',
      'USD',
      [
        { criterionId: 'c_em_cat', label: 'Emerging Market / India Category', metric: 'category', operator: 'in_categories', categories: ['Emerging Market Equity', 'Flexi Cap Equity', 'Large Cap Equity'], stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Emerging-market mandate scope.' },
        { criterionId: 'c_em_ocf', label: 'OCF ≤ 1.25%', metric: 'ongoingChargesPct', operator: 'lte', value: 1.25, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Fee cap.', isAnalystAssumption: true },
      ],
      ['Illustrative USD screening thresholds.']
    ),
    mk(
      'tpl_global_multi_asset',
      'Global Multi-Asset Fund Research',
      'Screens diversified multi-asset allocation strategies.',
      'GBP',
      [
        { criterionId: 'c_gma_asset', label: 'Multi-Asset Class', metric: 'assetClass', operator: 'eq', value: 'Multi-Asset', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'Multi-asset mandate.' },
        { criterionId: 'c_gma_ocf', label: 'OCF ≤ 1.00%', metric: 'ongoingChargesPct', operator: 'lte', value: 1.0, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: 'All-in cost budget.', isAnalystAssumption: true },
      ],
      ['Editable starting point for multi-asset research.']
    ),
  ];
}

function canonicalAccessibility(raw: string | null | undefined): string {
  if (!raw) return 'unknown';
  if (raw === 'documented_accessible') return 'verified_accessible';
  if (raw === 'ineligible') return 'verified_restricted';
  if (raw === 'insufficient_information') return 'unknown';
  return raw;
}

function getMetricValue(
  metricId: ScreeningMetricId,
  strategy: ResearchWorkspaceState['strategies'][number],
  sc: ResearchWorkspaceState['shareClasses'][number] | undefined,
  metrics: StrategyFinancialMetrics,
  completenessPct: number,
  hasFactsheet: boolean,
  asOfDate: string
): number | string | null {
  switch (metricId) {
    case 'assetClass': return strategy.assetClass;
    case 'category': return strategy.category;
    case 'activePassive': return strategy.activePassive === 'Unknown' ? null : strategy.activePassive;
    case 'legalStructure': return strategy.legalStructure;
    case 'domicile': return strategy.domicile || null;
    case 'shareClassCurrency': return sc?.shareClassCurrency || null;
    case 'hedgingStatus': return sc && sc.hedgingStatus !== 'Unknown' ? sc.hedgingStatus : null;
    case 'distributionPolicy': return sc && sc.distributionPolicy !== 'Unknown' ? sc.distributionPolicy : null;
    case 'planType': return sc && sc.planType !== 'Unknown' ? sc.planType : null;
    case 'fundStatus': return strategy.fundStatus === 'Unknown' ? null : strategy.fundStatus;
    case 'accessibilityStatus': {
      const canon = canonicalAccessibility(strategy.accessibilityStatus);
      // unknown & requires_verification yield missing -> Insufficient Data (never negative legal finding!)
      if (canon === 'unknown' || canon === 'requires_verification') return null;
      return canon;
    }
    case 'totalAum': return strategy.totalAum ?? null;
    case 'fundAgeYears': return computeFundAgeYears(strategy.inceptionDate, new Date(`${asOfDate.slice(0, 10)}T00:00:00Z`));
    case 'elapsedHistoryYears': return metrics.observationCount > 0 ? metrics.elapsedYears : null;
    case 'ongoingChargesPct': return sc?.ongoingChargesPct ?? null;
    case 'terPct': return sc?.terPct ?? null;
    // DEFECT 2 FIX: strictly point-in-time observation count filtered <= asOfDate!
    case 'navObservationCount': return metrics.observationCount;
    case 'completenessPct': return completenessPct;
    case 'hasFactsheet': return hasFactsheet ? 'Yes' : 'No';
    case 'hasBenchmark': return strategy.benchmark?.trim() ? 'Yes' : 'No';
    case 'return1Y': return metrics.return1Y;
    case 'cagr3Y': return metrics.cagr3Y;
    case 'cagr5Y': return metrics.cagr5Y;
    case 'cagr10Y': return metrics.cagr10Y;
    case 'cagrSinceInception': return metrics.cagrSinceInception;
    case 'pctPositiveMonths': return metrics.pctPositiveMonths;
    case 'pctPositiveYears': return metrics.pctPositiveYears;
    case 'benchmarkOutperfFreqPct': return metrics.benchmarkOutperfFreqPct;
    case 'annualisedVolatilityPct': return metrics.annualisedVolatilityPct;
    case 'downsideDeviationPct': return metrics.downsideDeviationPct;
    case 'maxDrawdownPct': return metrics.drawdown.maxDrawdownPct;
    case 'maxDrawdownMagnitudePct': return metrics.drawdown.maxDrawdownMagnitudePct;
    case 'currentDrawdownPct': return metrics.drawdown.currentDrawdownPct;
    case 'maxRecoveryDays': return metrics.drawdown.maxRecoveryDays;
    case 'timeUnderwaterDays': return metrics.drawdown.timeUnderwaterDays;
    case 'var95Pct': return metrics.var95Pct;
    case 'cvar95Pct': return metrics.cvar95Pct;
    case 'sharpeRatio': return metrics.sharpeRatio;
    case 'sortinoRatio': return metrics.sortinoRatio;
    case 'informationRatio': return metrics.informationRatio;
    case 'calmarRatio': return metrics.calmarRatio;
    case 'treynorRatio': return metrics.treynorRatio;
    case 'mSquaredPct': return metrics.mSquaredPct;
    case 'omegaRatio': return metrics.omegaRatio;
    case 'trackingErrorPct': return metrics.trackingErrorPct;
    case 'beta': return metrics.beta;
    case 'downsideCapturePct': return metrics.downsideCapturePct;
    case 'upsideCapturePct': return metrics.upsideCapturePct;
    case 'jensensAlphaPct': return metrics.jensensAlphaPct;
    default: return null;
  }
}

function collectEnabledCriteria(group: ScreeningLogicGroup): ScreeningCriterion[] {
  const own = group.criteria.filter((c) => c.enabled);
  const nested = (group.nestedGroups || []).flatMap(collectEnabledCriteria);
  return [...own, ...nested];
}

function formatThresholdText(c: ScreeningCriterion): string {
  const unit = METRIC_META[c.metric].unit;
  const suffix = unit && unit !== 'ccy' ? unit : '';
  switch (c.operator) {
    case 'gt': return `> ${c.value}${suffix}`;
    case 'gte': return `≥ ${c.value}${suffix}`;
    case 'lt': return `< ${c.value}${suffix}`;
    case 'lte': return `≤ ${c.value}${suffix}`;
    case 'eq': return `= ${c.value}`;
    case 'neq': return `≠ ${c.value}`;
    case 'between': return `${c.value} to ${c.upperValue}${suffix}`;
    case 'outside': return `outside ${c.value}–${c.upperValue}${suffix}`;
    case 'is_available': return 'Is available';
    case 'is_missing': return 'Is missing';
    case 'is_verified': return 'Is verified';
    case 'is_not_verified': return 'Not verified';
    case 'in_categories': return `In [${(c.categories || []).join(', ')}]`;
    case 'not_in_categories': return `Not in [${(c.categories || []).join(', ')}]`;
    case 'above_peer_median': return 'Above peer median';
    case 'below_peer_median': return 'Below peer median';
    case 'top_percentile': return `Top ${c.value ?? 25}%`;
    case 'bottom_percentile': return `Bottom ${c.value ?? 25}%`;
    case 'above_benchmark': return 'Above benchmark (> 0 excess)';
    case 'below_benchmark': return 'Below benchmark (< 0 excess)';
    default: return String(c.value ?? '');
  }
}

function evaluateCriterion(params: {
  criterion: ScreeningCriterion;
  observed: number | string | null;
  isVerified: boolean;
  peerStats?: ReturnType<typeof computePeerGroupStats>;
  strategyId: string;
  avgExcessReturnPct: number | null;
}): RuleEvaluationResult {
  const { criterion, observed, isVerified, peerStats, strategyId, avgExcessReturnPct } = params;
  const thresholdText = formatThresholdText(criterion);
  const unit = METRIC_META[criterion.metric].unit;
  const observedText =
    observed === null || observed === undefined
      ? 'N/A'
      : typeof observed === 'number'
        ? `${observed.toFixed(2)}${unit && unit !== 'ccy' ? unit : ''}`
        : String(observed);

  if (criterion.operator === 'is_available') {
    const ok = observed !== null && observed !== undefined && observed !== '';
    return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: ok ? 'pass' : 'fail', mandatory: criterion.mandatory, explanation: ok ? 'Field is populated.' : 'Required field is missing.' };
  }
  if (criterion.operator === 'is_missing') {
    const ok = observed === null || observed === undefined || observed === '';
    return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: ok ? 'pass' : 'fail', mandatory: criterion.mandatory, explanation: ok ? 'Field is missing as requested.' : 'Field is populated.' };
  }
  if (criterion.operator === 'is_verified') {
    return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: isVerified ? 'Verified' : 'Unverified', observedText: isVerified ? 'Verified' : 'Unverified', outcome: isVerified ? 'pass' : 'fail', mandatory: criterion.mandatory, explanation: isVerified ? 'Verified evidence present.' : 'Verification evidence missing.' };
  }
  if (criterion.operator === 'is_not_verified') {
    return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: isVerified ? 'Verified' : 'Unverified', observedText: isVerified ? 'Verified' : 'Unverified', outcome: !isVerified ? 'pass' : 'fail', mandatory: criterion.mandatory, explanation: !isVerified ? 'Not verified as matched.' : 'Verified.' };
  }

  // Missing observed value — NEVER substitute 0!
  if (observed === null || observed === undefined || observed === '') {
    return {
      criterionId: criterion.criterionId,
      label: criterion.label,
      metric: criterion.metric,
      operator: criterion.operator,
      thresholdText,
      observedValue: null,
      observedText: 'N/A',
      outcome: 'missing',
      mandatory: criterion.mandatory,
      explanation: `Missing ${METRIC_META[criterion.metric].label} — never treated as zero.`,
    };
  }

  let pass = false;
  let diff: number | null = null;
  let explanation = '';

  const numObs = typeof observed === 'number' ? observed : Number(observed);
  const numVal = typeof criterion.value === 'number' ? criterion.value : Number(criterion.value);

  switch (criterion.operator) {
    case 'gt':
      pass = numObs > numVal;
      diff = Number.isFinite(numObs - numVal) ? numObs - numVal : null;
      explanation = `${observedText} vs ${thresholdText} (diff ${diff?.toFixed(2) ?? 'N/A'}).`;
      break;
    case 'gte':
      pass = numObs >= numVal;
      diff = Number.isFinite(numObs - numVal) ? numObs - numVal : null;
      explanation = `${observedText} vs ${thresholdText} (diff ${diff?.toFixed(2) ?? 'N/A'}).`;
      break;
    case 'lt':
      pass = numObs < numVal;
      diff = Number.isFinite(numObs - numVal) ? numObs - numVal : null;
      explanation = `${observedText} vs ${thresholdText} (diff ${diff?.toFixed(2) ?? 'N/A'}).`;
      break;
    case 'lte':
      pass = numObs <= numVal;
      diff = Number.isFinite(numObs - numVal) ? numObs - numVal : null;
      explanation = `${observedText} vs ${thresholdText} (diff ${diff?.toFixed(2) ?? 'N/A'}).`;
      break;
    case 'eq': {
      if (criterion.metric === 'accessibilityStatus') {
        const canonObs = canonicalAccessibility(String(observed));
        const canonTarget = canonicalAccessibility(String(criterion.value ?? ''));
        if (canonObs === 'conditional_accessibility' || canonObs === 'conflicting_evidence') {
          return {
            criterionId: criterion.criterionId,
            label: criterion.label,
            metric: criterion.metric,
            operator: criterion.operator,
            thresholdText,
            observedValue: canonObs,
            observedText: canonObs,
            outcome: 'pending_review' as RuleEvaluationResult['outcome'],
            mandatory: criterion.mandatory,
            explanation: `Accessibility status "${canonObs}" requires analyst review before inclusion or exclusion.`,
          };
        }
        pass = canonObs === canonTarget;
        explanation = pass
          ? `Matched verified accessibility "${canonObs}".`
          : `Accessibility "${canonObs}" fails required "${canonTarget}".`;
        break;
      }
      pass = String(observed).toLowerCase() === String(criterion.value ?? '').toLowerCase();
      explanation = pass ? `Matched "${observed}".` : `"${observed}" does not equal "${criterion.value}".`;
      break;
    }
    case 'neq':
      pass = String(observed).toLowerCase() !== String(criterion.value ?? '').toLowerCase();
      explanation = pass ? `"${observed}" differs from "${criterion.value}".` : `"${observed}" equals excluded value.`;
      break;
    case 'between': {
      const hi = Number(criterion.upperValue);
      pass = numObs >= numVal && numObs <= hi;
      explanation = `${observedText} within [${numVal}, ${hi}].`;
      break;
    }
    case 'outside': {
      const hi = Number(criterion.upperValue);
      pass = numObs < numVal || numObs > hi;
      explanation = `${observedText} outside [${numVal}, ${hi}].`;
      break;
    }
    case 'in_categories':
      pass = (criterion.categories || []).some((cat) => cat.toLowerCase() === String(observed).toLowerCase());
      explanation = pass ? `"${observed}" is in allowed categories.` : `"${observed}" not in selected categories.`;
      break;
    case 'not_in_categories':
      pass = !(criterion.categories || []).some((cat) => cat.toLowerCase() === String(observed).toLowerCase());
      explanation = pass ? `"${observed}" is not excluded.` : `"${observed}" is excluded by category rule.`;
      break;
    case 'above_peer_median':
      if (!peerStats || peerStats.median === null) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Peer median unavailable (insufficient peer observations).' };
      }
      pass = peerStats.direction === 'higher_better' ? numObs > peerStats.median : numObs < peerStats.median;
      diff = numObs - peerStats.median;
      explanation = `${observedText} vs peer median ${peerStats.median.toFixed(2)} (n=${peerStats.count}).`;
      break;
    case 'below_peer_median':
      if (!peerStats || peerStats.median === null) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Peer median unavailable.' };
      }
      pass = peerStats.direction === 'higher_better' ? numObs < peerStats.median : numObs > peerStats.median;
      diff = numObs - peerStats.median;
      explanation = `${observedText} vs peer median ${peerStats.median.toFixed(2)} (n=${peerStats.count}).`;
      break;
    case 'top_percentile': {
      const p = peerStats?.percentilesById[strategyId];
      if (!peerStats || peerStats.smallSampleWarning || p === null || p === undefined) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Peer percentile suppressed (sample < 5 strategies).' };
      }
      const cutoff = 100 - (Number.isFinite(numVal) ? numVal : 25);
      pass = p >= cutoff;
      explanation = `Percentile ${p.toFixed(1)} vs required ≥ ${cutoff.toFixed(1)}.`;
      break;
    }
    case 'bottom_percentile': {
      const p = peerStats?.percentilesById[strategyId];
      if (!peerStats || peerStats.smallSampleWarning || p === null || p === undefined) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: observed, observedText, outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Peer percentile suppressed (sample < 5 strategies).' };
      }
      const cutoff = Number.isFinite(numVal) ? numVal : 25;
      pass = p <= cutoff;
      explanation = `Percentile ${p.toFixed(1)} vs bottom cutoff ≤ ${cutoff.toFixed(1)}.`;
      break;
    }
    case 'above_benchmark':
      if (avgExcessReturnPct === null) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: null, observedText: 'N/A', outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Benchmark excess return unavailable.' };
      }
      pass = avgExcessReturnPct > 0;
      explanation = `Annualised avg excess return ${avgExcessReturnPct.toFixed(2)}% vs benchmark.`;
      break;
    case 'below_benchmark':
      if (avgExcessReturnPct === null) {
        return { criterionId: criterion.criterionId, label: criterion.label, metric: criterion.metric, operator: criterion.operator, thresholdText, observedValue: null, observedText: 'N/A', outcome: 'missing', mandatory: criterion.mandatory, explanation: 'Benchmark excess return unavailable.' };
      }
      pass = avgExcessReturnPct < 0;
      explanation = `Annualised avg excess return ${avgExcessReturnPct.toFixed(2)}% vs benchmark.`;
      break;
  }

  return {
    criterionId: criterion.criterionId,
    label: criterion.label,
    metric: criterion.metric,
    operator: criterion.operator,
    thresholdText,
    observedValue: observed,
    observedText,
    outcome: pass ? 'pass' : 'fail',
    difference: diff,
    mandatory: criterion.mandatory,
    explanation,
  };
}

function evaluateLogicGroup(
  group: ScreeningLogicGroup,
  evalByCriterionId: Map<string, RuleEvaluationResult>,
  criterionMap: Map<string, ScreeningCriterion>
): ScreeningOutcomeStatus {
  const results: ScreeningOutcomeStatus[] = [];

  for (const c of group.criteria) {
    if (!c.enabled || !c.mandatory) continue;
    const ev = evalByCriterionId.get(c.criterionId);
    if (!ev) continue;
    if (ev.outcome === 'pass') results.push('passed');
    else if (ev.outcome === 'fail') results.push('excluded');
    else if ((ev.outcome as string) === 'pending_review') results.push('pending_review');
    else if (ev.outcome === 'missing') {
      const mp = criterionMap.get(c.criterionId)?.missingPolicy || 'insufficient_data';
      if (mp === 'exclude') results.push('excluded');
      else if (mp === 'ignore_pass') results.push('passed');
      else if (mp === 'pending_review') results.push('pending_review');
      else results.push('insufficient_data');
    }
  }

  for (const ng of group.nestedGroups || []) {
    results.push(evaluateLogicGroup(ng, evalByCriterionId, criterionMap));
  }

  if (results.length === 0) return 'passed';

  if (group.logic === 'AND') {
    if (results.includes('excluded')) return 'excluded';
    if (results.includes('insufficient_data')) return 'insufficient_data';
    if (results.includes('pending_review')) return 'pending_review';
    return 'passed';
  }
  // OR logic
  if (results.includes('passed')) return 'passed';
  if (results.includes('pending_review')) return 'pending_review';
  if (results.includes('insufficient_data')) return 'insufficient_data';
  return 'excluded';
}

/**
 * Executes a full quantitative screen against the Security Master at Strategy level
 * (preventing duplicate share-class counting) and returns an immutable snapshot.
 */
export function runQuantitativeScreen(params: {
  state: ResearchWorkspaceState;
  methodology: ScreeningMethodology;
  asOfDate?: string;
  note?: string;
  requireOverrideJustification?: boolean;
}): ScreeningRunSnapshot {
  const { state, methodology, requireOverrideJustification = false } = params;
  const nowIso = new Date().toISOString();
  const asOfDate = params.asOfDate || nowIso.slice(0, 10);

  // Section 4.2: Mandatory rule override guard
  const collectDisabledMandatory = (g: ScreeningLogicGroup): ScreeningCriterion[] => {
    const out = g.criteria.filter((c) => c.mandatory && !c.enabled);
    for (const ng of g.nestedGroups || []) {
      out.push(...collectDisabledMandatory(ng));
    }
    return out;
  };
  const disabledMandatoryRules = collectDisabledMandatory(methodology.rootGroup);
  const overrideJustification = (methodology.mandatoryOverrideJustification || '').trim();
  if (requireOverrideJustification && disabledMandatoryRules.length > 0 && !overrideJustification) {
    throw new Error(
      `Analyst justification is required before executing with disabled mandatory rule(s): ${disabledMandatoryRules.map((r) => r.label).join(', ')}.`
    );
  }
  const benchmark = methodology.benchmarkId
    ? (state.benchmarks || []).find((b) => b.benchmarkId === methodology.benchmarkId)
    : undefined;
  const audit = computeResearchAudit(state, new Date(`${asOfDate}T00:00:00Z`));

  // Point-in-time universe filtering: exclude strategies launched AFTER asOfDate (Defect 2 / TEST 33)
  const eligibleStrategies = state.strategies.filter((strategy) => {
    if (strategy.inceptionDate && /^\d{4}-\d{2}-\d{2}/.test(strategy.inceptionDate)) {
      return strategy.inceptionDate.slice(0, 10) <= asOfDate.slice(0, 10);
    }
    return true;
  });

  // Select one representative share class per strategy (mandate-aware: prefer matching currency/accessibility before Direct Growth)
  const repPairs = eligibleStrategies.map((strategy) => {
    const classes = state.shareClasses.filter((c) => c.strategyId === strategy.strategyId);
    const preferred =
      classes.find((c) => c.shareClassCurrency === methodology.reportingCurrency && c.distributionPolicy === 'Accumulation') ||
      classes.find((c) => c.shareClassCurrency === methodology.reportingCurrency) ||
      classes.find((c) => c.planType === 'Direct' && c.distributionPolicy === 'Growth') ||
      classes.find((c) => c.planType === 'Direct') ||
      classes[0];
    const navSeries = preferred ? state.navSeries[preferred.shareClassId] : undefined;
    const comp = computeStrategyCompleteness(strategy, state.shareClasses, state.documents);
    // Point-in-time factsheet check: exclude future-published factsheets (TEST 08)
    const hasFactsheet = state.documents.some(
      (d) =>
        d.linkedStrategyId === strategy.strategyId &&
        d.category === 'Monthly Factsheet' &&
        !d.isSuperseded &&
        (!d.publicationDate || d.publicationDate.slice(0, 10) <= asOfDate.slice(0, 10))
    );
    const metrics = computeStrategyMetrics({
      strategy,
      shareClass: preferred,
      navSeries,
      reportingCurrency: methodology.reportingCurrency,
      fxRates: state.historicalFx,
      benchmark,
      frequency: methodology.frequency,
      riskFreeRatePct: methodology.riskFreeRatePct,
      asOfDate,
    });
    return { strategy, sc: preferred, metrics, completenessPct: comp.pct, hasFactsheet };
  });

  const enabledCriteria = collectEnabledCriteria(methodology.rootGroup);
  const criterionMap = new Map(enabledCriteria.map((c) => [c.criterionId, c]));

  // Pre-compute peer statistics on the full reference universe before stage filtering!
  const peerCache = new Map<ScreeningMetricId, ReturnType<typeof computePeerGroupStats>>();
  for (const c of enabledCriteria) {
    if (
      c.operator === 'above_peer_median' ||
      c.operator === 'below_peer_median' ||
      c.operator === 'top_percentile' ||
      c.operator === 'bottom_percentile'
    ) {
      if (!peerCache.has(c.metric)) {
        peerCache.set(
          c.metric,
          computePeerGroupStats({
            observations: repPairs.map((p) => ({
              id: p.strategy.strategyId,
              value: getMetricValue(c.metric, p.strategy, p.sc, p.metrics, p.completenessPct, p.hasFactsheet, asOfDate) as number | null,
            })),
            direction: METRIC_META[c.metric].direction || 'higher_better',
          })
        );
      }
    }
  }

  const results: StrategyScreeningResult[] = repPairs.map(({ strategy, sc, metrics, completenessPct, hasFactsheet }) => {
    const isVerified =
      strategy.verificationStatus === 'verified_official_disclosure' ||
      strategy.verificationStatus === 'user_entered_reviewed';

    const evals: RuleEvaluationResult[] = enabledCriteria.map((criterion) => {
      const obs = getMetricValue(criterion.metric, strategy, sc, metrics, completenessPct, hasFactsheet, asOfDate);
      const critVerified =
        criterion.metric === 'hasFactsheet' ? hasFactsheet : isVerified;
      return evaluateCriterion({
        criterion,
        observed: obs,
        isVerified: critVerified,
        peerStats: peerCache.get(criterion.metric),
        strategyId: strategy.strategyId,
        avgExcessReturnPct: metrics.avgExcessReturnPct,
      });
    });

    const evalMap = new Map(evals.map((e) => [e.criterionId, e]));
    const outcome = evaluateLogicGroup(methodology.rootGroup, evalMap, criterionMap);

    const passedRuleIds = evals.filter((e) => e.outcome === 'pass').map((e) => e.criterionId);
    const failedRuleIds = evals.filter((e) => e.outcome === 'fail').map((e) => e.criterionId);
    const missingRuleIds = evals.filter((e) => e.outcome === 'missing').map((e) => e.criterionId);
    const firstFail = evals.find((e) => e.mandatory && e.outcome === 'fail');

    const flags: ScreeningSupplementFlag[] = [];
    if (
      metrics.fxStatus === 'unavailable_missing_fx' ||
      metrics.fxStatus === 'unavailable_stale_fx' ||
      (metrics.fxDiagnostics &&
        metrics.fxDiagnostics.missingDatesCount > 0 &&
        (metrics.fxDiagnostics.coveragePct ?? 100) < 95)
    ) {
      flags.push('incomplete_fx');
    }
    if (benchmark?.isProxy) flags.push('proxy_benchmark');
    if (metrics.elapsedYears !== null && metrics.elapsedYears < 3) flags.push('short_history');
    if (!hasFactsheet || sc?.ongoingChargesPct == null) flags.push('missing_evidence');
    if (Array.from(peerCache.values()).some((p) => p.smallSampleWarning)) flags.push('small_peer_sample');

    return {
      strategyId: strategy.strategyId,
      officialName: strategy.officialName,
      managementCompany: strategy.managementCompany,
      category: strategy.category,
      activePassive: strategy.activePassive,
      selectedShareClassId: sc?.shareClassId || null,
      selectedShareClassName: sc?.shareClassName || null,
      currency: sc?.shareClassCurrency || null,
      totalAum: strategy.totalAum ?? null,
      ongoingChargesPct: sc?.ongoingChargesPct ?? null,
      fundAgeYears: computeFundAgeYears(strategy.inceptionDate, new Date(`${asOfDate.slice(0, 10)}T00:00:00Z`)),
      completenessPct,
      outcome,
      firstFailureRuleId: firstFail?.criterionId || null,
      passedRuleIds,
      failedRuleIds,
      missingRuleIds,
      ruleEvaluations: evals,
      flags,
      metrics,
      lastObservationDate: metrics.endDate || sc?.navDate || null,
    };
  });

  // Dynamic sequential Screening Funnel (records FIRST stage where each strategy stops)
  const funnel: FunnelStage[] = [];
  let survivors = [...results];
  const initialCount = results.length;
  const sequentialStopMap = new Map<string, { stage: FunnelStageKey | null; outcome: ScreeningOutcomeStatus }>();

  for (const st of STAGE_ORDER) {
    const stageRules = enabledCriteria.filter((c) => c.stage === st.key && c.mandatory);
    const entering = survivors.length;
    if (stageRules.length === 0) {
      funnel.push({
        stageKey: st.key,
        label: st.label,
        entering,
        passing: entering,
        excluded: 0,
        insufficientData: 0,
        pendingReview: 0,
        remaining: entering,
        stagePassPct: entering > 0 ? 100 : null,
        cumulativeRetentionPct: initialCount > 0 ? Math.round((entering / initialCount) * 1000) / 10 : null,
        appliedRuleLabels: [],
      });
      continue;
    }

    const nextSurvivors: StrategyScreeningResult[] = [];
    let excluded = 0;
    let insufficientData = 0;
    let pendingReview = 0;

    for (const r of survivors) {
      const stageOutcomes = stageRules.map((rule) => {
        const ev = r.ruleEvaluations.find((e) => e.criterionId === rule.criterionId);
        if (!ev || ev.outcome === 'pass') return 'passed';
        if (ev.outcome === 'fail') return 'excluded';
        if ((ev.outcome as string) === 'pending_review') return 'pending_review';
        if (rule.missingPolicy === 'exclude') return 'excluded';
        if (rule.missingPolicy === 'ignore_pass') return 'passed';
        if (rule.missingPolicy === 'pending_review') return 'pending_review';
        return 'insufficient_data';
      });
      if (stageOutcomes.includes('excluded')) {
        excluded++;
        sequentialStopMap.set(r.strategyId, { stage: st.key, outcome: 'excluded' });
      } else if (stageOutcomes.includes('insufficient_data')) {
        insufficientData++;
        sequentialStopMap.set(r.strategyId, { stage: st.key, outcome: 'insufficient_data' });
      } else if (stageOutcomes.includes('pending_review')) {
        pendingReview++;
        sequentialStopMap.set(r.strategyId, { stage: st.key, outcome: 'pending_review' });
      } else {
        nextSurvivors.push(r);
      }
    }

    const passing = nextSurvivors.length;
    funnel.push({
      stageKey: st.key,
      label: st.label,
      entering,
      passing,
      excluded,
      insufficientData,
      pendingReview,
      remaining: passing,
      stagePassPct: entering > 0 ? Math.round((passing / entering) * 1000) / 10 : null,
      cumulativeRetentionPct: initialCount > 0 ? Math.round((passing / initialCount) * 1000) / 10 : null,
      appliedRuleLabels: stageRules.map((rl) => rl.label),
    });
    survivors = nextSurvivors;
  }

  for (const r of survivors) {
    sequentialStopMap.set(r.strategyId, { stage: null, outcome: 'passed' });
  }

  const stageLabelMap = new Map(STAGE_ORDER.map((s) => [s.key, s.label]));
  for (const r of results) {
    const seq = sequentialStopMap.get(r.strategyId) || { stage: null, outcome: r.outcome };
    r.sequentialStopStage = seq.stage;
    r.sequentialOutcome = seq.outcome;
    if (seq.outcome !== r.outcome) {
      const seqLabel = seq.stage ? stageLabelMap.get(seq.stage) || seq.stage : 'final stage';
      const firstFailEv = r.firstFailureRuleId
        ? r.ruleEvaluations.find((e) => e.criterionId === r.firstFailureRuleId)
        : undefined;
      r.reconciliationNote = `Sequential funnel stopped at ${seqLabel} (${seq.outcome.replace('_', ' ')}), whereas comprehensive evaluation classified ${r.outcome.replace('_', ' ')}${firstFailEv ? ` due to ${firstFailEv.label}` : ''}.`;
    } else {
      r.reconciliationNote = null;
    }
  }

  const sequentialSummary = {
    passedCount: results.filter((r) => r.sequentialOutcome === 'passed').length,
    excludedCount: results.filter((r) => r.sequentialOutcome === 'excluded').length,
    insufficientDataCount: results.filter((r) => r.sequentialOutcome === 'insufficient_data').length,
    pendingReviewCount: results.filter((r) => r.sequentialOutcome === 'pending_review').length,
  };

  const passedCount = results.filter((r) => r.outcome === 'passed').length;
  const excludedCount = results.filter((r) => r.outcome === 'excluded').length;
  const insufficientDataCount = results.filter((r) => r.outcome === 'insufficient_data').length;
  const pendingReviewCount = results.filter((r) => r.outcome === 'pending_review').length;

  const avgCompletenessPct =
    results.length > 0
      ? Math.round(results.reduce((s, r) => s + r.completenessPct, 0) / results.length)
      : null;

  const hasDisabledMandatoryAccess = (g: ScreeningLogicGroup): boolean =>
    g.criteria.some((c) => c.metric === 'accessibilityStatus' && c.mandatory && !c.enabled) ||
    (g.nestedGroups || []).some(hasDisabledMandatoryAccess);
  const accessibilityBypassed =
    hasDisabledMandatoryAccess(methodology.rootGroup) ||
    (methodology.methodologyId === 'tpl_uk_india_equity' &&
      !enabledCriteria.some((c) => c.metric === 'accessibilityStatus' && c.mandatory));

  const displayTitle = `${methodology.name} — v${methodology.version} — ${methodology.reportingCurrency} — ${asOfDate} | ${enabledCriteria.length} Active Rules — ${passedCount} Passed — ${excludedCount} Excluded`;

  return {
    runId: generateResearchId('run'),
    methodologyId: methodology.methodologyId,
    methodologyName: methodology.name,
    methodologyVersion: methodology.version,
    mandateId: methodology.linkedMandateId,
    asOfDate,
    executedAt: nowIso,
    engineVersion: SCREENING_ENGINE_VERSION,
    reportingCurrency: methodology.reportingCurrency,
    benchmarkId: benchmark?.benchmarkId || null,
    riskFreeRatePct: methodology.riskFreeRatePct,
    riskFreeRateSource: methodology.riskFreeRateSource,
    frequency: methodology.frequency,
    methodologyCopy: JSON.parse(JSON.stringify(methodology)),
    universeCount: eligibleStrategies.length,
    shareClassCount: state.shareClasses.length,
    passedCount,
    excludedCount,
    insufficientDataCount,
    pendingReviewCount,
    passRatePct: results.length > 0 ? Math.round((passedCount / results.length) * 1000) / 10 : null,
    avgCompletenessPct,
    benchmarkCoverageCount: results.filter((r) => r.metrics.pairedObservationCount >= 6).length,
    fxCoverageCount: results.filter(
      (r) =>
        r.metrics.observationCount > 0 &&
        (r.metrics.fxStatus === 'native' || r.metrics.fxStatus === 'converted_historical')
    ).length,
    funnel,
    results: JSON.parse(JSON.stringify(results)),
    overrides: [],
    auditSummary: audit.summary,
    displayTitle,
    isLegacyPreV25: false,
    modifiedFromTemplate: Boolean(methodology.modifiedFromTemplate || accessibilityBypassed || disabledMandatoryRules.length > 0),
    accessibilityBypassed,
    sequentialSummary,
    overrideMetadata:
      disabledMandatoryRules.length > 0 || accessibilityBypassed
        ? {
            isOverride: true,
            overriddenRuleIds: disabledMandatoryRules.map((r) => r.criterionId),
            overriddenRuleLabels: disabledMandatoryRules.map((r) => r.label),
            justification: overrideJustification || 'Unjustified exploratory override (not mandate compliant).',
            effectiveDate: asOfDate,
            mandateCompliant: false,
          }
        : undefined,
    datasetVersion: state.datasetVersion ?? 1,
    publicationVersion: state.publicationVersion ?? 'draft-0.1',
    calculationContext: {
      asOfDate,
      executedAt: nowIso,
      reportingCurrency: methodology.reportingCurrency,
      frequency: methodology.frequency,
      benchmarkId: benchmark?.benchmarkId || null,
      benchmarkType: benchmark?.returnType || null,
      riskFreeRatePct: methodology.riskFreeRatePct,
      riskFreeRateSource: methodology.riskFreeRateSource,
      maxFxAgeDays: 10,
      engineVersion: SCREENING_ENGINE_VERSION,
      methodologyVersion: methodology.version,
      pointInTimeVerified: false,
      retrospectiveDisclosures: [
        'Expense ratios (OCF/TER) and AUM are evaluated from current stored disclosures where historical dated snapshots are unavailable.',
      ],
    },
    note: params.note,
  };
}

/**
 * Jaccard similarity between two qualifying strategy ID sets: |A ∩ B| / |A ∪ B|.
 * DEFECT 6 FIX: Returns null when BOTH sets are empty so empty-set sweeps
 * display N/A instead of misleading "100% shortlist stability".
 */
export function computeJaccardSimilarity(setA: string[], setB: string[]): number | null {
  const a = new Set(setA);
  const b = new Set(setB);
  if (a.size === 0 && b.size === 0) return null;
  let intersection = 0;
  a.forEach((id) => {
    if (b.has(id)) intersection++;
  });
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? null : intersection / union;
}

export interface SensitivityPoint {
  threshold: number;
  qualifyingCount: number;
  newlyIncludedIds: string[];
  newlyExcludedIds: string[];
  unchangedIds: string[];
  jaccardSimilarity: number | null; // null => N/A (both sets empty)
  isNonBinding?: boolean;
  stabilityNote?: string;
}

function patchCriterionThreshold(
  group: ScreeningLogicGroup,
  criterionId: string,
  newValue: number
): ScreeningLogicGroup {
  return {
    ...group,
    criteria: group.criteria.map((c) => (c.criterionId === criterionId ? { ...c, value: newValue } : c)),
    nestedGroups: (group.nestedGroups || []).map((ng) => patchCriterionThreshold(ng, criterionId, newValue)),
  };
}

export function runSingleVarSensitivity(params: {
  state: ResearchWorkspaceState;
  baseMethodology: ScreeningMethodology;
  baseRun: ScreeningRunSnapshot;
  criterionId: string;
  thresholds: number[];
}): SensitivityPoint[] {
  const basePassed = params.baseRun.results.filter((r) => r.outcome === 'passed').map((r) => r.strategyId);
  const baseSet = new Set(basePassed);

  return params.thresholds.map((threshold) => {
    const modMethodology: ScreeningMethodology = {
      ...params.baseMethodology,
      rootGroup: patchCriterionThreshold(params.baseMethodology.rootGroup, params.criterionId, threshold),
    };
    const run = runQuantitativeScreen({ state: params.state, methodology: modMethodology, asOfDate: params.baseRun.asOfDate });
    const passed = run.results.filter((r) => r.outcome === 'passed').map((r) => r.strategyId);
    const passedSet = new Set(passed);
    const j = computeJaccardSimilarity(basePassed, passed);
    const bothEmpty = basePassed.length === 0 && passed.length === 0;

    return {
      threshold,
      qualifyingCount: passed.length,
      newlyIncludedIds: passed.filter((id) => !baseSet.has(id)),
      newlyExcludedIds: basePassed.filter((id) => !passedSet.has(id)),
      unchangedIds: passed.filter((id) => baseSet.has(id)),
      jaccardSimilarity: j === null ? null : Math.round(j * 1000) / 10,
      isNonBinding: bothEmpty && run.universeCount > 0,
      stabilityNote: bothEmpty
        ? 'Neither scenario produced qualifying strategies. Shortlist stability cannot be meaningfully assessed.'
        : undefined,
    };
  });
}

export function runTwoVarSensitivity(params: {
  state: ResearchWorkspaceState;
  baseMethodology: ScreeningMethodology;
  asOfDate: string;
  rowCriterionId: string;
  rowThresholds: number[];
  colCriterionId: string;
  colThresholds: number[];
}): Array<{ rowVal: number; cells: Array<{ colVal: number; qualifyingCount: number }> }> {
  return params.rowThresholds.map((rowVal) => ({
    rowVal,
    cells: params.colThresholds.map((colVal) => {
      let root = patchCriterionThreshold(params.baseMethodology.rootGroup, params.rowCriterionId, rowVal);
      root = patchCriterionThreshold(root, params.colCriterionId, colVal);
      const run = runQuantitativeScreen({
        state: params.state,
        methodology: { ...params.baseMethodology, rootGroup: root },
        asOfDate: params.asOfDate,
      });
      return {
        colVal,
        qualifyingCount: run.passedCount,
      };
    }),
  }));
}

export function compareScreeningRuns(runA: ScreeningRunSnapshot, runB: ScreeningRunSnapshot) {
  const mapA = new Map(runA.results.map((r) => [r.strategyId, r]));
  const mapB = new Map(runB.results.map((r) => [r.strategyId, r]));
  const addedStrategies: string[] = [];
  const removedStrategies: string[] = [];
  const changedClassifications: Array<{ strategyId: string; name: string; from: ScreeningOutcomeStatus; to: ScreeningOutcomeStatus }> = [];

  mapB.forEach((b, id) => {
    const a = mapA.get(id);
    if (!a) addedStrategies.push(b.officialName);
    else if (a.outcome !== b.outcome) {
      changedClassifications.push({ strategyId: id, name: b.officialName, from: a.outcome, to: b.outcome });
    }
  });
  mapA.forEach((a, id) => {
    if (!mapB.has(id)) removedStrategies.push(a.officialName);
  });

  const j = computeJaccardSimilarity(
    runA.results.filter((r) => r.outcome === 'passed').map((r) => r.strategyId),
    runB.results.filter((r) => r.outcome === 'passed').map((r) => r.strategyId)
  );
  const currencyChanged = runA.reportingCurrency !== runB.reportingCurrency;
  const asOfDateChanged = runA.asOfDate !== runB.asOfDate;
  const benchmarkChanged = (runA.benchmarkId || null) !== (runB.benchmarkId || null);
  const methodologyChanged =
    runA.methodologyVersion !== runB.methodologyVersion ||
    runA.methodologyId !== runB.methodologyId;
  const engineChanged = runA.engineVersion !== runB.engineVersion;

  return {
    addedStrategies,
    removedStrategies,
    changedClassifications,
    methodologyChanged,
    currencyChanged,
    asOfDateChanged,
    benchmarkChanged,
    engineChanged,
    jaccardShortlist: j === null ? null : Math.round(j * 1000) / 10,
  };
}

/**
 * Section 4.3 — Detects whether edits to a ScreeningMethodology represent material changes
 * requiring a new immutable methodology version.
 */
export function detectMaterialMethodologyChange(
  prev: ScreeningMethodology,
  next: ScreeningMethodology
): string[] {
  const flattenCriteria = (group: ScreeningLogicGroup): ScreeningCriterion[] => {
    const out: ScreeningCriterion[] = [...(group.criteria || [])];
    for (const ng of group.nestedGroups || []) {
      out.push(...flattenCriteria(ng));
    }
    return out;
  };
  const reasons: string[] = [];
  if (prev.reportingCurrency !== next.reportingCurrency) reasons.push('Reporting currency changed');
  if ((prev.benchmarkId || null) !== (next.benchmarkId || null)) reasons.push('Benchmark changed');
  if (prev.frequency !== next.frequency) reasons.push('Return frequency changed');
  if ((prev.riskFreeRatePct ?? null) !== (next.riskFreeRatePct ?? null)) reasons.push('Risk-free rate changed');

  const prevFlat = flattenCriteria(prev.rootGroup);
  const nextFlat = flattenCriteria(next.rootGroup);
  if (prevFlat.length !== nextFlat.length) {
    reasons.push('Rule count changed');
  } else {
    const prevById = new Map(prevFlat.map((c) => [c.criterionId, c]));
    for (const nc of nextFlat) {
      const pc = prevById.get(nc.criterionId);
      if (!pc) {
        reasons.push(`Criterion added/replaced: ${nc.label}`);
        continue;
      }
      if (pc.enabled !== nc.enabled) reasons.push(`Rule enabled state changed: ${nc.label}`);
      if (pc.mandatory !== nc.mandatory) reasons.push(`Rule mandatory flag changed: ${nc.label}`);
      if (pc.operator !== nc.operator || pc.value !== nc.value || pc.upperValue !== nc.upperValue) {
        reasons.push(`Rule threshold changed: ${nc.label}`);
      }
      if (pc.missingPolicy !== nc.missingPolicy) reasons.push(`Missing-data policy changed: ${nc.label}`);
    }
  }
  return reasons;
}

export function createNewMethodologyVersion(
  prev: ScreeningMethodology,
  updated: ScreeningMethodology,
  changeSummary?: string,
  nowIso: string = new Date().toISOString()
): ScreeningMethodology {
  const changes = detectMaterialMethodologyChange(prev, updated);
  if (changes.length === 0) {
    return { ...updated, updatedAt: nowIso };
  }
  const summaryNote = changeSummary || changes.join('; ');
  return {
    ...updated,
    version: prev.version + 1,
    isTemplate: false,
    modifiedFromTemplate: prev.isTemplate ? true : updated.modifiedFromTemplate,
    assumptions: updated.assumptions.includes(`v${prev.version + 1} change: ${summaryNote}`)
      ? updated.assumptions
      : [...updated.assumptions, `v${prev.version + 1} change: ${summaryNote}`],
    updatedAt: nowIso,
  };
}

import * as XLSX from 'xlsx';
import type {
  BrinsonSegmentInput,
  ResearchWorkspaceState,
  ScreeningRunSnapshot,
  StrategyFinancialMetrics,
} from '../../types/research';
import {
  DEFAULT_STRESS_PERIODS,
  FLAGSHIP_RESEARCH_PROJECT,
  RESEARCH_SOURCE_HIERARCHY,
} from '../../data/researchCandidates';
import { computeFundAgeYears } from '../researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from './researchQuality';
import { buildStrategyEvidenceChecklist, computeResearchReadinessSummary } from './researchEvidence';
import {
  computeBrinsonFachlerAttribution,
  computePortfolioConcentration,
  computeWeightedHoldingsOverlap,
  selectPointInTimeHoldings,
  summarizeActiveVsPassive,
} from './attributionAndPortfolio';
import {
  buildWeightScenarios,
  compareShortlistStability,
  computeSpearmanRankCorrelation,
  DEFAULT_ACTIVE_SCORE_MODEL,
  DEFAULT_PASSIVE_SCORE_MODEL,
  runResearchScoring,
  type StrategyScoreInput,
} from './researchScoring';
import { computeRollingMonthlySeries, evaluateStressPeriods } from './comparisonEngine';
import { generateDeterministicInsights, generateDueDiligenceQuestions } from './investmentInsights';
import { computeStrategyMetrics } from './financialMetrics';

const sanitizeXlsxText = (raw: string): string => (/^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw);

type SheetCell = string | number | XLSX.CellObject;

const safe = (val: unknown): string | number => {
  if (val === null || val === undefined || val === '') return 'N/A';
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 10000) / 10000 : 'N/A';
  return sanitizeXlsxText(String(val));
};

/** Stores a percentage (e.g. 12.5 for 12.5%) as Excel numeric decimal 0.125 with 0.00% display format. */
const numPct = (val: number | null | undefined): SheetCell => {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return { t: 'n', v: Math.round((val / 100) * 1e6) / 1e6, z: '0.00%' };
};

const numRaw = (val: number | null | undefined, digits = 4): SheetCell => {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  const factor = Math.pow(10, digits);
  return { t: 'n', v: Math.round(val * factor) / factor };
};

function makeSheet(rows: Array<Array<SheetCell>>, colWidths?: number[]): XLSX.WorkSheet {
  const safeRows = rows.length > 0 ? rows : [['Notice'], ['No data available for this sheet as of the export date.']];
  const ws = XLSX.utils.aoa_to_sheet(safeRows);
  if (colWidths && colWidths.length > 0) {
    ws['!cols'] = colWidths.map((wch) => ({ wch }));
  } else if (safeRows[0]) {
    ws['!cols'] = safeRows[0].map((h) => {
      const label = typeof h === 'object' && h !== null ? String(h.v ?? '') : String(h);
      return { wch: Math.max(14, Math.min(44, label.length + 6)) };
    });
  }
  if (safeRows.length > 1 && safeRows[0].length > 0) {
    const lastCol = XLSX.utils.encode_col(safeRows[0].length - 1);
    ws['!autofilter'] = { ref: `A1:${lastCol}${safeRows.length}` };
  }
  if (safeRows.length > 0) {
    (ws as XLSX.WorkSheet & { '!views'?: Array<Record<string, unknown>> })['!views'] = [
      { state: 'frozen', ySplit: 1 },
    ];
  }
  return ws;
}

export interface Phase3WorkbookParams {
  state: ResearchWorkspaceState;
  activeRun?: ScreeningRunSnapshot | null;
  selectedStrategyIds?: string[];
  brinsonSegments?: BrinsonSegmentInput[];
  scoringMode?: 'active' | 'passive';
  allowSmallSample?: boolean;
  asOfDate?: string;
}

export const PHASE3_WORKBOOK_SHEET_NAMES = [
  '01_Read_Me',
  '02_Executive_Summary',
  '03_Mandate_And_Scope',
  '04_Discovery_Leads',
  '05_Strategy_Universe',
  '06_Share_Classes',
  '07_Evidence_Checklist',
  '08_UK_Accessibility',
  '09_Screening_Summary',
  '10_Screening_Reconcile',
  '11_Returns_Comparison',
  '12_Rolling_Returns',
  '13_Risk_And_Drawdowns',
  '14_Stress_Periods',
  '15_Benchmark_Relative',
  '16_Brinson_Attribution',
  '17_Holdings_PIT',
  '18_Concentration_HHI',
  '19_Holdings_Overlap',
  '20_Fees_And_Costs',
  '21_Active_vs_Passive',
  '22_Research_Score',
  '23_Weight_Sensitivity',
  '24_Insights_And_Notes',
  '25_Analyst_Findings',
  '26_Due_Diligence_Qs',
  '27_Methodology',
] as const;

/**
 * Generates the complete 27-sheet Phase 3 Institutional Investment Research Workbook (.xlsx).
 * Preserves Phase 2's 17-sheet screening workbook separately in utils/research/researchExports.ts.
 * Never fabricates missing data; exports missing observations strictly as "N/A".
 */
export function buildPhase3ResearchWorkbookBytes(params: Phase3WorkbookParams): Uint8Array {
  const {
    state,
    activeRun = null,
    selectedStrategyIds,
    brinsonSegments = [],
    scoringMode = 'active',
    allowSmallSample = false,
  } = params;

  const latestRun = activeRun || (state.screeningRuns && state.screeningRuns[0]) || null;
  const asOfDate = params.asOfDate || latestRun?.asOfDate || new Date().toISOString().slice(0, 10);
  const asOfDateObj = new Date(`${asOfDate}T00:00:00Z`);
  const reportingCurrency = latestRun?.reportingCurrency || state.preferences.defaultCurrency || 'GBP';
  const benchmark =
    (state.benchmarks || []).find((b) => b.benchmarkId === latestRun?.benchmarkId) ||
    (state.benchmarks || [])[0] ||
    undefined;
  const dates = computeResearchDateSummary(state, asOfDate);
  const audit = computeResearchAudit(state);
  const readiness = computeResearchReadinessSummary(state, asOfDate);
  const mandate = state.mandates.find((m) => m.isFlagship) || state.mandates[0];
  const nowIso = new Date().toISOString();

  const metricsMap = new Map<string, StrategyFinancialMetrics>();
  for (const s of state.strategies) {
    const runMatch = latestRun?.results.find((r) => r.strategyId === s.strategyId);
    if (runMatch) {
      metricsMap.set(s.strategyId, runMatch.metrics);
    } else {
      const shareClass = state.shareClasses.find((sc) => sc.strategyId === s.strategyId);
      const navSeries = shareClass ? state.navSeries?.[shareClass.shareClassId] : undefined;
      metricsMap.set(
        s.strategyId,
        computeStrategyMetrics({
          strategy: s,
          shareClass,
          navSeries,
          benchmark,
          fxRates: state.historicalFx || [],
          reportingCurrency,
          asOfDate,
          riskFreeRatePct: latestRun?.riskFreeRatePct ?? state.riskFreeRatePct ?? null,
          frequency: latestRun?.frequency || 'monthly',
        })
      );
    }
  }

  const comparedStrategies =
    selectedStrategyIds && selectedStrategyIds.length > 0
      ? state.strategies.filter((s) => selectedStrategyIds.includes(s.strategyId))
      : state.strategies;

  const scoreModel = scoringMode === 'passive' ? DEFAULT_PASSIVE_SCORE_MODEL : DEFAULT_ACTIVE_SCORE_MODEL;
  const scoreInputs: StrategyScoreInput[] = comparedStrategies.map((s) => {
    const m = metricsMap.get(s.strategyId)!;
    const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
    return {
      strategyId: s.strategyId,
      officialName: s.officialName,
      activePassive: s.activePassive,
      metrics: m,
      ongoingChargesPct: sc?.ongoingChargesPct ?? null,
      transactionCostsPct: sc?.transactionCostsPct ?? null,
    };
  });
  const scoreOutput = runResearchScoring({
    items: scoreInputs,
    model: scoreModel,
    allowSmallSample,
  });

  const wb = XLSX.utils.book_new();

  // 01_Read_Me
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Field', 'Value'],
        ['Report Title', `${FLAGSHIP_RESEARCH_PROJECT.title} — Phase 3 Research Workbook`],
        ['Report Subtitle', FLAGSHIP_RESEARCH_PROJECT.subtitle],
        ['Draft Status', 'DRAFT — RESEARCH IN PROGRESS'],
        ['Author', FLAGSHIP_RESEARCH_PROJECT.author],
        ['Export Timestamp (UTC)', nowIso],
        ['Research As-Of Date', safe(asOfDate)],
        ['Reporting Currency', safe(reportingCurrency)],
        ['Dataset Version', safe(state.datasetVersion ?? 1)],
        ['Publication Version', safe(state.publicationVersion ?? 'draft')],
        ['Screening Snapshot ID', safe(latestRun?.runId)],
        ['Methodology Version', safe(latestRun?.methodologyVersion != null ? `v${latestRun.methodologyVersion}` : 'N/A')],
        ['Latest NAV Date', safe(dates.latestNavDate)],
        ['Latest Benchmark Date', safe(dates.latestBenchmarkDate)],
        ['Latest FX Date', safe(dates.latestFxDate)],
        ['Benchmark Used', safe(benchmark?.name || latestRun?.benchmarkId || 'Not configured')],
        ['Risk-Free Rate', numPct(latestRun?.riskFreeRatePct ?? state.riskFreeRatePct)],
        ['Risk-Free Rate Source', safe(latestRun?.riskFreeRateSource || state.riskFreeRateSource || 'Not configured')],
        ['Total Strategies', state.strategies.length],
        ['Total Share Classes', state.shareClasses.length],
        ['Discovery Leads (Unverified Queue)', (state.discoveryLeads || []).length],
        ['Workbook Sheet Count', PHASE3_WORKBOOK_SHEET_NAMES.length],
        ['Missing-Data Rule', 'Strictly exported as N/A. Zero is used only for a verified numerical zero.'],
        ['Percentage Storage Rule', 'Stored as numeric decimal with Excel format 0.00% (e.g. 12.50% stored as 0.125).'],
        ['FX Safety Rule', 'Missing historical FX outputs N/A for non-native reporting currency metrics.'],
        ['Fee Rule', 'Historical NAV returns are assumed net of OCF. OCF is never deducted twice.'],
        ['Independence Disclaimer', FLAGSHIP_RESEARCH_PROJECT.independenceDisclaimer],
      ],
      [36, 86]
    ),
    '01_Read_Me'
  );

  // 02_Executive_Summary
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Metric / Dimension', 'Current Value', 'Interpretation / Note'],
        ['Project Status', 'DRAFT — RESEARCH IN PROGRESS', 'Ongoing independent research; not final investment advice.'],
        ['Preliminary Discovery Leads', readiness.discoveredLeadsCount, 'Unverified candidate names queued for document verification.'],
        ['Verified Strategies in Universe', readiness.verifiedStrategiesCount, 'Strategies carrying verified classification evidence.'],
        ['Total Strategies in Universe', readiness.totalStrategiesCount, 'Level 1 strategies currently loaded in workspace.'],
        ['Share Classes Loaded', readiness.eligibleShareClassesCount, 'Level 2 share classes currently tracked.'],
        ['Strategies with >= 5Y History', readiness.withSufficientHistoryCount, 'Computed point-in-time as of research date.'],
        ['Verified UK Accessible', readiness.verifiedUkAccessibleCount, 'Requires dated FCA / prospectus evidence.'],
        ['Historical FX Series Points', readiness.hasHistoricalFxCount, 'Date-aligned FX points available for reporting currency conversion.'],
        ['Benchmarks Loaded', readiness.benchmarksCount, 'Benchmarks with non-empty historical observation series.'],
        ['Strategies with Verified Fees (OCF)', readiness.withVerifiedFeesCount, 'Missing OCF is never assumed to be 0%.'],
        ['Strategies with Holdings Snapshots', readiness.withHoldingsCount, 'Point-in-time snapshots published on or before as-of date.'],
        ['Shortlisted Strategies', readiness.shortlistedCount, 'Carried forward from screening snapshots.'],
        ['Audit Total Unique Findings', audit.summary.totalFindings, `${audit.summary.criticalErrors} critical, ${audit.summary.warnings} warnings.`],
        [
          'Mandate Compliant Screening Run',
          latestRun?.overrideMetadata?.isOverride ? 'No (Rule Override Active)' : latestRun ? 'Yes' : 'N/A',
          latestRun?.overrideMetadata?.justification || 'Standard methodology execution.',
        ],
      ],
      [36, 28, 62]
    ),
    '02_Executive_Summary'
  );

  // 03_Mandate_And_Scope
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Section', 'Detail'],
        ['Project Title', FLAGSHIP_RESEARCH_PROJECT.title],
        ['Subtitle', FLAGSHIP_RESEARCH_PROJECT.subtitle],
        ['Primary Research Question', FLAGSHIP_RESEARCH_PROJECT.primaryQuestion],
        ['Reporting Currency', FLAGSHIP_RESEARCH_PROJECT.reportingCurrency],
        ['Investment Horizon', FLAGSHIP_RESEARCH_PROJECT.horizon],
        ['Geography', FLAGSHIP_RESEARCH_PROJECT.geography],
        ['Asset Class', FLAGSHIP_RESEARCH_PROJECT.assetClass],
        ['Active Mandate Name', safe(mandate?.name)],
        ['Active Mandate Objective', safe(mandate?.researchObjective)],
        ...FLAGSHIP_RESEARCH_PROJECT.secondaryQuestions.map((q, idx) => [`Secondary Question ${idx + 1}`, q]),
      ],
      [30, 96]
    ),
    '03_Mandate_And_Scope'
  );

  // 04_Discovery_Leads
  const leads = state.discoveryLeads || [];
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Lead ID', 'Candidate Name', 'Expected Provider', 'Expected Structure', 'Expected Focus', 'Broad Regional Flag', 'Verification Status', 'Official URL', 'Notes'],
      ...leads.map((l) => [
        safe(l.leadId),
        safe(l.candidateName),
        safe(l.expectedProvider),
        safe(l.expectedStructure),
        safe(l.expectedFocus),
        l.isBroadRegionalMandate ? 'Yes — Broad Regional' : 'No',
        safe(l.verificationStatus),
        safe(l.officialUrl),
        safe(l.notes || l.mandateFitNote),
      ]),
    ]),
    '04_Discovery_Leads'
  );

  // 05_Strategy_Universe
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Management Company', 'Category', 'Active/Passive', 'Legal Structure', 'Domicile', 'Inception Date', 'Age (Yrs)', 'UK Accessibility', 'Evidence Status', 'Source Provider'],
      ...state.strategies.map((s) => [
        safe(s.strategyId),
        safe(s.officialName),
        safe(s.managementCompany),
        safe(s.category),
        safe(s.activePassive),
        safe(s.legalStructure),
        safe(s.domicile),
        safe(s.inceptionDate),
        numRaw(computeFundAgeYears(s.inceptionDate, asOfDateObj), 2),
        safe(s.accessibilityStatus),
        safe(s.verificationStatus),
        safe(s.sourceProvider),
      ]),
    ]),
    '05_Strategy_Universe'
  );

  // 06_Share_Classes
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Share Class ID', 'Strategy ID', 'Name', 'ISIN', 'Currency', 'Hedging', 'Distribution', 'Plan Type', 'OCF / TER', 'Entry Charge', 'Exit Charge', 'Min Investment', 'Availability'],
      ...state.shareClasses.map((sc) => [
        safe(sc.shareClassId),
        safe(sc.strategyId),
        safe(sc.shareClassName),
        safe(sc.isin),
        safe(sc.shareClassCurrency),
        safe(sc.hedgingStatus),
        safe(sc.distributionPolicy),
        safe(sc.planType),
        numPct(sc.ongoingChargesPct),
        numPct(sc.entryChargePct),
        numPct(sc.exitChargePct),
        safe(sc.minInitialInvestment),
        safe(sc.availabilityStatus),
      ]),
    ]),
    '06_Share_Classes'
  );

  // 07_Evidence_Checklist (33 items per strategy)
  const evidenceRows: Array<Array<SheetCell>> = [
    ['Strategy ID', 'Strategy Name', 'Group', 'Evidence Item', 'Required', 'Status', 'Source URL', 'As-Of Date', 'Detail'],
  ];
  for (const s of state.strategies) {
    const items = buildStrategyEvidenceChecklist({ strategy: s, state, asOfDate }).items;
    for (const item of items) {
      evidenceRows.push([
        safe(s.strategyId),
        safe(s.officialName),
        safe(item.group),
        safe(item.label),
        item.requiredForReadiness ? 'Required' : 'Optional',
        safe(item.status),
        safe(item.sourceUrl),
        safe(item.asOfDate),
        safe(item.detail),
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(evidenceRows), '07_Evidence_Checklist');

  // 08_UK_Accessibility
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Domicile', 'Legal Structure', 'Accessibility Status', 'Evidence Classification', 'Notes'],
      ...state.strategies.map((s) => [
        safe(s.strategyId),
        safe(s.officialName),
        safe(s.domicile),
        safe(s.legalStructure),
        safe(s.accessibilityStatus),
        safe(s.verificationStatus),
        safe(s.accessibilityNotes || 'Primary FCA / prospectus evidence required'),
      ]),
    ]),
    '08_UK_Accessibility'
  );

  // 09_Screening_Summary
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Run ID', 'Display Title', 'As-Of Date', 'Currency', 'Universe', 'Passed', 'Excluded', 'Insufficient Data', 'Pending Review', 'Sequential Passed', 'Sequential Excluded', 'Sequential Insufficient', 'Override Active'],
      ...(state.screeningRuns || []).map((r) => [
        safe(r.runId),
        safe(r.displayTitle || r.methodologyName),
        safe(r.asOfDate),
        safe(r.reportingCurrency),
        r.universeCount,
        r.passedCount,
        r.excludedCount,
        r.insufficientDataCount,
        r.pendingReviewCount,
        safe(r.sequentialSummary?.passedCount),
        safe(r.sequentialSummary?.excludedCount),
        safe(r.sequentialSummary?.insufficientDataCount),
        r.overrideMetadata?.isOverride ? 'Yes' : 'No',
      ]),
    ]),
    '09_Screening_Summary'
  );

  // 10_Screening_Reconcile
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Overall Outcome', 'Sequential Outcome', 'Sequential Stop Stage', 'Match?', 'Reconciliation Note'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        safe(r.outcome),
        safe(r.sequentialOutcome || r.outcome),
        safe(r.sequentialStopStage),
        (r.sequentialOutcome || r.outcome) === r.outcome ? 'Yes' : 'No',
        safe(r.reconciliationNote || 'Aligned'),
      ]),
    ]),
    '10_Screening_Reconcile'
  );

  // 11_Returns_Comparison
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Currency', 'FX Status', 'Obs Count', 'Start Date', 'End Date', '1Y Return', '3Y CAGR', '5Y CAGR', 'Annualised Vol', 'Sharpe Ratio', 'Sortino Ratio', 'Max Drawdown'],
      ...comparedStrategies.map((s) => {
        const m = metricsMap.get(s.strategyId)!;
        return [
          safe(s.strategyId),
          safe(s.officialName),
          safe(m.reportingCurrency),
          safe(m.fxStatus),
          m.observationCount,
          safe(m.startDate),
          safe(m.endDate),
          numPct(m.return1Y),
          numPct(m.cagr3Y),
          numPct(m.cagr5Y),
          numPct(m.annualisedVolatilityPct),
          numRaw(m.sharpeRatio, 2),
          numRaw(m.sortinoRatio, 2),
          numPct(m.drawdown.maxDrawdownPct),
        ];
      }),
    ]),
    '11_Returns_Comparison'
  );

  // 12_Rolling_Returns
  const rollingRows: Array<Array<SheetCell>> = [
    ['Strategy ID', 'Official Name', 'Window', 'Valid Windows', 'Median Annualised', 'Min Annualised', 'Max Annualised', '25th Pct', '75th Pct', 'Note'],
  ];
  for (const s of comparedStrategies) {
    const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
    const nav = sc ? state.navSeries?.[sc.shareClassId] : undefined;
    const pts = (nav?.observations || [])
      .filter((o) => o.date.slice(0, 10) <= asOfDate)
      .map((o) => ({ date: o.date.slice(0, 10), value: o.nav }));
    if (pts.length >= 13) {
      const r1 = computeRollingMonthlySeries(pts, 12);
      const r3 = computeRollingMonthlySeries(pts, 36);
      const r5 = computeRollingMonthlySeries(pts, 60);
      for (const [label, stats] of [
        ['1Y (12m)', r1],
        ['3Y (36m)', r3],
        ['5Y (60m)', r5],
      ] as const) {
        rollingRows.push([
          safe(s.strategyId),
          safe(s.officialName),
          label,
          stats.validWindowsCount,
          numPct(stats.medianPct),
          numPct(stats.minPct),
          numPct(stats.maxPct),
          numPct(stats.p25Pct),
          numPct(stats.p75Pct),
          stats.overlappingDisclosure,
        ]);
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(rollingRows), '12_Rolling_Returns');

  // 13_Risk_And_Drawdowns
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
        ['Strategy ID', 'Official Name', 'Max Drawdown', 'Peak Date', 'Trough Date', 'Recovery Date', 'Avg Drawdown', 'Downside Dev (MAR 0%)', 'VaR 95% (Monthly)', 'CVaR 95% (Monthly)', 'Calmar Ratio', 'Omega Ratio'],
      ...comparedStrategies.map((s) => {
        const m = metricsMap.get(s.strategyId)!;
        return [
          safe(s.strategyId),
          safe(s.officialName),
          numPct(m.drawdown.maxDrawdownPct),
          safe(m.drawdown.peakDate),
          safe(m.drawdown.troughDate),
          safe(m.drawdown.recoveryDate),
          numPct(m.drawdown.avgDrawdownPct),
          numPct(m.downsideDeviationPct),
          numPct(m.var95Pct),
          numPct(m.cvar95Pct),
          numRaw(m.calmarRatio, 2),
          numRaw(m.omegaRatio, 2),
        ];
      }),
    ]),
    '13_Risk_And_Drawdowns'
  );

  // 14_Stress_Periods
  const stressRows: Array<Array<SheetCell>> = [
    ['Strategy ID', 'Official Name', 'Stress Window', 'Start', 'End', 'Available?', 'Cumulative Return', 'Benchmark Return', 'Max Drawdown', 'Note'],
  ];
  for (const s of comparedStrategies) {
    const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
    const nav = sc ? state.navSeries?.[sc.shareClassId] : undefined;
    const pts = (nav?.observations || [])
      .filter((o) => o.date.slice(0, 10) <= asOfDate)
      .map((o) => ({ date: o.date.slice(0, 10), value: o.nav }));
    const benchPts = (benchmark?.observations || [])
      .filter((o) => o.date.slice(0, 10) <= asOfDate)
      .map((o) => ({ date: o.date.slice(0, 10), value: o.value }));
    const evaluated = evaluateStressPeriods(pts, DEFAULT_STRESS_PERIODS, benchPts);
    for (const ev of evaluated) {
      stressRows.push([
        safe(s.strategyId),
        safe(s.officialName),
        safe(ev.label),
        safe(ev.startDate),
        safe(ev.endDate),
        ev.available ? 'Yes' : 'No',
        numPct(ev.fundReturnPct),
        numPct(ev.benchmarkReturnPct),
        numPct(ev.maxDrawdownPct),
        safe(ev.note),
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(stressRows), '14_Stress_Periods');

  // 15_Benchmark_Relative
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Benchmark', 'Paired Obs', 'Alpha (Ann.)', 'Beta', 'R-Squared', 'Tracking Error', 'Information Ratio', 'Avg Excess Return', 'Upside Capture', 'Downside Capture'],
      ...comparedStrategies.map((s) => {
        const m = metricsMap.get(s.strategyId)!;
        return [
          safe(s.strategyId),
          safe(s.officialName),
          safe(benchmark?.name || 'Not configured'),
          m.pairedObservationCount,
          numPct(m.jensensAlphaPct),
          numRaw(m.beta, 2),
          numRaw(m.correlation, 3),
          numPct(m.trackingErrorPct),
          numRaw(m.informationRatio, 2),
          numPct(m.avgExcessReturnPct),
          numPct(m.upsideCapturePct),
          numPct(m.downsideCapturePct),
        ];
      }),
    ]),
    '15_Benchmark_Relative'
  );

  // 16_Brinson_Attribution
  const brinson = computeBrinsonFachlerAttribution(brinsonSegments);
  const brinsonRows: Array<Array<SheetCell>> = [
    ['Segment', 'Portfolio Weight', 'Benchmark Weight', 'Portfolio Return', 'Benchmark Return', 'Allocation Effect', 'Selection Effect', 'Interaction Effect', 'Total Effect'],
    ...brinson.rows.map((r) => [
      safe(r.segment),
      numPct(r.portfolioWeightPct),
      numPct(r.benchmarkWeightPct),
      numPct(r.portfolioReturnPct),
      numPct(r.benchmarkReturnPct),
      numPct(r.allocationPct),
      numPct(r.selectionPct),
      numPct(r.interactionPct),
      numPct(r.totalEffectPct),
    ]),
  ];
  if (brinson.available) {
    brinsonRows.push([
      'TOTAL RECONCILIATION',
      'N/A',
      'N/A',
      numPct(brinson.totalPortfolioReturn),
      numPct(brinson.totalBenchmarkReturn),
      numPct(brinson.totalAllocation),
      numPct(brinson.totalSelection),
      numPct(brinson.totalInteraction),
      numPct(brinson.totalActiveReturn),
    ]);
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(brinsonRows), '16_Brinson_Attribution');

  // 17_Holdings_PIT
  const holdingsRows: Array<Array<SheetCell>> = [
    ['Strategy ID', 'Disclosure Date', 'Publication Date', 'Identifier', 'Security Name', 'Weight', 'Sector', 'Geography', 'Market Cap', 'Source'],
  ];
  for (const s of comparedStrategies) {
    const snap = selectPointInTimeHoldings(state.holdingsSnapshots || [], s.strategyId, asOfDate);
    if (snap) {
      for (const h of snap.holdings) {
        holdingsRows.push([
          safe(s.strategyId),
          safe(snap.disclosureDate),
          safe(snap.publicationDate),
          safe(h.identifier),
          safe(h.securityName),
          numPct(h.weightPct),
          safe(h.sector),
          safe(h.geography),
          safe(h.marketCapBucket),
          safe(snap.sourceProvider),
        ]);
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(holdingsRows), '17_Holdings_PIT');

  // 18_Concentration_HHI
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Disclosure Date', 'Weight Coverage', 'Top 10 Weight', 'HHI (0-1)', 'Effective Holdings (1/HHI)', 'Suppressed?', 'Note'],
      ...comparedStrategies.map((s) => {
        const snap = selectPointInTimeHoldings(state.holdingsSnapshots || [], s.strategyId, asOfDate);
        const conc = computePortfolioConcentration(snap);
        return [
          safe(s.strategyId),
          safe(s.officialName),
          safe(snap?.disclosureDate),
          numPct(conc.disclosedCoveragePct),
          numPct(conc.top10Pct),
          numRaw(conc.hhi, 4),
          numRaw(conc.effectiveNumberOfHoldings, 1),
          conc.available && conc.hhi === null ? 'Yes' : 'No',
          safe(conc.warning || (conc.available ? 'Complete PIT holdings' : 'No holdings disclosure loaded')),
        ];
      }),
    ]),
    '18_Concentration_HHI'
  );

  // 19_Holdings_Overlap
  const overlapRows: Array<Array<SheetCell>> = [
    ['Strategy A', 'Strategy B', 'Weighted Overlap', 'Common Positions', 'Coverage A', 'Coverage B', 'Lower Bound?', 'Note'],
  ];
  for (let i = 0; i < comparedStrategies.length; i++) {
    for (let j = i + 1; j < comparedStrategies.length; j++) {
      const a = selectPointInTimeHoldings(state.holdingsSnapshots || [], comparedStrategies[i].strategyId, asOfDate);
      const b = selectPointInTimeHoldings(state.holdingsSnapshots || [], comparedStrategies[j].strategyId, asOfDate);
      const ov = computeWeightedHoldingsOverlap(a, b);
      overlapRows.push([
        safe(comparedStrategies[i].officialName),
        safe(comparedStrategies[j].officialName),
        numPct(ov.weightedOverlapPct),
        ov.commonCount,
        numPct(ov.coverageAPct),
        numPct(ov.coverageBPct),
        ov.isLowerBound ? 'Yes' : 'No',
        safe(ov.note),
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(overlapRows), '19_Holdings_Overlap');

  // 20_Fees_And_Costs
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Share Class', 'OCF / TER', 'Entry Charge', 'Exit Charge', 'Double-Deduction Policy'],
      ...comparedStrategies.map((s) => {
        const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
        return [
          safe(s.strategyId),
          safe(s.officialName),
          safe(sc?.shareClassName),
          numPct(sc?.ongoingChargesPct),
          numPct(sc?.entryChargePct),
          numPct(sc?.exitChargePct),
          'Historical NAV returns are net of OCF; fees are never deducted twice.',
        ];
      }),
    ]),
    '20_Fees_And_Costs'
  );

  // 21_Active_vs_Passive
  const avp = summarizeActiveVsPassive(
    comparedStrategies.map((s) => ({
      activePassive: s.activePassive,
      ongoingChargesPct: state.shareClasses.find((c) => c.strategyId === s.strategyId)?.ongoingChargesPct ?? null,
      metrics: metricsMap.get(s.strategyId)!,
    }))
  );
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Metric', 'Active', 'Passive', 'Disclosure'],
      ['Strategy Count', avp.activeCount, avp.passiveCount, avp.disclosure],
      ['Median OCF', numPct(avp.activeMedianOcfPct), numPct(avp.passiveMedianOcfPct), 'Missing OCF excluded from median.'],
      ['Median 3Y CAGR', numPct(avp.activeMedianCagr3YPct), numPct(avp.passiveMedianCagr3YPct), `Reporting currency: ${reportingCurrency}`],
      ['Median Max Drawdown', numPct(avp.activeMedianMaxDdPct), numPct(avp.passiveMedianMaxDdPct), 'Peak-to-trough percentage drawdown.'],
      ['% Active Beating Passive Median (3Y)', numPct(avp.pctActiveBeatingPassive3Y), 'N/A', 'Requires at least 1 passive strategy with 3Y CAGR.'],
    ]),
    '21_Active_vs_Passive'
  );

  // 22_Research_Score
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Official Name', 'Model', 'Composite Score', 'Rank', 'Classification', 'Provisional?', 'Available Weight', 'Missing Weight', 'Explanation'],
      ...scoreOutput.results.map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        safe(scoreModel.name),
        numRaw(r.compositeScore, 1),
        safe(r.rank),
        safe(r.classification),
        r.isProvisional ? 'Yes' : 'No',
        numPct(r.availableWeightPct),
        numPct(r.missingWeightPct),
        safe(r.explanation),
      ]),
    ]),
    '22_Research_Score'
  );

  // 23_Weight_Sensitivity
  const scenarios = buildWeightScenarios();
  const baseRanks = scoreOutput.results
    .filter((r) => r.rank !== null)
    .sort((a, b) => a.rank! - b.rank!)
    .map((r) => ({ id: r.strategyId, rank: r.rank! }));
  const sensRows: Array<Array<SheetCell>> = [
    ['Scenario', 'Spearman Rank Correlation vs Base', 'Top-3 Shortlist Overlap (Jaccard)', 'Suppressed?'],
  ];
  for (const sc of scenarios) {
    const scenarioModel = {
      ...scoreModel,
      pillars: scoreModel.pillars.map((p) => ({
        ...p,
        weightPct: sc.weights[p.pillarId] ?? p.weightPct,
      })),
    };
    const run = runResearchScoring({ items: scoreInputs, model: scenarioModel, allowSmallSample });
    const scenarioRanks = run.results
      .filter((r) => r.rank !== null)
      .sort((a, b) => a.rank! - b.rank!)
      .map((r) => ({ id: r.strategyId, rank: r.rank! }));
    const spearman = computeSpearmanRankCorrelation(baseRanks, scenarioRanks);
    const jaccard = compareShortlistStability(
      baseRanks.slice(0, 3).map((r) => r.id),
      scenarioRanks.slice(0, 3).map((r) => r.id)
    );
    sensRows.push([
      sc.name,
      numRaw(spearman, 3),
      numPct(jaccard !== null ? jaccard * 100 : null),
      run.suppressed ? 'Yes' : 'No',
    ]);
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(sensRows), '23_Weight_Sensitivity');

  // 24_Insights_And_Notes
  const insightRows: Array<Array<SheetCell>> = [
    ['Strategy', 'Category', 'Origin', 'Observation', 'Evidence', 'Interpretation', 'Alternative Explanation', 'Limitation', 'Follow-Up Question', 'Source Ref'],
  ];
  for (const s of comparedStrategies) {
    const m = metricsMap.get(s.strategyId)!;
    const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
    const insights = generateDeterministicInsights({
      strategyName: s.officialName,
      metrics: m,
      ongoingChargesPct: sc?.ongoingChargesPct ?? null,
      benchmarkName: benchmark?.name,
    });
    for (const ins of insights) {
      insightRows.push([
        safe(s.officialName),
        safe(ins.category),
        safe(ins.origin),
        safe(ins.observation),
        safe(ins.evidence),
        safe(ins.interpretation),
        safe(ins.alternativeExplanation),
        safe(ins.limitation),
        safe(ins.followUpQuestion),
        safe(ins.sourceRef),
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(insightRows), '24_Insights_And_Notes');

  // 25_Analyst_Findings
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Disposition', 'Preliminary View', 'Quantitative Strengths', 'Quantitative Weaknesses', 'Key Uncertainties', 'Missing Documents', 'Approved?', 'Updated At'],
      ...Object.values(state.analystFindings || {}).map((f) => [
        safe(f.strategyId),
        safe(f.disposition),
        safe(f.preliminaryView),
        safe(f.quantitativeStrengths),
        safe(f.quantitativeWeaknesses),
        safe(f.keyUncertainties),
        safe(f.missingDocuments),
        f.approvedByAnalyst ? 'Yes' : 'No',
        safe(f.updatedAt),
      ]),
    ]),
    '25_Analyst_Findings'
  );

  // 26_Due_Diligence_Qs
  const ddqs =
    state.dueDiligenceQuestions && state.dueDiligenceQuestions.length > 0
      ? state.dueDiligenceQuestions
      : generateDueDiligenceQuestions(state, metricsMap);
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Question ID', 'Strategy ID', 'Category', 'Priority', 'Question', 'Triggering Evidence', 'Required Document', 'Answer Status'],
      ...ddqs.map((q) => [
        safe(q.questionId),
        safe(q.strategyId),
        safe(q.category),
        safe(q.priority),
        safe(q.question),
        safe(q.triggeringEvidence),
        safe(q.requiredDocument),
        safe(q.answerStatus),
      ]),
    ]),
    '26_Due_Diligence_Qs'
  );

  // 27_Methodology
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Topic', 'Specification'],
        ['Source Hierarchy', RESEARCH_SOURCE_HIERARCHY.map((s) => `${s.rank}. ${s.source}`).join(' | ')],
        ['Point-in-Time Rule', 'Screening, NAVs, FX, benchmarks, and holdings strictly exclude records dated/published after the research as-of date.'],
        ['FX Handling', 'Native currency returns are never silently relabelled in GBP. Missing/stale FX returns N/A.'],
        ['Attribution Model', 'Brinson-Fachler single-period model reconciling Allocation + Selection + Interaction to active return.'],
        ['HHI Concentration', 'Suppressed when portfolio holdings are incomplete or coverage < 85%.'],
        ['Holdings Overlap', 'Weighted overlap = sum(min(wA, wB)); partial coverage flagged as lower bound.'],
        ['Research Score', 'Peer-relative percentile ranking with average-rank tie handling (neutral 50 when identical). Small sample (<5) suppressed by default.'],
        ['Fee Rule', 'Historical NAV series are assumed net of OCF. Hypothetical fee projections compound multiplicatively.'],
        ['Independence Notice', FLAGSHIP_RESEARCH_PROJECT.independenceDisclaimer],
      ],
      [28, 100]
    ),
    '27_Methodology'
  );

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

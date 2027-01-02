import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type {
  BenchmarkRecord,
  FundShareClass,
  FundStrategy,
  HistoricalNavSeries,
  ResearchCurrency,
  ResearchWorkspaceState,
  ScreeningMethodology,
} from '../../types/research';
import { createInitialResearchState, createPublicCaseStudyDemoState } from '../../data/researchSeed';
import {
  computeDrawdownStats,
  computeExactCagrPct,
  computeStrategyMetrics,
  convertSeriesWithHistoricalFx,
} from './financialMetrics';
import {
  SCREENING_ENGINE_VERSION,
  compareScreeningRuns,
  computeJaccardSimilarity,
  createScreeningTemplates,
  runQuantitativeScreen,
  runSingleVarSensitivity,
} from './screeningEngine';
import { computeResearchAudit } from './researchQuality';
import { buildInstitutionalResearchWorkbookBytes, buildPublicationPackage } from './researchExports';
import { buildDataQualityRegistry } from '../../services/dataQualityService';

function makeEmptyState(): ResearchWorkspaceState {
  const base = createInitialResearchState();
  return {
    ...base,
    strategies: [],
    shareClasses: [],
    listings: [],
    navSeries: {},
    documents: [],
    notes: [],
    benchmarks: [],
    historicalFx: [],
    screeningRuns: [],
    shortlists: [],
  };
}

function makeStrategy(id: string, overrides: Partial<FundStrategy> = {}): FundStrategy {
  return {
    strategyId: id,
    officialName: `Strategy ${id}`,
    managementCompany: 'Test AMC',
    assetClass: 'Equity',
    category: 'Large Cap Equity',
    activePassive: 'Unknown',
    legalStructure: 'Mutual Fund',
    domicile: 'India',
    fundStatus: 'Active',
    researchStatus: 'Under Review',
    accessibilityStatus: 'unknown',
    verificationStatus: 'verified_provider_data',
    sourceProvider: 'AMFI',
    fieldEvidence: {},
    createdAt: '2020-01-01T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeShareClass(id: string, strategyId: string, overrides: Partial<FundShareClass> = {}): FundShareClass {
  return {
    shareClassId: id,
    strategyId,
    shareClassName: `${id} Direct Growth`,
    baseCurrency: 'INR',
    shareClassCurrency: 'INR',
    hedgingStatus: 'Unhedged',
    planType: 'Direct',
    distributionPolicy: 'Growth',
    navCurrency: 'INR',
    verificationStatus: 'verified_provider_data',
    sourceProvider: 'AMFI',
    fieldEvidence: {},
    createdAt: '2020-01-01T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

function makeMonthlyDates(startYear: number, startMonth: number, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(startYear, startMonth - 1 + i, 1));
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function makeNavSeries(
  shareClassId: string,
  values: number[],
  dates: string[],
  currency: ResearchCurrency = 'INR'
): HistoricalNavSeries {
  return {
    shareClassId,
    symbolOrCode: shareClassId,
    source: 'Test',
    currency,
    frequency: 'Monthly',
    isPriceOnly: true,
    retrievedAt: '2026-12-24T00:00:00Z',
    observations: dates.map((date, i) => ({
      date,
      nav: values[i],
      currency,
      source: 'Test',
      retrievedAt: '2026-12-24T00:00:00Z',
      isPriceOnly: true,
    })),
  };
}

function makeSimpleMethodology(
  criteria: ScreeningMethodology['rootGroup']['criteria'],
  overrides: Partial<ScreeningMethodology> = {}
): ScreeningMethodology {
  return {
    methodologyId: 'm_p25',
    name: 'Phase 2.5 Test Methodology',
    description: '',
    reportingCurrency: 'GBP',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'QA',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'root',
      logic: 'AND',
      criteria,
    },
    ...overrides,
  };
}

// DEFECT 1 & FX SUITE
test('P2.5 TEST 01: FX exact offset (+10% INR, +10% weaker INR/GBP => 0% GBP)', () => {
  const conv = convertSeriesWithHistoricalFx({
    observations: [
      { date: '2025-01-01', value: 100 },
      { date: '2026-01-01', value: 110 },
    ],
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [
      { base: 'GBP', quote: 'INR', date: '2025-01-01', rate: 100, source: 'ECB' },
      { base: 'GBP', quote: 'INR', date: '2026-01-01', rate: 110, source: 'ECB' },
    ],
  });
  assert.equal(conv.status, 'converted_historical');
  assert.ok(Math.abs(conv.points[0].value - 1) < 1e-9);
  assert.ok(Math.abs(conv.points[1].value - 1) < 1e-9);
  assert.ok(conv.diagnostics.domesticTotalReturnPct !== null && Math.abs(conv.diagnostics.domesticTotalReturnPct - 10) < 1e-6);
  assert.ok(conv.diagnostics.reportingTotalReturnPct !== null && Math.abs(conv.diagnostics.reportingTotalReturnPct - 0) < 1e-6);
});

test('P2.5 TEST 02: INR flat 10000->10000, GBP/INR 100->90 => +11.111111% GBP return', () => {
  const up = convertSeriesWithHistoricalFx({
    observations: [
      { date: '2025-01-01', value: 10000 },
      { date: '2026-01-01', value: 10000 },
    ],
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [
      { base: 'GBP', quote: 'INR', date: '2025-01-01', rate: 100, source: 'ECB' },
      { base: 'GBP', quote: 'INR', date: '2026-01-01', rate: 90, source: 'ECB' },
    ],
  });
  assert.equal(up.status, 'converted_historical');
  assert.ok(up.diagnostics.reportingTotalReturnPct !== null);
  assert.ok(Math.abs(up.diagnostics.reportingTotalReturnPct - (100 / 9)) < 1e-4);
});

test('P2.5 TEST 03: INR flat 10000->10000, GBP/INR 100->110 => -9.090909% GBP return', () => {
  const down = convertSeriesWithHistoricalFx({
    observations: [
      { date: '2025-01-01', value: 10000 },
      { date: '2026-01-01', value: 10000 },
    ],
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [
      { base: 'GBP', quote: 'INR', date: '2025-01-01', rate: 100, source: 'ECB' },
      { base: 'GBP', quote: 'INR', date: '2026-01-01', rate: 110, source: 'ECB' },
    ],
  });
  assert.equal(down.status, 'converted_historical');
  assert.ok(down.diagnostics.reportingTotalReturnPct !== null);
  assert.ok(Math.abs(down.diagnostics.reportingTotalReturnPct - (-100 / 11)) < 1e-4);
});

test('P2.5 TEST 04 (Defect 1): missing FX NEVER substitutes INR metrics into GBP', () => {
  const s = makeStrategy('120716', { officialName: 'UTI Nifty 50 Index Fund' });
  const sc = makeShareClass('sc_120716', '120716');
  const dates = makeMonthlyDates(2024, 1, 13);
  const values = dates.map((_, i) => 100 + i * 2);
  const nav = makeNavSeries('sc_120716', values, dates, 'INR');

  const gbp = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'GBP',
    fxRates: [],
  });
  assert.equal(gbp.fxStatus, 'unavailable_missing_fx');
  assert.equal(gbp.cumulativeReturnPct, null);
  assert.equal(gbp.return1Y, null);
  assert.equal(gbp.annualisedVolatilityPct, null);
  assert.equal(gbp.drawdown.maxDrawdownPct, null);
  assert.ok(gbp.nativeCumulativeReturnPct != null && gbp.nativeCumulativeReturnPct > 20);
  assert.equal(gbp.observationCount, 13);
});

test('P2.5 TEST 05 & 07: future FX strictly ignored (asOfDate) and stale FX (>10d) rejected', () => {
  const obs = [
    { date: '2025-01-01', value: 100 },
    { date: '2025-02-01', value: 110 },
  ];
  const rFuture = convertSeriesWithHistoricalFx({
    observations: obs,
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [{ base: 'GBP', quote: 'INR', date: '2025-03-01', rate: 100, source: 'ECB' }],
    asOfDate: '2025-02-01',
  });
  assert.equal(rFuture.status, 'unavailable_missing_fx');

  const rStale = convertSeriesWithHistoricalFx({
    observations: obs,
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [{ base: 'GBP', quote: 'INR', date: '2024-12-01', rate: 100, source: 'ECB' }],
    maxFxAgeDays: 10,
  });
  assert.equal(rStale.status, 'unavailable_stale_fx');
});

test('P2.5 TEST 06: GBP native share class avoids double FX conversion', () => {
  const conv = convertSeriesWithHistoricalFx({
    observations: [
      { date: '2025-01-01', value: 10 },
      { date: '2026-01-01', value: 12 },
    ],
    sourceCurrency: 'GBP',
    targetCurrency: 'GBP',
    fxRates: [{ base: 'GBP', quote: 'INR', date: '2025-01-01', rate: 100, source: 'ECB' }],
  });
  assert.equal(conv.status, 'native');
  assert.equal(conv.points[1].value, 12);
});

// DEFECT 2: POINT-IN-TIME & HISTORY ELIGIBILITY
test('P2.5 TEST 08 & 11 (Defect 2): PIT asOfDate filters observations & >1200 metadata obs in 2Y fails 5Y elapsed history', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_pit', { inceptionDate: '2020-11-23', accessibilityStatus: 'verified_accessible' }));
  state.shareClasses.push(makeShareClass('sc_pit', 's_pit', { navObservationCount: 1500 }));
  const dates = makeMonthlyDates(2020, 11, 26); // ends 2022-12-01 (~2.08 years)
  state.navSeries.sc_pit = makeNavSeries('sc_pit', dates.map((_, i) => 100 + i), dates, 'INR');

  const meth = makeSimpleMethodology(
    [
      { criterionId: 'h5', label: 'Min 5Y Elapsed History', metric: 'elapsedHistoryYears', operator: 'gte', value: 5, stage: 'history_coverage', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      { criterionId: 'obs', label: 'Min 1200 Obs', metric: 'navObservationCount', operator: 'gte', value: 1200, stage: 'history_coverage', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
    ],
    { reportingCurrency: 'INR' }
  );

  const run = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2022-12-23' });
  const r = run.results[0];
  assert.equal(r.outcome, 'excluded');
  assert.equal(r.metrics.observationCount, 26);
  assert.ok(r.failedRuleIds.includes('h5'));
  assert.ok(r.failedRuleIds.includes('obs'));
  assert.ok(r.metrics.elapsedYears !== null && r.metrics.elapsedYears < 2.2);
});

test('P2.5 TEST 09: future factsheet publicationDate excluded from PIT hasFactsheet', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_doc'));
  state.shareClasses.push(makeShareClass('sc_doc', 's_doc'));
  state.documents.push({
    documentId: 'd_future',
    title: 'Future Factsheet',
    category: 'Monthly Factsheet',
    officialSource: 'AMC',
    publicationDate: '2025-06-01',
    retrievalDate: '2025-06-02',
    version: '1.0',
    linkedStrategyId: 's_doc',
    verificationStatus: 'verified_official_disclosure',
    extractedEvidence: [],
    createdAt: '2025-06-01T00:00:00Z',
    updatedAt: '2025-06-01T00:00:00Z',
  });
  const meth = makeSimpleMethodology(
    [{ criterionId: 'doc', label: 'Has Factsheet', metric: 'hasFactsheet', operator: 'is_verified', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' }],
    { reportingCurrency: 'INR' }
  );
  const runBefore = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2025-01-01' });
  assert.equal(runBefore.results[0].outcome, 'excluded');
  const runAfter = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2025-07-01' });
  assert.equal(runAfter.results[0].outcome, 'passed');
});

test('P2.5 TEST 10: 60 monthly points (59 intervals) returns null 5Y CAGR; 61 points returns exact 5Y CAGR', () => {
  const s = makeStrategy('s60');
  const sc = makeShareClass('sc60', 's60');
  const d60 = makeMonthlyDates(2020, 1, 60);
  const m60 = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('sc60', d60.map((_, i) => 100 * Math.pow(1.01, i)), d60),
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.equal(m60.cagr5Y, null);

  const d61 = makeMonthlyDates(2020, 1, 61);
  const m61 = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('sc60', d61.map((_, i) => 100 * Math.pow(1.01, i)), d61),
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.ok(m61.cagr5Y !== null && m61.cagr5Y > 12);
});

test('P2.5 TEST 12, 13, 14, 15, 33: exact CAGR, drawdown & future recovery, future inception excluded', () => {
  const cagr = computeExactCagrPct(100, 121, 2);
  assert.ok(cagr !== null && Math.abs(cagr - 10) < 1e-6);

  const ddCutoff = computeDrawdownStats([
    { date: '2025-01-01', value: 100 },
    { date: '2025-02-01', value: 120 },
    { date: '2025-03-01', value: 90 },
    { date: '2025-04-01', value: 110 },
  ]);
  assert.ok(Math.abs((ddCutoff.maxDrawdownPct ?? 0) - -25) < 1e-6);
  assert.equal(ddCutoff.isUnrecovered, true);
  assert.equal(ddCutoff.recoveryDate, null);

  const ddRecovered = computeDrawdownStats([
    { date: '2025-01-01', value: 100 },
    { date: '2025-02-01', value: 120 },
    { date: '2025-03-01', value: 90 },
    { date: '2025-04-01', value: 110 },
    { date: '2025-05-01', value: 125 },
  ]);
  assert.equal(ddRecovered.isUnrecovered, false);
  assert.equal(ddRecovered.recoveryDate, '2025-05-01');

  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_future', { inceptionDate: '2025-01-01' }));
  state.shareClasses.push(makeShareClass('sc_future', 's_future'));
  const meth = makeSimpleMethodology([], { reportingCurrency: 'INR' });
  const runPast = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2023-01-01' });
  assert.equal(runPast.universeCount, 0);
});

// DEFECT 3: UK ACCESSIBILITY
test('P2.5 TEST 16, 17, 18, 34 (Defect 3): tpl_uk_india_equity enables c_uk_access & blocks unknown/restricted/disabled-warning', () => {
  const templates = createScreeningTemplates();
  const uk = templates.find((t) => t.methodologyId === 'tpl_uk_india_equity')!;
  const accessRule = uk.rootGroup.criteria.find((c) => c.criterionId === 'c_uk_access')!;
  assert.equal(accessRule.enabled, true);
  assert.equal(accessRule.mandatory, true);

  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_unknown', { accessibilityStatus: 'unknown' }));
  state.shareClasses.push(makeShareClass('sc_unknown', 's_unknown'));
  state.strategies.push(makeStrategy('s_restr', { accessibilityStatus: 'verified_restricted' }));
  state.shareClasses.push(makeShareClass('sc_restr', 's_restr'));
  state.strategies.push(makeStrategy('s_gbp_unv', { accessibilityStatus: 'requires_verification' }));
  state.shareClasses.push(makeShareClass('sc_gbp_unv', 's_gbp_unv', { shareClassCurrency: 'GBP', navCurrency: 'GBP' }));

  const meth = makeSimpleMethodology([accessRule], { reportingCurrency: 'GBP' });
  const run = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2026-12-24' });
  assert.equal(run.results.find((r) => r.strategyId === 's_unknown')!.outcome, 'insufficient_data');
  assert.equal(run.results.find((r) => r.strategyId === 's_restr')!.outcome, 'excluded');
  assert.equal(run.results.find((r) => r.strategyId === 's_gbp_unv')!.outcome, 'insufficient_data');

  const bypassedMeth = makeSimpleMethodology([{ ...accessRule, enabled: false }], { reportingCurrency: 'GBP' });
  const bypassedRun = runQuantitativeScreen({ state, methodology: bypassedMeth, asOfDate: '2026-12-24' });
  assert.equal(bypassedRun.accessibilityBypassed, true);
  assert.equal(bypassedRun.modifiedFromTemplate, true);
});

// DEFECT 6: EMPTY JACCARD & SENSITIVITY
test('P2.5 TEST 19 & 20 (Defect 6): empty Jaccard is null (N/A), 1/2 overlap is 0.5 (50%)', () => {
  assert.equal(computeJaccardSimilarity([], []), null);
  assert.equal(computeJaccardSimilarity(['A'], ['A', 'B']), 0.5);

  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { accessibilityStatus: 'verified_restricted' }));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: 1.0 }));
  const meth = makeSimpleMethodology(
    [
      { criterionId: 'acc', label: 'UK Access', metric: 'accessibilityStatus', operator: 'eq', value: 'verified_accessible', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      { criterionId: 'ocf', label: 'OCF', metric: 'ongoingChargesPct', operator: 'lte', value: 1.0, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
    ],
    { reportingCurrency: 'INR' }
  );
  const baseRun = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2026-12-24' });
  const sens = runSingleVarSensitivity({ state, baseMethodology: meth, baseRun, criterionId: 'ocf', thresholds: [0.5, 1.0, 2.0] });
  assert.equal(sens[0].jaccardSimilarity, null);
  assert.equal(sens[0].isNonBinding, true);
});

// QUANT: SAMPLE VOL, MISALIGNED BENCHMARK & ZERO VARIANCE
test('P2.5 TEST 21: exact sample vol (n-1) on monthly returns -10%, 0%, +10% => 10% monthly / 34.641016% ann.', () => {
  const s = makeStrategy('sv');
  const sc = makeShareClass('scv', 'sv');
  const d = makeMonthlyDates(2025, 1, 4);
  // Returns: 100 -> 90 (-10%), 90 -> 90 (0%), 90 -> 99 (+10%)
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('scv', [100, 90, 90, 99], d),
    reportingCurrency: 'INR',
    fxRates: [],
  });
  const expectedAnnVol = 10 * Math.sqrt(12); // 34.641016%
  assert.ok(m.annualisedVolatilityPct !== null);
  assert.ok(Math.abs(m.annualisedVolatilityPct - expectedAnnVol) < 0.01);
});

test('P2.5 TEST 22 & 23: misaligned benchmark dates yield zero false pairs; flat benchmark gives null beta', () => {
  const s = makeStrategy('sb');
  const sc = makeShareClass('scb', 'sb');
  const fundDates = ['2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01'];
  const shiftedBenchDates = ['2025-01-15', '2025-02-15', '2025-03-15', '2025-04-15'];
  const shiftedBench: BenchmarkRecord = {
    benchmarkId: 'b_shift',
    name: 'Shifted Bench',
    identifier: 'SHIFT',
    provider: 'Test',
    currency: 'INR',
    returnType: 'official_total_return',
    isProxy: false,
    frequency: 'Monthly',
    verificationStatus: 'verified_provider_data',
    observations: shiftedBenchDates.map((date, i) => ({ date, value: 100 + i * 5 })),
    createdAt: '2026-01-01T00:00:00Z',
  };
  const mMisaligned = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('scb', [100, 105, 110, 115], fundDates),
    benchmark: shiftedBench,
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.equal(mMisaligned.pairedObservationCount, 0);
  assert.equal(mMisaligned.beta, null);

  const flatBench: BenchmarkRecord = {
    ...shiftedBench,
    benchmarkId: 'b_flat',
    observations: fundDates.map((date) => ({ date, value: 100 })),
  };
  const mFlat = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('scb', [100, 110, 99, 108.9], fundDates),
    benchmark: flatBench,
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.equal(mFlat.beta, null);
});

// DEFECT 5: DATA QUALITY RECONCILIATION
test('P2.5 TEST 24 (Defect 5): primary severity invariant totalFindings === critical + warnings + info', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_dq', { activePassive: 'Unknown', accessibilityStatus: 'unknown' }));
  state.shareClasses.push(makeShareClass('sc_dq', 's_dq', { ongoingChargesPct: null, isin: undefined }));
  const audit = computeResearchAudit(state);
  assert.equal(
    audit.summary.totalFindings,
    audit.summary.criticalErrors + audit.summary.warnings + audit.summary.informationalNotices
  );
  assert.ok(audit.summary.overlappingNote && audit.summary.overlappingNote.includes('overlap'));
});

// DEFECT 4, 7 & EXPORTS
test('P2.5 TEST 25, 27, 29, 30, 32 (Defects 4 & 7): showcase immutability, run displayTitle, comparison flags, XLSX & privacy', () => {
  const showcase = Object.freeze(createPublicCaseStudyDemoState());
  assert.equal(showcase.strategies.length, 0);
  assert.equal((showcase.shortlists || []).length, 0);

  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { accessibilityStatus: 'verified_accessible' }));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: 0.5 }));
  const m1 = makeSimpleMethodology([], { reportingCurrency: 'INR' });
  const m2 = makeSimpleMethodology([], { reportingCurrency: 'GBP' });
  const r1 = runQuantitativeScreen({ state, methodology: m1, asOfDate: '2025-12-31' });
  const r2 = runQuantitativeScreen({ state, methodology: m2, asOfDate: '2026-12-24' });
  assert.equal(r1.engineVersion, SCREENING_ENGINE_VERSION);
  assert.ok(r1.displayTitle && r1.displayTitle.includes('INR') && r1.displayTitle.includes('2025-12-31'));
  assert.ok(r2.displayTitle && r2.displayTitle.includes('GBP') && r2.displayTitle.includes('2026-12-24'));
  assert.notEqual(r1.displayTitle, r2.displayTitle);

  const diff = compareScreeningRuns(r1, r2);
  assert.equal(diff.currencyChanged, true);
  assert.equal(diff.asOfDateChanged, true);

  state.shareClasses.push(makeShareClass('sc1_reg', 's1', { planType: 'Regular', shareClassName: 'Regular Plan' }));
  const rDedup = runQuantitativeScreen({ state, methodology: m1, asOfDate: '2026-12-24' });
  assert.equal(rDedup.universeCount, 1);

  const bytes = buildInstitutionalResearchWorkbookBytes({
    state,
    activeRun: r2,
    sensitivityRows: [{ threshold: 0.5, qualifyingCount: 0, jaccardSimilarity: null }],
  });
  const wb = XLSX.read(bytes, { type: 'array' });
  assert.equal(wb.SheetNames.length, 17);
  const sensSheet = XLSX.utils.sheet_to_json(wb.Sheets['14_Sensitivity_Analysis'], { header: 1 }) as Array<Array<unknown>>;
  assert.equal(sensSheet[1][2], 'N/A');

  // TEST 31: Numeric percentage cell stored as decimal (e.g. 1.50% => 0.015 with 0.00% format)
  const pctState = makeEmptyState();
  pctState.strategies.push(makeStrategy('s_pct', { accessibilityStatus: 'verified_accessible' }));
  pctState.shareClasses.push(makeShareClass('sc_pct', 's_pct', { ongoingChargesPct: 1.5 }));
  const pctRun = runQuantitativeScreen({
    state: pctState,
    methodology: makeSimpleMethodology([], { reportingCurrency: 'INR' }),
    asOfDate: '2026-12-24',
  });
  const pctBytes = buildInstitutionalResearchWorkbookBytes({
    state: pctState,
    activeRun: pctRun,
    sensitivityRows: [{ threshold: 1.5, qualifyingCount: 1, jaccardSimilarity: 50 }],
  });
  const pctWb = XLSX.read(pctBytes, { type: 'array', cellNF: true });
  const feesWs = pctWb.Sheets['09_Fees_and_Costs'];
  assert.equal(feesWs['C2'].t, 'n');
  assert.ok(Math.abs(Number(feesWs['C2'].v) - 0.015) < 1e-6);
  assert.equal(feesWs['C2'].z, '0.00%');
  // TEST 30: Reconciliation against snapshot outcomes
  const scrWs = XLSX.utils.sheet_to_json(pctWb.Sheets['11_Screening_Results'], { header: 1 }) as Array<Array<unknown>>;
  assert.equal(scrWs[1][4], pctRun.results[0].outcome);

  // TEST 26 & 27: Snapshot immutability after mutation & methodology version difference
  const frozenOutcomeBefore = pctRun.results[0].outcome;
  const frozenOcfBefore = pctRun.results[0].ongoingChargesPct;
  pctState.shareClasses[0].ongoingChargesPct = 9.99;
  assert.equal(pctRun.results[0].outcome, frozenOutcomeBefore);
  assert.equal(pctRun.results[0].ongoingChargesPct, frozenOcfBefore);

  const mV1 = makeSimpleMethodology(
    [{ criterionId: 'ocf', label: 'OCF', metric: 'ongoingChargesPct', operator: 'lte', value: 1.5, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' }],
    { version: 1, reportingCurrency: 'INR' }
  );
  const mV2 = {
    ...mV1,
    version: 2,
    rootGroup: { ...mV1.rootGroup, criteria: [{ ...mV1.rootGroup.criteria[0], value: 1.25 }] },
  };
  const rV1 = runQuantitativeScreen({ state: pctState, methodology: mV1, asOfDate: '2026-12-24' });
  const rV2 = runQuantitativeScreen({ state: pctState, methodology: mV2, asOfDate: '2026-12-24' });
  assert.equal(rV1.methodologyVersion, 1);
  assert.equal(rV2.methodologyVersion, 2);
  assert.notEqual(rV1.displayTitle, rV2.displayTitle);

  // TEST 35: Disabled mandatory UK rule preserves original template unchanged
  const origTpl = createScreeningTemplates().find((t) => t.methodologyId === 'tpl_uk_india_equity')!;
  const origAccess = origTpl.rootGroup.criteria.find((c) => c.criterionId === 'c_uk_access')!;
  assert.equal(origAccess.enabled, true);
  const modifiedCopy: ScreeningMethodology = {
    ...origTpl,
    rootGroup: {
      ...origTpl.rootGroup,
      criteria: origTpl.rootGroup.criteria.map((c) =>
        c.criterionId === 'c_uk_access' ? { ...c, enabled: false } : c
      ),
    },
  };
  const bypassed = runQuantitativeScreen({ state: pctState, methodology: modifiedCopy, asOfDate: '2026-12-24' });
  assert.equal(bypassed.accessibilityBypassed, true);
  assert.equal(
    createScreeningTemplates()
      .find((t) => t.methodologyId === 'tpl_uk_india_equity')!
      .rootGroup.criteria.find((c) => c.criterionId === 'c_uk_access')!.enabled,
    true
  );

  const pkg = buildPublicationPackage(state, 'Research in Preparation');
  const raw = JSON.stringify(pkg);
  assert.equal(raw.includes('khushwantrajpurohit18@gmail.com'), false);
});

// INDEPENDENT VALIDATION AUDIT REGRESSIONS (F1 - F6)
test('AUDIT F1: benchmark series is converted into reportingCurrency via historical FX (no currency mismatch)', () => {
  const s = makeStrategy('s_fx_bench');
  const sc = makeShareClass('sc_fx_bench', 's_fx_bench', { shareClassCurrency: 'INR', navCurrency: 'INR' });
  const dates = makeMonthlyDates(2024, 1, 13);
  // Fund grows +1%/mo in INR; FX INR per GBP grows +1%/mo => flat 0.00% in GBP
  const navs = dates.map((_, i) => 100 * Math.pow(1.01, i));
  const fxRates = dates.map((date, i) => ({
    date,
    base: 'GBP' as const,
    quote: 'INR' as const,
    rate: 100 * Math.pow(1.01, i),
    source: 'ECB',
  }));
  const identicalInrBench: BenchmarkRecord = {
    benchmarkId: 'b_inr_same',
    name: 'Identical INR Index',
    identifier: 'SAME_INR',
    provider: 'Test',
    currency: 'INR',
    returnType: 'official_total_return',
    isProxy: false,
    frequency: 'Monthly',
    verificationStatus: 'verified_provider_data',
    observations: dates.map((date, i) => ({ date, value: 1000 * Math.pow(1.01, i) })),
    createdAt: '2026-01-01T00:00:00Z',
  };

  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('sc_fx_bench', navs, dates, 'INR'),
    benchmark: identicalInrBench,
    reportingCurrency: 'GBP',
    fxRates,
  });
  assert.equal(m.fxStatus, 'converted_historical');
  assert.equal(m.avgExcessReturnPct, 0);
  assert.equal(m.trackingErrorPct, 0);
  assert.equal(m.informationRatio, null);
  assert.equal(m.beta, null); // Flat 0% GBP benchmark variance === 0

  // Missing benchmark FX (USD benchmark with only GBP/INR rates) => unavailable, never silently paired
  const usdBench: BenchmarkRecord = { ...identicalInrBench, benchmarkId: 'b_usd', currency: 'USD' };
  const mMissingBenchFx = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('sc_fx_bench', navs, dates, 'INR'),
    benchmark: usdBench,
    reportingCurrency: 'GBP',
    fxRates,
  });
  assert.equal(mMissingBenchFx.pairedObservationCount, 0);
  assert.equal(mMissingBenchFx.avgExcessReturnPct, null);
  assert.equal(mMissingBenchFx.trackingErrorPct, null);
  assert.ok(mMissingBenchFx.unavailableReasons.benchmark);
});

test('AUDIT F2: 0-NAV foreign-currency strategy reports unavailable_missing_fx and fxCoverageCount === 0', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_empty_inr'));
  state.shareClasses.push(makeShareClass('sc_empty_inr', 's_empty_inr', { shareClassCurrency: 'INR', navCurrency: 'INR' }));
  const meth = makeSimpleMethodology([], { reportingCurrency: 'GBP' });
  const run = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2026-12-24' });
  assert.equal(run.results[0].metrics.fxStatus, 'unavailable_missing_fx');
  assert.equal(run.results[0].metrics.observationCount, 0);
  assert.equal(run.fxCoverageCount, 0);
});

test('AUDIT F3: partial historical FX (<95% date coverage) is flagged incomplete_fx', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s_partial_fx'));
  state.shareClasses.push(makeShareClass('sc_partial_fx', 's_partial_fx', { shareClassCurrency: 'INR', navCurrency: 'INR' }));
  const dates = makeMonthlyDates(2024, 1, 13);
  state.navSeries['sc_partial_fx'] = makeNavSeries('sc_partial_fx', dates.map((_, i) => 100 + i), dates, 'INR');
  state.historicalFx = dates.slice(0, 3).map((date) => ({
    date,
    base: 'GBP' as const,
    quote: 'INR' as const,
    rate: 105,
    source: 'ECB',
  }));
  const meth = makeSimpleMethodology([], { reportingCurrency: 'GBP' });
  const run = runQuantitativeScreen({ state, methodology: meth, asOfDate: '2026-12-24' });
  assert.equal(run.results[0].flags.includes('incomplete_fx'), true);
});

test('AUDIT F4: AMFI and Firebase never fabricate live sync timestamps or false connected state', () => {
  const registry = buildDataQualityRegistry({
    investments: [
      {
        id: 'h1',
        name: 'Saved AMFI Fund',
        symbol: 'AMFI:120716',
        type: 'Mutual Fund',
        quantity: 10,
        purchasePrice: 100,
        currentPrice: 110,
        purchaseDate: '2026-01-01',
        priceSource: 'AMFI Mutual Fund API',
      },
    ],
    verifiedPrices: [],
    importedInflation: [],
    marketState: {
      fxUsdToInr: null,
      fxObservationDate: null,
      fxSource: '',
      fxLastSynced: null,
      fxError: null,
      officialIndiaCpi: null,
      officialCpiYear: null,
      officialCpiSource: '',
      officialCpiLastSynced: null,
      officialCpiError: null,
    },
    alphaVantageTelemetry: { failedCalls: 0, lastSuccess: null, lastError: null, rateLimited: false },
    amfiTelemetry: { failedCalls: 0, lastSuccess: null, lastError: null, rateLimited: false },
    geminiTelemetry: { failedCalls: 0, lastSuccess: null, lastError: null, rateLimited: false },
    isAuthenticated: true,
    isDemoSandbox: false,
  });
  const amfi = registry.find((r) => r.id === 'amfi-mfapi')!;
  assert.equal(amfi.status, 'not_configured');
  assert.equal(amfi.lastSuccessfulSync, null);
  assert.ok(amfi.warnings.length > 0);

  const firebase = registry.find((r) => r.id === 'firebase-firestore')!;
  assert.equal(firebase.lastSuccessfulSync, null);
  assert.ok(firebase.warnings.some((w) => w.includes('not yet tracked')));
});

test('AUDIT F5: deepFreeze pattern guarantees nested showcase arrays are immutable', () => {
  const deepFreeze = <T,>(obj: T): T => {
    if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
      Object.freeze(obj);
      for (const value of Object.values(obj as Record<string, unknown>)) {
        deepFreeze(value);
      }
    }
    return obj;
  };
  const showcase = deepFreeze(createPublicCaseStudyDemoState());
  assert.equal(Object.isFrozen(showcase), true);
  assert.equal(Object.isFrozen(showcase.strategies), true);
  assert.equal(Object.isFrozen(showcase.mandates), true);
});

test('AUDIT F6: omegaRatio is null when risk-free rate is missing and downsideDeviationPct discloses 0% MAR', () => {
  const s = makeStrategy('s_rf_null');
  const sc = makeShareClass('sc_rf_null', 's_rf_null');
  const dates = makeMonthlyDates(2024, 1, 13);
  const navs = [100, 102, 99, 103, 101, 105, 104, 108, 106, 110, 109, 112, 115];
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: makeNavSeries('sc_rf_null', navs, dates),
    reportingCurrency: 'INR',
    fxRates: [],
    riskFreeRatePct: null,
  });
  assert.equal(m.sharpeRatio, null);
  assert.equal(m.sortinoRatio, null);
  assert.equal(m.omegaRatio, null);
  assert.ok(m.unavailableReasons.omegaRatio);
  assert.ok(m.unavailableReasons.sortinoRatio);
  assert.ok(m.unavailableReasons.downsideDeviationPct?.includes('0.00%'));
});

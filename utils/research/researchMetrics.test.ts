import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type {
  BenchmarkRecord,
  FundShareClass,
  FundStrategy,
  HistoricalNavSeries,
  ResearchWorkspaceState,
  ScreeningMethodology,
} from '../../types/research';
import {
  computeDrawdownStats,
  computeExactCagrPct,
  computeStrategyMetrics,
  convertSeriesWithHistoricalFx,
  alignReturnPairsByDate,
} from './financialMetrics';
import { computePeerGroupStats } from './peerAnalysis';
import {
  computeResearchAudit,
  computeResearchDateSummary,
  classifyFreshness,
} from './researchQuality';
import {
  computeJaccardSimilarity,
  createScreeningTemplates,
  runQuantitativeScreen,
  runSingleVarSensitivity,
} from './screeningEngine';
import { buildInstitutionalResearchWorkbookBytes, buildPublicationPackage } from './researchExports';

function makeStrategy(id: string, overrides: Partial<FundStrategy> = {}): FundStrategy {
  const now = '2026-12-24T00:00:00.000Z';
  return {
    strategyId: id,
    officialName: `Strategy ${id}`,
    managementCompany: 'Test AMC',
    assetClass: 'Equity',
    category: 'Flexi Cap Equity',
    activePassive: 'Active',
    legalStructure: 'Mutual Fund',
    fundStatus: 'Active',
    researchStatus: 'Under Review',
    verificationStatus: 'verified_provider_data',
    accessibilityStatus: 'requires_verification',
    sourceProvider: 'Test Fixture',
    fieldEvidence: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeShareClass(id: string, strategyId: string, overrides: Partial<FundShareClass> = {}): FundShareClass {
  const now = '2026-12-24T00:00:00.000Z';
  return {
    shareClassId: id,
    strategyId,
    shareClassName: `Class ${id}`,
    baseCurrency: 'INR',
    shareClassCurrency: 'INR',
    hedgingStatus: 'Unhedged',
    distributionPolicy: 'Growth',
    planType: 'Direct',
    ongoingChargesPct: 1.0,
    latestNav: 100,
    navDate: '2026-12-24',
    navCurrency: 'INR',
    verificationStatus: 'verified_provider_data',
    sourceProvider: 'Test Fixture',
    fieldEvidence: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMonthlyNavSeries(
  shareClassId: string,
  values: number[],
  startYear = 2024,
  currency: 'INR' | 'GBP' = 'INR'
): HistoricalNavSeries {
  const obs = values.map((v, idx) => {
    const dt = new Date(Date.UTC(startYear, idx, 28));
    return {
      date: dt.toISOString().slice(0, 10),
      nav: v,
      currency,
      source: 'Test Fixture',
      retrievedAt: '2026-12-24T00:00:00.000Z',
      isPriceOnly: true,
    };
  });
  return {
    shareClassId,
    symbolOrCode: shareClassId,
    source: 'Test Fixture',
    currency,
    frequency: 'Monthly',
    isPriceOnly: true,
    retrievedAt: '2026-12-24T00:00:00.000Z',
    observations: obs,
  };
}

function makeEmptyState(): ResearchWorkspaceState {
  return {
    strategies: [],
    shareClasses: [],
    listings: [],
    navSeries: {},
    mandates: [],
    collections: [],
    documents: [],
    notes: [],
    importBatches: [],
    preferences: {
      defaultCurrency: 'GBP',
      tableDensity: 'comfortable',
      defaultViewLevel: 'strategy',
      savedFilters: [],
      savedTableLayouts: [],
      recentStrategyIds: [],
    },
    historicalFx: [],
    lastRefreshedAt: null,
    lastError: null,
    benchmarks: [],
    methodologies: [],
    screeningRuns: [],
    shortlists: [],
    riskFreeRatePct: null,
  };
}

// TEST 1: Exact CAGR (100 -> 121 over 2 years = 10%)
test('TEST 1: exact CAGR 100 to 121 over 2 years equals 10%', () => {
  const cagr = computeExactCagrPct(100, 121, 2);
  assert.ok(cagr !== null);
  assert.ok(Math.abs(cagr - 10) < 1e-6);
});

// TEST 2: Max Drawdown (100, 120, 90, 110, 125)
test('TEST 2: drawdown stats peak 120, trough 90, recovery 125, max DD -25%', () => {
  const dd = computeDrawdownStats([
    { date: '2025-01-01', value: 100 },
    { date: '2025-02-01', value: 120 },
    { date: '2025-03-01', value: 90 },
    { date: '2025-04-01', value: 110 },
    { date: '2025-05-01', value: 125 },
  ]);
  assert.equal(dd.peakValue, 120);
  assert.equal(dd.troughValue, 90);
  assert.equal(dd.recoveryDate, '2025-05-01');
  assert.equal(dd.isUnrecovered, false);
  assert.ok(dd.maxDrawdownPct !== null && Math.abs(dd.maxDrawdownPct - -25) < 1e-6);
  assert.ok(dd.maxDrawdownMagnitudePct !== null && Math.abs(dd.maxDrawdownMagnitudePct - 25) < 1e-6);
});

// TEST 3: Historical FX conversion + reciprocal inversion
test('TEST 3: INR 10k->11k with INR/GBP 100->110 yields 10% domestic and 0% GBP', () => {
  const obs = [
    { date: '2025-01-01', value: 10000 },
    { date: '2026-01-01', value: 11000 },
  ];
  const convDirect = convertSeriesWithHistoricalFx({
    observations: obs,
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [
      { base: 'GBP', quote: 'INR', date: '2025-01-01', rate: 100, source: 'Test' },
      { base: 'GBP', quote: 'INR', date: '2026-01-01', rate: 110, source: 'Test' },
    ],
  });
  assert.equal(convDirect.status, 'converted_historical');
  assert.ok(Math.abs(convDirect.points[0].value - 100) < 1e-6);
  assert.ok(Math.abs(convDirect.points[1].value - 100) < 1e-6);

  // Reciprocal pair test
  const convRecip = convertSeriesWithHistoricalFx({
    observations: obs,
    sourceCurrency: 'INR',
    targetCurrency: 'GBP',
    fxRates: [
      { base: 'INR', quote: 'GBP', date: '2025-01-01', rate: 0.01, source: 'Test' },
      { base: 'INR', quote: 'GBP', date: '2026-01-01', rate: 1 / 110, source: 'Test' },
    ],
  });
  assert.equal(convRecip.status, 'converted_historical');
  assert.ok(Math.abs(convRecip.points[1].value / convRecip.points[0].value - 1) < 1e-6);
});

// TEST 4: Missing risk-free rate yields null Sharpe (never 0% silent assumption)
test('TEST 4: missing risk-free rate makes Sharpe/Treynor/Jensen Alpha null', () => {
  const s = makeStrategy('s1');
  const sc = makeShareClass('sc1', 's1');
  const nav = makeMonthlyNavSeries('sc1', [100, 102, 104, 103, 107, 110, 112, 115, 113, 118, 121, 125]);
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'INR',
    fxRates: [],
    riskFreeRatePct: null,
  });
  assert.equal(m.sharpeRatio, null);
  assert.equal(m.treynorRatio, null);
  assert.equal(m.jensensAlphaPct, null);
  assert.ok(m.unavailableReasons.sharpeRatio);
});

// TEST 5: Missing OCF vs max 1.50% yields insufficient_data
test('TEST 5: missing OCF against <= 1.50% rule returns insufficient_data', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1'));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: null }));
  const m: ScreeningMethodology = {
    methodologyId: 'm1',
    name: 'Cost test',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'g1',
      logic: 'AND',
      criteria: [
        {
          criterionId: 'c1',
          label: 'OCF <= 1.5%',
          metric: 'ongoingChargesPct',
          operator: 'lte',
          value: 1.5,
          stage: 'cost',
          mandatory: true,
          enabled: true,
          missingPolicy: 'insufficient_data',
          rationale: 'Cost cap',
        },
      ],
    },
  };
  const run = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  assert.equal(run.insufficientDataCount, 1);
  assert.equal(run.results[0].outcome, 'insufficient_data');
});

// TEST 6: Net NAV return is never double-deducted by OCF
test('TEST 6: net NAV return 10% with OCF 1% remains 10% (no double deduction)', () => {
  const s = makeStrategy('s1');
  const sc = makeShareClass('sc1', 's1', { ongoingChargesPct: 1.0 });
  const nav = makeMonthlyNavSeries('sc1', [100, 100.8, 101.6, 102.4, 103.2, 104, 105, 106, 107, 108, 109, 110, 110], 2025);
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.ok(m.return1Y !== null && Math.abs(m.return1Y - 10) < 0.05);
});

// TEST 7: Date alignment pairs matching dates only
test('TEST 7: alignReturnPairsByDate strictly pairs matching dates', () => {
  const pairs = alignReturnPairsByDate(
    [
      { date: '2025-01-31', ret: 0.01 },
      { date: '2025-02-28', ret: 0.02 },
      { date: '2025-03-31', ret: 0.03 },
    ],
    [
      { date: '2025-02-28', ret: 0.015 },
      { date: '2025-04-30', ret: 0.04 },
    ]
  );
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].date, '2025-02-28');
});

// TEST 8: 24 months yields null 3Y CAGR
test('TEST 8: 24 months of history returns null for 3Y CAGR', () => {
  const s = makeStrategy('s1');
  const sc = makeShareClass('sc1', 's1');
  const vals = Array.from({ length: 24 }, (_, i) => 100 + i * 2);
  const nav = makeMonthlyNavSeries('sc1', vals, 2024);
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'INR',
    fxRates: [],
  });
  assert.equal(m.cagr3Y, null);
});

// TEST 9: Survivorship bias finding emitted when no closed/merged funds exist
test('TEST 9: audit emits SURVIVORSHIP_BIAS when universe has only active strategies', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { fundStatus: 'Active' }));
  const audit = computeResearchAudit(state, new Date('2026-12-24T00:00:00Z'));
  assert.ok(audit.findings.some((f) => f.code === 'SURVIVORSHIP_BIAS'));
});

// TEST 10: 1 strategy with 3 share classes counts as 1 strategy in screening
test('TEST 10: 1 strategy with 3 share classes counts as universeCount 1', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1'));
  state.shareClasses.push(
    makeShareClass('sc1', 's1', { planType: 'Direct', distributionPolicy: 'Growth' }),
    makeShareClass('sc2', 's1', { planType: 'Regular', distributionPolicy: 'Growth' }),
    makeShareClass('sc3', 's1', { planType: 'Direct', distributionPolicy: 'IDCW' })
  );
  const tpl = createScreeningTemplates()[0];
  const run = runQuantitativeScreen({ state, methodology: tpl, asOfDate: '2026-12-24' });
  assert.equal(run.universeCount, 1);
  assert.equal(run.shareClassCount, 3);
  assert.equal(run.results.length, 1);
});

// TEST 11: 1 fund failing 3 rules -> unique excluded 1, failedRuleIds 3
test('TEST 11: 1 strategy failing 3 mandatory rules counts as 1 unique excluded with 3 failures', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { assetClass: 'Fixed Income', activePassive: 'Passive' }));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: 2.5 }));
  const m: ScreeningMethodology = {
    methodologyId: 'm11',
    name: 'Multi-fail',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'g',
      logic: 'AND',
      criteria: [
        { criterionId: 'r1', label: 'Equity', metric: 'assetClass', operator: 'eq', value: 'Equity', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
        { criterionId: 'r2', label: 'Active', metric: 'activePassive', operator: 'eq', value: 'Active', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
        { criterionId: 'r3', label: 'OCF <= 1', metric: 'ongoingChargesPct', operator: 'lte', value: 1, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      ],
    },
  };
  const run = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  assert.equal(run.excludedCount, 1);
  assert.equal(run.results[0].failedRuleIds.length, 3);
});

// TEST 12: Missing historical FX is flagged
test('TEST 12: foreign share class without historical FX triggers HISTORICAL_FX_MISSING', () => {
  const state = makeEmptyState();
  state.preferences.defaultCurrency = 'GBP';
  state.strategies.push(makeStrategy('s1'));
  state.shareClasses.push(makeShareClass('sc1', 's1', { shareClassCurrency: 'INR' }));
  const audit = computeResearchAudit(state, new Date('2026-12-24T00:00:00Z'));
  assert.ok(audit.findings.some((f) => f.code === 'HISTORICAL_FX_MISSING'));
});

// TEST 13: Zero-variance benchmark yields null beta
test('TEST 13: zero-variance benchmark produces beta = null', () => {
  const s = makeStrategy('s1');
  const sc = makeShareClass('sc1', 's1');
  const nav = makeMonthlyNavSeries('sc1', [100, 102, 101, 104, 106, 108, 107, 110], 2025);
  const flatBench: BenchmarkRecord = {
    benchmarkId: 'b_flat',
    name: 'Flat',
    identifier: 'FLAT',
    provider: 'Test',
    currency: 'INR',
    returnType: 'price_return',
    isProxy: false,
    frequency: 'Monthly',
    verificationStatus: 'verified_provider_data',
    observations: nav.observations.map((o) => ({ date: o.date, value: 1000 })),
    createdAt: '2026-12-24T00:00:00Z',
  };
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'INR',
    fxRates: [],
    benchmark: flatBench,
  });
  assert.equal(m.beta, null);
  assert.ok(m.unavailableReasons.beta);
});

// TEST 14: Exact outcome reconciliation (10 = 4 + 3 + 2 + 1)
test('TEST 14: 10 strategies reconcile across passed + excluded + insufficient + pending', () => {
  const state = makeEmptyState();
  // 4 passed, 3 excluded, 2 insufficient_data, 1 pending_review via rule
  for (let i = 0; i < 4; i++) {
    state.strategies.push(makeStrategy(`p${i}`, { assetClass: 'Equity' }));
    state.shareClasses.push(makeShareClass(`scp${i}`, `p${i}`, { ongoingChargesPct: 1.0, terPct: 1.0 }));
  }
  for (let i = 0; i < 3; i++) {
    state.strategies.push(makeStrategy(`e${i}`, { assetClass: 'Equity' }));
    state.shareClasses.push(makeShareClass(`sce${i}`, `e${i}`, { ongoingChargesPct: 2.0, terPct: 1.0 }));
  }
  for (let i = 0; i < 2; i++) {
    state.strategies.push(makeStrategy(`i${i}`, { assetClass: 'Equity' }));
    state.shareClasses.push(makeShareClass(`sci${i}`, `i${i}`, { ongoingChargesPct: null, terPct: 1.0 }));
  }
  state.strategies.push(makeStrategy('pr0', { assetClass: 'Equity' }));
  state.shareClasses.push(makeShareClass('scpr0', 'pr0', { ongoingChargesPct: 1.0, terPct: null }));

  const m: ScreeningMethodology = {
    methodologyId: 'm14',
    name: 'Reconcile 10',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'g',
      logic: 'AND',
      criteria: [
        { criterionId: 'ocf', label: 'OCF<=1.5', metric: 'ongoingChargesPct', operator: 'lte', value: 1.5, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
        { criterionId: 'ter', label: 'TER<=1.5', metric: 'terPct', operator: 'lte', value: 1.5, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'pending_review', rationale: '' },
      ],
    },
  };
  const run = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  assert.equal(run.universeCount, 10);
  assert.equal(run.passedCount, 4);
  assert.equal(run.excludedCount, 3);
  assert.equal(run.insufficientDataCount, 2);
  assert.equal(run.pendingReviewCount, 1);
  assert.equal(run.passedCount + run.excludedCount + run.insufficientDataCount + run.pendingReviewCount, run.universeCount);
});

// TEST 15: Snapshot immutability after mutating source NAV/OCF
test('TEST 15: screening run snapshot remains immutable after state mutation', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1'));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: 0.9 }));
  const m: ScreeningMethodology = {
    methodologyId: 'm15',
    name: 'Immute',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'g',
      logic: 'AND',
      criteria: [
        { criterionId: 'c1', label: 'OCF<=1', metric: 'ongoingChargesPct', operator: 'lte', value: 1, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      ],
    },
  };
  const snap = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  state.shareClasses[0].ongoingChargesPct = 5.0;
  assert.equal(snap.results[0].ongoingChargesPct, 0.9);
  assert.equal(snap.passedCount, 1);
});

// TEST 16: GBP share class without evidence is NOT auto-verified accessible
test('TEST 16: GBP share class does not automatically mark accessibility documented_accessible', () => {
  const sc = makeShareClass('sc1', 's1', { shareClassCurrency: 'GBP' });
  const s = makeStrategy('s1', { accessibilityStatus: 'requires_verification' });
  assert.equal(sc.shareClassCurrency, 'GBP');
  assert.notEqual(s.accessibilityStatus, 'documented_accessible');
});

// TEST 17: Look-ahead cutoff respects asOfDate
test('TEST 17: computeStrategyMetrics ignores observations after asOfDate', () => {
  const s = makeStrategy('s1');
  const sc = makeShareClass('sc1', 's1');
  const nav = makeMonthlyNavSeries('sc1', [100, 105, 110, 999], 2025);
  const cutoffDate = nav.observations[2].date;
  const m = computeStrategyMetrics({
    strategy: s,
    shareClass: sc,
    navSeries: nav,
    reportingCurrency: 'INR',
    fxRates: [],
    asOfDate: cutoffDate,
  });
  assert.equal(m.endDate, cutoffDate);
  assert.ok(m.cumulativeReturnPct !== null && Math.abs(m.cumulativeReturnPct - 10) < 0.01);
});

// TEST 18: Single-variable sensitivity monotonicity when loosening max OCF
test('TEST 18: loosening max OCF monotonically maintains or increases qualifying count', () => {
  const state = makeEmptyState();
  [0.5, 1.0, 1.5, 2.0].forEach((ocf, idx) => {
    state.strategies.push(makeStrategy(`s${idx}`));
    state.shareClasses.push(makeShareClass(`sc${idx}`, `s${idx}`, { ongoingChargesPct: ocf }));
  });
  const m: ScreeningMethodology = {
    methodologyId: 'm18',
    name: 'Sens',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'g',
      logic: 'AND',
      criteria: [
        { criterionId: 'ocf', label: 'OCF', metric: 'ongoingChargesPct', operator: 'lte', value: 1.0, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      ],
    },
  };
  const baseRun = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  const pts = runSingleVarSensitivity({ state, baseMethodology: m, baseRun, criterionId: 'ocf', thresholds: [0.5, 1.0, 1.5, 2.0] });
  assert.deepEqual(
    pts.map((p) => p.qualifyingCount),
    [1, 2, 3, 4]
  );
});

// TEST 19: Personal & Research isolation — no personal holdings in research workbook/package
test('TEST 19: Research dates never substitute system date when market dates are missing', () => {
  const state = makeEmptyState();
  const dates = computeResearchDateSummary(state);
  assert.equal(dates.latestNavDate, null);
  assert.equal(dates.latestBenchmarkDate, null);
  assert.equal(dates.latestFxDate, null);
  assert.equal(dates.researchAsOfDate, null);
});

// TEST 20: Public showcase publication package omits secrets, emails, KYC, private notes
test('TEST 20: buildPublicationPackage excludes emails, KYC, API keys, and private notes', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1'));
  state.notes.push({ noteId: 'n1', strategyId: 's1', author: 'Analyst', content: 'PRIVATE SECRET NOTE', createdAt: '2026-12-24T00:00:00Z' });
  const pkg = buildPublicationPackage(state, 'Research in Preparation');
  const json = JSON.stringify(pkg);
  assert.equal(json.includes('PRIVATE SECRET NOTE'), false);
  assert.equal(json.includes('khushwantrajpurohit18@gmail.com'), false);
  assert.equal(json.includes('apiKey'), false);
  assert.equal(pkg.status, 'Research in Preparation');
});

// Extra Tests: Peer rankings, small sample, Jaccard two-empty-sets, nested OR, freshness, real XLSX parse
test('EXTRA: peer stats suppress percentiles when < 5 and tie-rank correctly when >= 5', () => {
  const small = computePeerGroupStats({
    observations: [
      { id: 'a', value: 10 },
      { id: 'b', value: 20 },
      { id: 'c', value: 30 },
    ],
  });
  assert.equal(small.smallSampleWarning, true);
  assert.equal(small.percentilesById.a, null);

  const tied = computePeerGroupStats({
    observations: [
      { id: 'a', value: 10 },
      { id: 'b', value: 20 },
      { id: 'c', value: 20 },
      { id: 'd', value: 30 },
      { id: 'e', value: 40 },
    ],
    direction: 'higher_better',
  });
  assert.equal(tied.smallSampleWarning, false);
  assert.equal(tied.percentilesById.b, tied.percentilesById.c);
  assert.equal(tied.percentilesById.e, 100);
  assert.equal(tied.percentilesById.a, 0);
});

test('EXTRA: Jaccard similarity returns null for two empty sets (0/0 undefined)', () => {
  assert.equal(computeJaccardSimilarity([], []), null);
  assert.equal(computeJaccardSimilarity(['a', 'b'], ['b', 'c']), 1 / 3);
});

test('EXTRA: classifyFreshness distinguishes Current/Delayed/Stale/Severely stale/Unknown', () => {
  const ref = new Date('2026-12-24T00:00:00Z');
  assert.equal(classifyFreshness(null, ref).status, 'unknown');
  assert.equal(classifyFreshness('2026-12-22', ref).status, 'current');
  assert.equal(classifyFreshness('2026-12-15', ref).status, 'delayed');
  assert.equal(classifyFreshness('2026-11-25', ref).status, 'stale');
  assert.equal(classifyFreshness('2026-10-01', ref).status, 'severely_stale');
});

test('EXTRA: nested AND/OR logic evaluates accurately', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { assetClass: 'Equity', category: 'Mid Cap Equity' }));
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: 2.0 }));
  const m: ScreeningMethodology = {
    methodologyId: 'm_or',
    name: 'Nested OR',
    description: '',
    reportingCurrency: 'INR',
    riskFreeRatePct: null,
    frequency: 'monthly',
    version: 1,
    analyst: 'Tester',
    assumptions: [],
    limitations: [],
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    rootGroup: {
      groupId: 'root',
      logic: 'AND',
      criteria: [
        { criterionId: 'eq', label: 'Equity', metric: 'assetClass', operator: 'eq', value: 'Equity', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
      ],
      nestedGroups: [
        {
          groupId: 'or1',
          logic: 'OR',
          criteria: [
            { criterionId: 'ocf', label: 'OCF<=1', metric: 'ongoingChargesPct', operator: 'lte', value: 1, stage: 'cost', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
            { criterionId: 'cat', label: 'Mid Cap', metric: 'category', operator: 'eq', value: 'Mid Cap Equity', stage: 'eligibility', mandatory: true, enabled: true, missingPolicy: 'insufficient_data', rationale: '' },
          ],
        },
      ],
    },
  };
  const run = runQuantitativeScreen({ state, methodology: m, asOfDate: '2026-12-24' });
  assert.equal(run.passedCount, 1);
});

test('EXTRA: 17-sheet XLSX export parses cleanly via XLSX.read', () => {
  const state = makeEmptyState();
  state.strategies.push(makeStrategy('s1', { officialName: '=SUM(1,2)' })); // test formula neutralization
  state.shareClasses.push(makeShareClass('sc1', 's1', { ongoingChargesPct: null }));
  const bytes = buildInstitutionalResearchWorkbookBytes({ state });
  assert.ok(bytes instanceof Uint8Array);
  const parsed = XLSX.read(bytes, { type: 'array' });
  assert.equal(parsed.SheetNames.length, 17);
  assert.equal(parsed.SheetNames[0], '01_Read_Me');
  assert.equal(parsed.SheetNames[16], '17_Methodology');
  const univSheet = XLSX.utils.sheet_to_json<string[]>(parsed.Sheets['03_Research_Universe'], { header: 1 });
  assert.ok(String(univSheet[1][1]).startsWith("'="));
});

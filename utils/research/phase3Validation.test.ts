import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { PortfolioHoldingsSnapshot, ResearchWorkspaceState, StrategyFinancialMetrics } from '../../types/research';
import { createInitialResearchState, createPublicCaseStudyDemoState } from '../../data/researchSeed';
import { createPreliminaryDiscoveryLeads, FLAGSHIP_RESEARCH_PROJECT, WORKSPACE_MODE_LABELS } from '../../data/researchCandidates';
import { buildStrategyEvidenceChecklist, computeResearchReadinessSummary } from './researchEvidence';
import {
  buildMonthlyCalendarHeatmap,
  buildUnderwaterSeries,
  buildWealthGrowthSeries,
  computePerformanceDependency,
  computeRollingMonthlySeries,
  evaluateStressPeriods,
  extractDrawdownEpisodes,
  resolveComparisonWindow,
} from './comparisonEngine';
import {
  computeActiveBreakEvenReturn,
  computeBrinsonFachlerAttribution,
  computeFeeImpactProjection,
  computePortfolioConcentration,
  computeRelativePerformance,
  computeWeightedHoldingsOverlap,
  selectPointInTimeHoldings,
  summarizeActiveVsPassive,
} from './attributionAndPortfolio';
import {
  compareShortlistStability,
  computeSpearmanRankCorrelation,
  computeWeightedComposite,
  DEFAULT_ACTIVE_SCORE_MODEL,
  DEFAULT_PASSIVE_SCORE_MODEL,
  normalizePeerRelativeScores,
  runResearchScoring,
  type StrategyScoreInput,
} from './researchScoring';
import {
  generateDeterministicInsights,
  generateDueDiligenceQuestions,
  validateAiCommentaryNumbers,
} from './investmentInsights';
import { buildPhase3ResearchWorkbookBytes, PHASE3_WORKBOOK_SHEET_NAMES } from './researchWorkbook';
import { buildInstitutionalResearchWorkbookBytes } from './researchExports';
import {
  createNewMethodologyVersion,
  createScreeningTemplates,
  detectMaterialMethodologyChange,
  runQuantitativeScreen,
} from './screeningEngine';

function makeMonthlySeries(startYear: number, startMonth: number, count: number, monthlyGrowth = 0.01) {
  const pts: Array<{ date: string; value: number }> = [];
  let v = 100;
  let y = startYear;
  let m = startMonth;
  for (let i = 0; i < count; i++) {
    const mm = String(m).padStart(2, '0');
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    pts.push({ date: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`, value: v });
    v *= 1 + monthlyGrowth;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return pts;
}

function makeStubMetrics(overrides: Partial<StrategyFinancialMetrics> = {}): StrategyFinancialMetrics {
  return {
    strategyId: 's1',
    shareClassId: null,
    shareClassName: null,
    currency: 'GBP',
    reportingCurrency: 'GBP',
    fxApplied: false,
    fxStatus: 'native',
    isPriceOnlyNav: false,
    observationCount: 61,
    startDate: '2021-01-31',
    endDate: '2026-01-31',
    elapsedYears: 5,
    frequency: 'monthly',
    return1M: 1,
    return3M: 3,
    return6M: 6,
    returnYtd: 5,
    return1Y: 12,
    cagr3Y: 10,
    cagr5Y: 11,
    cagr10Y: null,
    cagrSinceInception: 11,
    cumulativeReturnPct: 68,
    calendarYearReturns: {},
    rolling1YWindows: 49,
    rolling3YWindows: 25,
    rolling5YWindows: 1,
    bestRolling1Y: 22,
    worstRolling1Y: -8,
    medianRolling1Y: 11,
    pctPositiveMonths: 65,
    pctPositiveYears: 80,
    annualisedVolatilityPct: 15,
    downsideDeviationPct: 8,
    semiVariance: 0.0064,
    drawdown: {
      maxDrawdownPct: -18,
      maxDrawdownMagnitudePct: 18,
      currentDrawdownPct: 0,
      avgDrawdownPct: -5.2,
      peakDate: '2022-01-31',
      peakValue: 120,
      troughDate: '2022-06-30',
      troughValue: 98.4,
      recoveryDate: '2023-03-31',
      maxRecoveryDays: 274,
      timeUnderwaterDays: 424,
      isUnrecovered: false,
    },
    var95Pct: -5,
    var99Pct: -8,
    cvar95Pct: -7,
    cvar99Pct: -10,
    skewness: -0.2,
    excessKurtosis: 0.4,
    worstMonthPct: -7.5,
    worstQuarterPct: -12,
    worstCalendarYearPct: -14,
    benchmarkId: 'MSCI-IN',
    pairedObservationCount: 60,
    beta: 0.95,
    correlation: 0.94,
    trackingErrorPct: 4.2,
    informationRatio: 0.4,
    jensensAlphaPct: 1.5,
    avgExcessReturnPct: 1.2,
    benchmarkOutperfFreqPct: 55,
    upsideCapturePct: 102,
    downsideCapturePct: 91,
    captureSpreadPct: 11,
    sharpeRatio: 0.55,
    sortinoRatio: 0.8,
    calmarRatio: 0.61,
    treynorRatio: 7.5,
    mSquaredPct: 11.2,
    omegaRatio: 1.4,
    riskFreeRatePctUsed: 4,
    unavailableReasons: {},
    ...overrides,
  };
}

function makeHoldingsSnapshot(overrides: Partial<PortfolioHoldingsSnapshot> = {}): PortfolioHoldingsSnapshot {
  return {
    snapshotId: 'h1',
    strategyId: 's1',
    disclosureDate: '2025-12-31',
    publicationDate: '2026-01-15',
    sourceProvider: 'Official Factsheet',
    isCompletePortfolio: true,
    disclosedCoveragePct: 100,
    holdings: [
      { securityName: 'HDFC Bank', identifier: 'INE040A01034', weightPct: 30, sector: 'Financials' },
      { securityName: 'Infosys', identifier: 'INE009A01021', weightPct: 20, sector: 'IT' },
      { securityName: 'TCS', identifier: 'INE467B01029', weightPct: 50, sector: 'IT' },
    ],
    ...overrides,
  };
}

test('TEST 01: Common-period comparison window aligns to latest start and earliest end', () => {
  const a = makeMonthlySeries(2020, 1, 60);
  const b = makeMonthlySeries(2022, 1, 36);
  const win = resolveComparisonWindow(
    [
      { strategyId: 'A', label: 'A', points: a },
      { strategyId: 'B', label: 'B', points: b },
    ],
    'common'
  );
  assert.equal(win.commonStart, b[0].date);
  assert.equal(win.commonEnd, b[b.length - 1].date);
  assert.equal(win.limitingStartStrategyId, 'B');
  assert.equal(win.canRankDirectly, true);

  const avail = resolveComparisonWindow(
    [
      { strategyId: 'A', label: 'A', points: a },
      { strategyId: 'B', label: 'B', points: b },
    ],
    'available'
  );
  assert.equal(avail.canRankDirectly, false);
  assert.ok(avail.warning && avail.warning.length > 0);
});

test('TEST 02: Wealth growth series computes exact £10,000, indexed 100, and cumulative %', () => {
  const s = [
    { date: '2024-01-31', value: 100 },
    { date: '2024-02-29', value: 110 },
    { date: '2024-03-31', value: 121 },
  ];
  const wg = buildWealthGrowthSeries(s, 10000);
  assert.equal(wg.series[0].value, 10000);
  assert.equal(wg.series[2].value, 12100);
  assert.equal(wg.series[2].indexed100, 121);
  assert.ok(Math.abs(wg.series[2].cumulativePct - 21) < 1e-6);
});

test('TEST 03: 61 monthly points yield exactly 49 (1Y), 25 (3Y), and 1 (5Y) rolling windows', () => {
  const pts = makeMonthlySeries(2020, 1, 61, 0.01);
  const r1 = computeRollingMonthlySeries(pts, 12);
  const r3 = computeRollingMonthlySeries(pts, 36);
  const r5 = computeRollingMonthlySeries(pts, 60);
  assert.equal(r1.validWindowsCount, 49);
  assert.equal(r3.validWindowsCount, 25);
  assert.equal(r5.validWindowsCount, 1);
  assert.match(r1.overlappingDisclosure, /overlap/i);
});

test('TEST 04: Performance dependency excludes top N months consistently with compounding', () => {
  const pts = [
    { date: '2024-01-31', value: 100 },
    { date: '2024-02-29', value: 120 }, // +20%
    { date: '2024-03-31', value: 126 }, // +5%
    { date: '2024-04-30', value: 126 }, // 0%
  ];
  const dep = computePerformanceDependency(pts, 1);
  assert.ok(dep.fullCumulativeReturnPct !== null);
  assert.ok(Math.abs((dep.fullCumulativeReturnPct ?? 0) - 26) < 1e-4);
  assert.ok(Math.abs((dep.exBestNCumulativeReturnPct ?? 0) - 5) < 1e-4);
});

test('TEST 05: Weighted holdings overlap equals sum of minimum weights using ID-first matching', () => {
  const snapA = makeHoldingsSnapshot({
    strategyId: 'A',
    holdings: [
      { securityName: 'HDFC Bank Ltd', identifier: 'INE040A01034', weightPct: 40 },
      { securityName: 'Infosys', identifier: 'INE009A01021', weightPct: 30 },
      { securityName: 'Reliance', identifier: 'INE002A01018', weightPct: 30 },
    ],
  });
  const snapB = makeHoldingsSnapshot({
    strategyId: 'B',
    holdings: [
      { securityName: 'HDFC BANK', identifier: 'INE040A01034', weightPct: 25 },
      { securityName: 'Infosys Ltd', identifier: 'INE009A01021', weightPct: 25 },
      { securityName: 'ICICI Bank', identifier: 'INE090A01021', weightPct: 50 },
    ],
  });
  const ov = computeWeightedHoldingsOverlap(snapA, snapB);
  assert.equal(ov.available, true);
  assert.equal(ov.weightedOverlapPct, 50);
  assert.equal(ov.commonCount, 2);
  assert.equal(ov.isLowerBound, false);
});

test('TEST 06: Complete holdings HHI and effective holdings compute accurately', () => {
  const snap = makeHoldingsSnapshot({
    isCompletePortfolio: true,
    disclosedCoveragePct: 100,
    holdings: [
      { securityName: 'A', weightPct: 25 },
      { securityName: 'B', weightPct: 25 },
      { securityName: 'C', weightPct: 25 },
      { securityName: 'D', weightPct: 25 },
    ],
  });
  const conc = computePortfolioConcentration(snap);
  assert.ok(Math.abs((conc.hhi ?? 0) - 0.25) < 1e-6);
  assert.ok(Math.abs((conc.effectiveNumberOfHoldings ?? 0) - 4) < 1e-6);
  assert.equal(conc.warning, null);
});

test('TEST 07: Partial holdings disclosure (<85% or incomplete flag) suppresses full-portfolio HHI', () => {
  const partial = makeHoldingsSnapshot({
    isCompletePortfolio: false,
    disclosedCoveragePct: 52,
    holdings: [
      { securityName: 'A', weightPct: 30 },
      { securityName: 'B', weightPct: 22 },
    ],
  });
  const conc = computePortfolioConcentration(partial);
  assert.equal(conc.hhi, null);
  assert.equal(conc.effectiveNumberOfHoldings, null);
  assert.ok(conc.warning && /suppressed/i.test(conc.warning));
});

test('TEST 08: Arithmetic excess vs geometric relative return are distinguished', () => {
  const rel = computeRelativePerformance(20, 10);
  assert.equal(rel.arithmeticExcessPctPts, 10);
  assert.ok(Math.abs((rel.geometricRelativePct ?? 0) - ((1.2 / 1.1 - 1) * 100)) < 1e-6);
});

test('TEST 09: Non-overlapping drawdown episodes and underwater series computed cleanly', () => {
  const pts = [
    { date: '2024-01-31', value: 100 },
    { date: '2024-02-29', value: 80 }, // -20%
    { date: '2024-03-31', value: 100 }, // recovered
    { date: '2024-04-30', value: 90 }, // -10%
  ];
  const eps = extractDrawdownEpisodes(pts);
  assert.ok(eps.length >= 2);
  assert.ok(Math.abs(eps[0].maxDrawdownPct - -20) < 1e-6);
  const uw = buildUnderwaterSeries(pts);
  assert.ok(Math.abs(uw[1].drawdownPct - -20) < 1e-9);
});

test('TEST 10: Stress periods never backfill returns prior to series inception', () => {
  const late = makeMonthlySeries(2023, 1, 24);
  const res = evaluateStressPeriods(late, [
    { id: 'covid', label: 'COVID-19 Shock', startDate: '2020-02-01', endDate: '2020-03-31', description: 'Shock', verificationNote: 'Verified' },
  ]);
  assert.equal(res[0].available, false);
  assert.equal(res[0].fundReturnPct, null);
});

test('TEST 11: Monthly calendar heatmap flags incomplete partial years', () => {
  const pts = makeMonthlySeries(2023, 12, 16); // Dec 2023 baseline + 12 full months 2024 + 3 months 2025
  const heat = buildMonthlyCalendarHeatmap(pts);
  const y2024 = heat.find((h) => h.year === 2024);
  const y2025 = heat.find((h) => h.year === 2025);
  assert.ok(y2024 && y2025);
  assert.equal(y2024.isIncompleteYear, false);
  assert.equal(y2025.isIncompleteYear, true);
});

test('TEST 12: Peer-relative score normalization handles ascending, reversed, and tied sets', () => {
  const asc = normalizePeerRelativeScores(
    [
      { id: 'A', value: 10 },
      { id: 'B', value: 20 },
      { id: 'C', value: 30 },
      { id: 'D', value: 40 },
      { id: 'E', value: 50 },
    ],
    'higher_better'
  );
  assert.deepEqual(['A', 'B', 'C', 'D', 'E'].map((k) => asc.get(k)), [0, 25, 50, 75, 100]);

  const desc = normalizePeerRelativeScores(
    [
      { id: 'A', value: 10 },
      { id: 'B', value: 20 },
      { id: 'C', value: 30 },
      { id: 'D', value: 40 },
      { id: 'E', value: 50 },
    ],
    'lower_better'
  );
  assert.deepEqual(['A', 'B', 'C', 'D', 'E'].map((k) => desc.get(k)), [100, 75, 50, 25, 0]);

  const tied = normalizePeerRelativeScores(
    [
      { id: 'A', value: 5 },
      { id: 'B', value: 5 },
      { id: 'C', value: 5 },
    ],
    'higher_better'
  );
  assert.deepEqual(['A', 'B', 'C'].map((k) => tied.get(k)), [50, 50, 50]);
});

test('TEST 13: Research scoring strict mode suppresses composite when mandatory pillar missing', () => {
  const comp = computeWeightedComposite(
    [
      { pillarId: 'risk', weightPct: 50, score: null, mandatory: true },
      { pillarId: 'cost', weightPct: 50, score: 70, mandatory: false },
    ],
    'strict'
  );
  assert.equal(comp.compositeScore, null);
  assert.ok(comp.missingWeightPct > 0);
});

test('TEST 14: Spearman rank correlation equals 1.0 for identical rankings and -1.0 for reversed', () => {
  const rA = [
    { id: 'A', rank: 1 },
    { id: 'B', rank: 2 },
    { id: 'C', rank: 3 },
    { id: 'D', rank: 4 },
    { id: 'E', rank: 5 },
  ];
  const rRev = [
    { id: 'E', rank: 1 },
    { id: 'D', rank: 2 },
    { id: 'C', rank: 3 },
    { id: 'B', rank: 4 },
    { id: 'A', rank: 5 },
  ];
  assert.equal(computeSpearmanRankCorrelation(rA, rA), 1);
  assert.equal(computeSpearmanRankCorrelation(rA, rRev), -1);
  assert.ok(Math.abs((compareShortlistStability(['A', 'B'], ['A', 'C']) ?? 0) - 1 / 3) < 1e-6);
  assert.equal(compareShortlistStability([], []), null);
});

test('TEST 15: Small-sample (<5) peer group suppresses default scores unless explicitly overridden', () => {
  const items: StrategyScoreInput[] = ['1', '2', '3'].map((id) => ({
    strategyId: id,
    officialName: `Strategy ${id}`,
    activePassive: 'Active',
    metrics: makeStubMetrics({ strategyId: id }),
    ongoingChargesPct: 0.5,
  }));
  const suppressed = runResearchScoring({ items, model: DEFAULT_ACTIVE_SCORE_MODEL, allowSmallSample: false });
  assert.equal(suppressed.suppressed, true);
  assert.equal(suppressed.results[0].compositeScore, null);

  const overridden = runResearchScoring({ items, model: DEFAULT_ACTIVE_SCORE_MODEL, allowSmallSample: true });
  assert.equal(overridden.suppressed, false);
  assert.equal(DEFAULT_PASSIVE_SCORE_MODEL.pillars.reduce((s, p) => s + p.weightPct, 0), 100);
});

test('TEST 16: Active management break-even return matches multiplicative formula (~9.0931%)', () => {
  const res = computeActiveBreakEvenReturn({
    passiveGrossReturnPct: 8,
    passiveFeePct: 0.2,
    activeFeePct: 1.2,
  });
  const expected = (((1 + 0.08) * (1 - 0.002)) / (1 - 0.012) - 1) * 100;
  assert.ok(Math.abs((res.requiredActiveGrossPct ?? 0) - expected) < 1e-6);
  assert.ok(Math.abs((res.requiredActiveGrossPct ?? 0) - 9.0931) < 0.001);
});

test('TEST 17: Multiplicative fee impact projection never double-deducts historical NAV returns', () => {
  const proj = computeFeeImpactProjection({
    initialAmount: 10000,
    grossAnnualReturnPct: 10,
    annualRecurringChargePct: 1,
    horizonYears: 10,
  });
  const expectedNet = 10000 * Math.pow(1.1 * 0.99, 10);
  assert.ok(Math.abs(proj.netTerminal - expectedNet) < 1e-4);
  assert.match(proj.disclaimer, /never deduct/i);
});

test('TEST 18: Active vs Passive summary handles empty sets honestly without zero-filling', () => {
  const avp = summarizeActiveVsPassive([]);
  assert.equal(avp.activeMedianOcfPct, null);
  assert.equal(avp.passiveMedianCagr3YPct, null);
  assert.equal(avp.pctActiveBeatingPassive3Y, null);
});

test('TEST 19: Point-in-time holdings selector excludes disclosures published after asOfDate', () => {
  const oldSnap = makeHoldingsSnapshot({ snapshotId: 'old', disclosureDate: '2025-06-30', publicationDate: '2025-07-15' });
  const futureSnap = makeHoldingsSnapshot({ snapshotId: 'future', disclosureDate: '2025-12-31', publicationDate: '2026-01-20' });
  const picked = selectPointInTimeHoldings([oldSnap, futureSnap], 's1', '2025-12-31');
  assert.equal(picked?.snapshotId, 'old');
});

test('TEST 20: Brinson-Fachler attribution reconciles Allocation + Selection + Interaction to active return', () => {
  const attr = computeBrinsonFachlerAttribution([
    { segment: 'Financials', portfolioWeight: 0.4, benchmarkWeight: 0.3, portfolioReturn: 0.15, benchmarkReturn: 0.1 },
    { segment: 'IT', portfolioWeight: 0.6, benchmarkWeight: 0.7, portfolioReturn: 0.08, benchmarkReturn: 0.12 },
  ]);
  assert.equal(attr.available, true);
  assert.ok(Math.abs(attr.reconciliationDiff ?? 1) < 1e-9);
});

test('TEST 21: Deterministic 8-part insights & AI numeric guard reject ungrounded numbers', () => {
  const insights = generateDeterministicInsights({
    strategyName: 'Test Fund',
    metrics: makeStubMetrics(),
    ongoingChargesPct: 0.85,
    benchmarkName: 'MSCI India',
  });
  assert.ok(insights.length >= 2);
  assert.ok(insights[0].observation && insights[0].evidence && insights[0].limitation && insights[0].followUpQuestion);

  const bad = validateAiCommentaryNumbers('The fund returned 47.9% with alpha of 19.3%.', [12, 10, 1.5]);
  assert.equal(bad.isGrounded, false);
  assert.ok(bad.unsupportedNumbers.length >= 1);

  const ok = validateAiCommentaryNumbers('The fund returned 12% over 1Y with 10% 3Y CAGR.', [12, 10]);
  assert.equal(ok.isGrounded, true);
});

test('TEST 22: Discovery queue has 10 strictly unverified leads with zero fabricated data', () => {
  const leads = createPreliminaryDiscoveryLeads();
  assert.equal(leads.length, 10);
  assert.ok(leads.every((l) => l.verificationStatus === 'unverified_lead'));
  assert.ok(leads.some((l) => l.isBroadRegionalMandate === true));
  assert.equal(FLAGSHIP_RESEARCH_PROJECT.reportingCurrency, 'GBP');
  assert.equal(WORKSPACE_MODE_LABELS.PUBLIC_READ_ONLY, 'PUBLIC RESEARCH — READ ONLY');
});

test('TEST 23: 33-item evidence checklist & DDQ generator work with zero fabrication', () => {
  const state = createInitialResearchState();
  const s = {
    strategyId: 's1',
    officialName: 'Unverified India Fund',
    managementCompany: 'Example AMC',
    assetClass: 'Equity' as const,
    category: 'Large Cap Equity' as const,
    activePassive: 'Active' as const,
    legalStructure: 'UCITS Fund' as const,
    fundStatus: 'Active' as const,
    accessibilityStatus: 'unknown' as const,
    researchStatus: 'Under Review' as const,
    verificationStatus: 'user_entered_unverified' as const,
    sourceProvider: 'Manual',
    fieldEvidence: {},
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  state.strategies = [s];
  const checklist = buildStrategyEvidenceChecklist({ strategy: s, state, asOfDate: '2026-01-31' });
  assert.ok(checklist.items.length >= 30);
  const readiness = computeResearchReadinessSummary(state, '2026-01-31');
  assert.equal(readiness.verifiedUkAccessibleCount, 0);
  const ddqs = generateDueDiligenceQuestions(
    state,
    new Map([['s1', makeStubMetrics({ drawdown: { ...makeStubMetrics().drawdown, maxDrawdownPct: -25 } })]])
  );
  assert.ok(ddqs.some((q) => q.category === 'Accessibility'));
  assert.ok(ddqs.some((q) => q.category === 'Costs'));
  assert.ok(ddqs.some((q) => q.category === 'Downside Protection'));
});

test('TEST 24: Mandatory override guard & material methodology versioning enforce governance', () => {
  const state: ResearchWorkspaceState = createInitialResearchState();
  const baseMeth = createScreeningTemplates()[0];
  const disabledUk = {
    ...baseMeth,
    rootGroup: {
      ...baseMeth.rootGroup,
      criteria: baseMeth.rootGroup.criteria.map((r) =>
        r.criterionId.includes('uk') || r.metric === 'accessibilityStatus' ? { ...r, enabled: false } : r
      ),
    },
  };
  assert.equal(detectMaterialMethodologyChange(baseMeth, disabledUk).length > 0, true);
  const bumped = createNewMethodologyVersion(baseMeth, disabledUk, 'Disabled UK access for test');
  assert.equal(bumped.version, baseMeth.version + 1);
  assert.throws(() => {
    runQuantitativeScreen({
      state,
      methodology: disabledUk,
      asOfDate: '2026-01-31',
      requireOverrideJustification: true,
    });
  });
});

test('TEST 25: 27-sheet Phase 3 XLSX workbook round-trips cleanly via XLSX.read and preserves Phase 2 17-sheet workbook', () => {
  const state = createPublicCaseStudyDemoState();
  const phase3Bytes = buildPhase3ResearchWorkbookBytes({ state, asOfDate: '2026-01-31' });
  const wb3 = XLSX.read(phase3Bytes, { type: 'array' });
  assert.equal(wb3.SheetNames.length, 27);
  assert.deepEqual(wb3.SheetNames, [...PHASE3_WORKBOOK_SHEET_NAMES]);

  const phase2Bytes = buildInstitutionalResearchWorkbookBytes({ state });
  const wb2 = XLSX.read(phase2Bytes, { type: 'array' });
  assert.equal(wb2.SheetNames.length, 17);
});

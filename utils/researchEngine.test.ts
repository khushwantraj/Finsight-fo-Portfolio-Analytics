import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IMPORT_TEMPLATES,
  applyUniverseFilters,
  buildSafeCsv,
  buildTemplateXlsxBytes,
  computeResearchDataQualityWarnings,
  computeStrategyCompleteness,
  computeUniverseMetrics,
  createResearchSnapshot,
  detectNavObservationGaps,
  exportResearchWorkbookXlsx,
  formatQuoteValue,
  formatResearchPct,
  inferAmfiSchemeMetadata,
  parseResearchXlsxArrayBuffer,
  validateImportRows,
} from './researchEngine';
import {
  DEFAULT_RESEARCH_FILTERS,
  createInitialResearchState,
  createPublicCaseStudyDemoState,
} from '../data/researchSeed';
import { applyImportBatchToState } from '../components/research/ResearchImportModal';
import { buildSearchResults } from './analyst';
import { ExpenseCategory } from '../types';
import type { FundShareClass, FundStrategy, ResearchWorkspaceState } from '../types/research';

function makeStrategy(overrides: Partial<FundStrategy> = {}): FundStrategy {
  const now = '2026-12-01T00:00:00.000Z';
  return {
    strategyId: 'str_test_1',
    officialName: 'Example India Equity Fund',
    managementCompany: 'Example AMC',
    assetClass: 'Equity',
    category: 'Flexi Cap Equity',
    activePassive: 'Active',
    legalStructure: 'Mutual Fund',
    domicile: 'India',
    fundStatus: 'Active',
    researchStatus: 'Discovered',
    accessibilityStatus: 'requires_verification',
    totalAum: null,
    aumCurrency: 'INR',
    verificationStatus: 'verified_provider_data',
    sourceProvider: 'AMFI (api.mfapi.in)',
    fieldEvidence: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeShareClass(overrides: Partial<FundShareClass> = {}): FundShareClass {
  const now = '2026-12-01T00:00:00.000Z';
  return {
    shareClassId: 'sc_test_1',
    strategyId: 'str_test_1',
    shareClassName: 'Direct Plan - Growth',
    planType: 'Direct',
    distributionPolicy: 'Growth',
    baseCurrency: 'INR',
    shareClassCurrency: 'INR',
    hedgingStatus: 'Unknown',
    ongoingChargesPct: null,
    terPct: null,
    latestNav: null,
    verificationStatus: 'verified_provider_data',
    sourceProvider: 'AMFI (api.mfapi.in)',
    fieldEvidence: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('formatResearchPct never formats missing fees as 0.00%', () => {
  assert.equal(formatResearchPct(null), 'N/A');
  assert.equal(formatResearchPct(undefined), 'N/A');
  assert.equal(formatResearchPct(Number.NaN), 'N/A');
  assert.equal(formatResearchPct(0), '0.00%');
  assert.equal(formatResearchPct(0.68), '0.68%');
});

test('formatQuoteValue distinguishes GBX pence from GBP pounds', () => {
  const pence = formatQuoteValue(450.5, 'GBX');
  const pounds = formatQuoteValue(4.505, 'GBP');
  assert.match(pence, /GBX|p/i);
  assert.match(pence, /450\.50/);
  assert.match(pounds, /£|GBP/);
  assert.match(pounds, /4\.51|4\.505/);
  assert.equal(formatQuoteValue(null, 'GBX'), 'N/A');
});

test('Security Master separates 1 Strategy from 2 Share Classes via AMFI inference', () => {
  const direct = inferAmfiSchemeMetadata('Parag Parikh Flexi Cap Fund - Direct Plan - Growth');
  const regular = inferAmfiSchemeMetadata('Parag Parikh Flexi Cap Fund - Regular Plan - Growth');
  assert.equal(direct.strategyName, regular.strategyName);
  assert.equal(direct.planType, 'Direct');
  assert.equal(regular.planType, 'Regular');
  assert.equal(direct.distributionPolicy, 'Growth');

  const state: ResearchWorkspaceState = {
    ...createInitialResearchState('2026-12-01T00:00:00.000Z'),
    strategies: [makeStrategy({ strategyId: 'str_ppfas', officialName: direct.strategyName })],
    shareClasses: [
      makeShareClass({ shareClassId: 'sc_dir', strategyId: 'str_ppfas', shareClassName: 'Direct Plan - Growth', planType: 'Direct', amfiSchemeCode: '122639' }),
      makeShareClass({ shareClassId: 'sc_reg', strategyId: 'str_ppfas', shareClassName: 'Regular Plan - Growth', planType: 'Regular', amfiSchemeCode: '122640' }),
    ],
  };

  const warnings = computeResearchDataQualityWarnings(state, new Date('2026-12-28T00:00:00Z'));
  const metrics = computeUniverseMetrics(state, warnings);
  assert.equal(metrics.totalStrategies, 1);
  assert.equal(metrics.totalShareClasses, 2);
});

test('applyUniverseFilters distinguishes missing AUM/OCF from failed numeric thresholds', () => {
  const state: ResearchWorkspaceState = {
    ...createInitialResearchState('2026-12-01T00:00:00.000Z'),
    strategies: [
      makeStrategy({ strategyId: 'str_missing', officialName: 'Missing Fee Fund', totalAum: null }),
      makeStrategy({ strategyId: 'str_low', officialName: 'Small Fee Fund', totalAum: 500 }),
      makeStrategy({ strategyId: 'str_high', officialName: 'Large Fund', totalAum: 5000 }),
    ],
    shareClasses: [
      makeShareClass({ shareClassId: 'sc_missing', strategyId: 'str_missing', ongoingChargesPct: null }),
      makeShareClass({ shareClassId: 'sc_low', strategyId: 'str_low', ongoingChargesPct: 0.45 }),
      makeShareClass({ shareClassId: 'sc_high', strategyId: 'str_high', ongoingChargesPct: 1.5 }),
    ],
  };

  const aumFiltered = applyUniverseFilters(state, {
    ...DEFAULT_RESEARCH_FILTERS,
    minAum: '1000',
  });
  assert.deepEqual(aumFiltered.strategies.map((s) => s.strategyId), ['str_high']);
  assert.equal(aumFiltered.excludedCount, 2);
  assert.equal(aumFiltered.insufficientDataCount, 1);

  const maxOcf = applyUniverseFilters(state, {
    ...DEFAULT_RESEARCH_FILTERS,
    maxOngoingCharges: '0.75',
  });
  assert.deepEqual(maxOcf.strategies.map((s) => s.strategyId), ['str_low']);
  assert.equal(maxOcf.excludedCount, 2);
  assert.equal(maxOcf.insufficientDataCount, 1);
});

test('All 12 import templates exist and round-trip through native XLSX', () => {
  assert.equal(IMPORT_TEMPLATES.length, 12);
  for (const tpl of IMPORT_TEMPLATES) {
    const bytes = buildTemplateXlsxBytes(tpl.type);
    assert.ok(bytes instanceof Uint8Array);
    assert.ok(bytes.byteLength > 100, `Template ${tpl.type} XLSX should be non-empty`);
    const parsed = parseResearchXlsxArrayBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    );
    assert.ok(parsed.headers.length >= tpl.requiredColumns.length);
  }

  const state = createPublicCaseStudyDemoState();
  const workbookBytes = exportResearchWorkbookXlsx({
    strategies: state.strategies,
    shareClasses: state.shareClasses,
    listings: state.listings,
  });
  assert.ok(workbookBytes instanceof Uint8Array);
  assert.ok(workbookBytes.byteLength > 100);
});

test('buildSafeCsv neutralizes spreadsheet formula injection', () => {
  const csv = buildSafeCsv(['Name', 'Note'], [['=SUM(A1:A2)', '+100'], ['-cmd', '@calc']]);
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes("'+100"));
  assert.ok(csv.includes("'-cmd"));
  assert.ok(csv.includes("'@calc"));
});

test('validateImportRows catches missing IDs, future dates, negative NAVs, invalid currencies, duplicates & fee warnings', () => {
  const existingState: ResearchWorkspaceState = {
    ...createInitialResearchState('2026-12-01T00:00:00.000Z'),
    strategies: [
      makeStrategy({ strategyId: 'str_existing', officialName: 'Existing Fund', managementCompany: 'Existing AMC' }),
    ],
    shareClasses: [
      makeShareClass({ shareClassId: 'sc_existing', strategyId: 'str_existing', isin: 'INF209K01157' }),
    ],
  };

  const stratRes = validateImportRows({
    datasetType: 'strategy_master',
    existingState,
    todayIso: '2026-12-28',
    rows: [
      {
        officialName: 'Existing Fund',
        managementCompany: 'Existing AMC',
        assetClass: 'Equity',
        category: 'Flexi Cap Equity',
        activePassive: 'Active',
        legalStructure: 'UCITS Fund',
        domicile: 'Ireland',
        fundStatus: 'Active',
      },
      {
        officialName: '',
        managementCompany: 'Alpha AMC',
        assetClass: 'Equity',
        category: 'Flexi Cap Equity',
        activePassive: 'Active',
        legalStructure: 'UCITS Fund',
        domicile: 'Ireland',
        fundStatus: 'Active',
        inceptionDate: '2099-01-01',
        aumCurrency: 'ZZZ',
      },
    ],
  });
  assert.equal(stratRes.duplicateRows.length, 1);
  assert.ok(stratRes.errors.some((e) => e.field === 'officialName'));
  assert.ok(stratRes.errors.some((e) => e.field === 'inceptionDate'));
  assert.ok(stratRes.errors.some((e) => e.field === 'aumCurrency'));

  const navRes = validateImportRows({
    datasetType: 'historical_nav',
    existingState,
    todayIso: '2026-12-28',
    rows: [
      { shareClassId: 'sc_existing', date: '2026-12-20', nav: '-5.2', currency: 'INR' },
      { shareClassId: 'sc_existing', date: '2029-01-01', nav: '12.4', currency: 'INR' },
    ],
  });
  assert.ok(navRes.errors.some((e) => e.field === 'nav'));
  assert.ok(navRes.errors.some((e) => e.field === 'date'));

  const scRes = validateImportRows({
    datasetType: 'share_class_master',
    existingState,
    todayIso: '2026-12-28',
    rows: [
      {
        strategyId: 'str_existing',
        shareClassName: 'USD Clean',
        planType: 'Institutional',
        distributionPolicy: 'Accumulation',
        shareClassCurrency: 'USD',
        quoteUnit: 'USD',
        hedgingStatus: 'Unhedged',
        ongoingChargesPct: '0.75',
        terPct: '1.50',
        isin: 'INF209K01157',
      },
    ],
  });
  assert.equal(scRes.duplicateRows.length, 1);
  assert.ok(scRes.warnings.some((w) => w.field === 'ongoingChargesPct'));
});

test('detectNavObservationGaps identifies gaps exceeding threshold', () => {
  const gaps = detectNavObservationGaps([
    { date: '2026-11-01' },
    { date: '2026-11-04' },
    { date: '2026-11-25' },
  ], 10);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].from, '2026-11-04');
  assert.equal(gaps[0].to, '2026-11-25');
  assert.equal(gaps[0].days, 21);
});

test('createResearchSnapshot produces an immutable deep copy', () => {
  const state = createInitialResearchState('2026-12-01T00:00:00.000Z');
  const strategy = makeStrategy({ strategyId: 'str_snap', officialName: 'Snapshot Fund', totalAum: 1000 });
  const shareClass = makeShareClass({ shareClassId: 'sc_snap', strategyId: 'str_snap', ongoingChargesPct: 0.62 });
  state.strategies.push(strategy);
  state.shareClasses.push(shareClass);
  state.collections[0].instruments.push({
    strategyId: 'str_snap',
    shareClassId: 'sc_snap',
    addedAt: '2026-12-01T00:00:00.000Z',
    inclusionReason: 'Core candidate',
    status: 'Included',
  });

  const snapshot = createResearchSnapshot({
    collection: state.collections[0],
    state,
    label: 'Initial Review',
  });

  // Mutate live state after snapshot creation
  state.strategies[0].totalAum = 999999;
  state.shareClasses[0].ongoingChargesPct = 2.5;
  state.strategies[0].officialName = 'Renamed Later';

  assert.equal(snapshot.frozenInstruments[0].officialName, 'Snapshot Fund');
  assert.equal(snapshot.frozenInstruments[0].totalAum, 1000);
  assert.equal(snapshot.frozenInstruments[0].ongoingChargesPct, 0.62);
});

test('applyImportBatchToState commits and preserves rollback data cleanly', () => {
  const base = createInitialResearchState('2026-12-01T00:00:00.000Z');
  const rows = [
    {
      officialName: 'Imported India Equity UCITS',
      managementCompany: 'Global Issuer',
      assetClass: 'Equity',
      category: 'Flexi Cap Equity',
      activePassive: 'Passive',
      legalStructure: 'UCITS Fund',
      domicile: 'Ireland',
      fundStatus: 'Active',
      aumCurrency: 'USD',
      sourceProvider: 'Official Factsheet',
    },
  ];
  const validation = validateImportRows({
    datasetType: 'strategy_master',
    rows,
    existingState: base,
    todayIso: '2026-12-28',
  });
  const { nextState, batch } = applyImportBatchToState(base, {
    datasetType: 'strategy_master',
    fileName: 'test.xlsx',
    format: 'XLSX',
    mappedRows: rows,
    duplicatePolicy: 'skip',
    validation,
  });

  assert.equal(batch.rowsAdded, 1);
  assert.equal(nextState.strategies.length, 1);
  assert.equal(nextState.importBatches.length, 1);
  assert.equal(batch.rollbackData?.addedStrategyIds.length, 1);
  assert.equal(batch.batchId, nextState.importBatches[0].batchId);
});

test('computeResearchDataQualityWarnings emits actionable fields and excludes financial quality claim', () => {
  const state: ResearchWorkspaceState = {
    ...createInitialResearchState('2026-12-01T00:00:00.000Z'),
    strategies: [makeStrategy({ strategyId: 'str_dq' })],
    shareClasses: [makeShareClass({ shareClassId: 'sc_dq', strategyId: 'str_dq' })],
  };
  const completeness = computeStrategyCompleteness(state.strategies[0], state.shareClasses, state.documents);
  assert.ok(completeness.pct < 100);

  const warnings = computeResearchDataQualityWarnings(state, new Date('2026-12-28T00:00:00Z'));
  assert.ok(warnings.some((w) => w.code === 'SURVIVORSHIP_BIAS'));
  assert.ok(warnings.some((w) => w.code === 'MISSING_BENCHMARK'));
  for (const w of warnings) {
    assert.ok(w.what.length > 0 && w.why.length > 0 && w.affectedAnalysis.length > 0 && w.howToResolve.length > 0);
  }
});

test('buildSearchResults isolates Public Research Case Study from personal holdings and expenses', () => {
  const demoState = createPublicCaseStudyDemoState();
  const leaked = buildSearchResults({
    query: 'Secret Personal',
    investments: [
      { id: 'inv_1', name: 'Secret Personal Holding', symbol: 'SPH', type: 'Stock', quantity: 10, purchasePrice: 100, currentPrice: 120, purchaseDate: '2024-01-01' },
    ],
    watchlist: [],
    expenses: [
      { id: 'exp_1', name: 'Secret Personal Expense', category: ExpenseCategory.OTHER, amount: 500, date: '2026-12-01' },
    ],
    researchState: demoState,
    isResearchDemoMode: true,
  });
  assert.equal(leaked.some((r) => r.title.includes('Secret Personal')), false);

  const foundResearch = buildSearchResults({
    query: 'Mandate',
    investments: [],
    watchlist: [],
    expenses: [],
    researchState: demoState,
    isResearchDemoMode: true,
  });
  assert.ok(foundResearch.some((r) => r.page === 'researchMandates'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDashboardAnalystBriefing,
  buildSearchResults,
  computeKycRiskProfile,
  evaluateWatchlistAlert,
  filterChartPointsByDate,
  filterItemsByDate,
  maskPanNumber,
  resolveDateBounds,
  validatePanFormat,
} from './analyst';
import { ExpenseCategory, type PersonalFinanceData, type WatchlistItem } from '../types';

test('resolveDateBounds and filterItemsByDate support presets and custom range', () => {
  const ref = new Date('2026-12-21T00:00:00Z');
  const bounds1M = resolveDateBounds({ preset: '1M' }, ref);
  assert.equal(bounds1M.start, '2026-11-21');
  assert.equal(bounds1M.end, '2026-12-21');

  const items = [
    { id: '1', date: '2025-01-01' },
    { id: '2', date: '2026-12-01' },
  ];
  const filtered = filterItemsByDate(items, { preset: '1M' }, ref);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, '2');

  const chartPoints = [
    { date: new Date('2025-01-01'), nominalValue: 100, realValue: 95 },
    { date: new Date('2026-12-10'), nominalValue: 120, realValue: 112 },
  ];
  assert.equal(filterChartPointsByDate(chartPoints, { preset: '1M' }, ref).length, 1);
});

test('evaluateWatchlistAlert detects entry zone vs above target', () => {
  const base: WatchlistItem = {
    id: 'w1',
    name: 'NIFTY BEES',
    symbol: 'NIFTYBEES.BSE',
    assetKind: 'Equity/ETF',
    currentPrice: 245,
    targetPrice: 250,
    currency: 'INR',
    priceSource: 'Alpha Vantage',
    lastUpdated: '2026-12-21T00:00:00Z',
  };
  const entry = evaluateWatchlistAlert(base);
  assert.equal(entry.status, 'below_target');
  assert.ok((entry.deltaPct ?? 0) < 0);

  const high = evaluateWatchlistAlert({ ...base, currentPrice: 265 });
  assert.equal(high.status, 'above_target');
  assert.ok((high.deltaPct ?? 0) > 0);
});

test('PAN validation & masking hide sensitive middle characters', () => {
  assert.equal(validatePanFormat('abcde1234f'), true);
  assert.equal(validatePanFormat('INVALID123'), false);
  assert.equal(maskPanNumber('abcde1234f'), 'ABC***234F');
});

test('computeKycRiskProfile maps conservative and aggressive profiles deterministically', () => {
  const conservative = computeKycRiskProfile({
    annualIncomeBracket: '<5L',
    horizonYears: 2,
    drawdownTolerance: 'Low',
  });
  assert.equal(conservative.riskTier, 'Conservative');
  assert.ok(conservative.riskScore < 40);

  const aggressive = computeKycRiskProfile({
    annualIncomeBracket: '30L+',
    horizonYears: 15,
    drawdownTolerance: 'High',
  });
  assert.equal(aggressive.riskTier, 'Aggressive');
  assert.ok(aggressive.riskScore >= 80);
});

test('buildDashboardAnalystBriefing and buildSearchResults ground in real workspace data', () => {
  const mockFinance: PersonalFinanceData = {
    totalExpenses: 40000,
    personalInflation: 7.2,
    nationalAverageInflation: 5.1,
    nationalInflationSource: 'World Bank Open Data',
    cityAverageInflation: 6.5,
    categoryInflation: [
      { category: ExpenseCategory.HOUSING, inflation: 8.5, totalSpend: 25000, source: 'Static Proxy (Unverified)' },
    ],
    totalInvestmentValue: 500000,
    totalInvestmentPurchaseValue: 400000,
    totalInvestmentGain: 100000,
    investmentCAGR: 12.4,
    hasShortHoldingPeriodCAGR: false,
    portfolioAllocation: [{ type: 'Stocks', value: 500000 }],
    income: 100000,
    postTaxIncome: 80000,
    monthlySpendingPercentage: 50,
    netWorth: 500000,
    savingsRate: 50,
    projections: { maintain: 40000, nextMonth: 42880, improve: 47168 },
    emergencyFund: { threeMonthTarget: 120000, sixMonthTarget: 240000 },
  };
  const briefing = buildDashboardAnalystBriefing(
    mockFinance,
    [{ id: '1', name: 'Nifty ETF', type: 'Stocks', symbol: 'NIFTYBEES.BSE', quantity: 100, purchasePrice: 4000, currentPrice: 5000, purchaseDate: '2024-01-01' }],
    [{ id: 'e1', name: 'Rent', category: ExpenseCategory.HOUSING, amount: 25000, date: '2026-12-01' }],
    'INR',
    null
  );
  assert.match(briefing.happened, /12\.40%/);
  assert.match(briefing.matters, /7\.20%/);
  assert.match(briefing.investigateNext, /Housing/);

  const searchHits = buildSearchResults({
    query: 'watchlist',
    investments: [],
    watchlist: [],
    expenses: [],
  });
  assert.ok(searchHits.some((item) => item.page === 'watchlist'));
});

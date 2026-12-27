import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIndexedBenchmarkComparison,
  buildWorkspaceBackupJson,
  calculatePostTaxRealReturn,
  calculateSipGoalPlan,
  classifyAssetClass,
  computeAssetClassAllocation,
  computePortfolioRiskMetrics,
  computeRebalancingPlan,
  parseWorkspaceBackupJson,
} from './portfolioAnalytics.ts';
import type { Investment, User, VerifiedPricePoint } from '../types.ts';

const SAMPLE_INVESTMENTS: Investment[] = [
  {
    id: '1',
    name: 'NIFTY 50 Index ETF',
    type: 'ETFs',
    symbol: 'NIFTYBEES.BSE',
    quantity: 100,
    purchasePrice: 200,
    currentPrice: 250,
    purchaseDate: '2023-01-01',
    priceSource: 'Alpha Vantage',
  },
  {
    id: '2',
    name: 'Reliance Industries',
    type: 'Stocks',
    symbol: 'RELIANCE.BSE',
    quantity: 20,
    purchasePrice: 2000,
    currentPrice: 3000,
    purchaseDate: '2022-06-01',
    priceSource: 'Alpha Vantage',
  },
  {
    id: '3',
    name: 'Sovereign Gold Bond',
    type: 'Gold',
    quantity: 3,
    purchasePrice: 4500,
    currentPrice: 5000,
    purchaseDate: '2021-01-01',
    priceSource: 'Manual Entry',
  },
];

const SAMPLE_USER: User = {
  id: 'u1',
  email: 'analyst@example.com',
  name: 'Analyst',
  subscription: 'premium',
  referralCode: 'REF123',
  referrals: [],
  incomeTaxRate: 30,
  city: 'Mumbai',
};

describe('computePortfolioRiskMetrics', () => {
  it('handles empty portfolio cleanly', () => {
    const res = computePortfolioRiskMetrics([]);
    assert.equal(res.totalValueInr, 0);
    assert.equal(res.hhiScore, 0);
    assert.equal(res.topHoldingName, null);
    assert.deepEqual(res.overweightHoldings, []);
  });

  it('computes HHI = 10000 for a single concentrated holding', () => {
    const single: Investment[] = [SAMPLE_INVESTMENTS[1]];
    const res = computePortfolioRiskMetrics(single);
    assert.equal(res.totalValueInr, 60000);
    assert.equal(res.hhiScore, 10000);
    assert.equal(res.concentrationLabel, 'Concentrated');
    assert.equal(res.topHoldingSharePct, 100);
    assert.equal(res.overweightHoldings.length, 0); // single holding doesn't double-flag multi-holding threshold
  });

  it('flags overweight holdings and counts unquoted assets', () => {
    // Total = 25,000 + 60,000 + 15,000 = 100,000
    const res = computePortfolioRiskMetrics(SAMPLE_INVESTMENTS);
    assert.equal(res.totalValueInr, 100000);
    assert.equal(res.topHoldingName, 'Reliance Industries');
    assert.equal(res.topHoldingSharePct, 60);
    assert.equal(res.hhiScore, Math.round(60 * 60 + 25 * 25 + 15 * 15)); // 4450
    assert.equal(res.concentrationLabel, 'Concentrated');
    assert.equal(res.overweightHoldings.length, 1);
    assert.equal(res.overweightHoldings[0].name, 'Reliance Industries');
    assert.equal(res.unquotedCount, 1);
  });
});

describe('computeRebalancingPlan', () => {
  it('produces zero-sum INR deltas aligned with KYC risk tier', () => {
    const plan = computeRebalancingPlan(SAMPLE_INVESTMENTS, 'Moderate');
    const sumDeltas = plan.actions.reduce((acc, a) => acc + a.deltaInr, 0);
    assert.ok(Math.abs(sumDeltas) < 0.01, `Expected deltas to sum to 0, got ${sumDeltas}`);

    const growth = plan.actions.find((a) => a.key === 'growth')!;
    // Actual 60% vs Moderate target 40% -> Trim 20,000
    assert.equal(growth.actualPct, 60);
    assert.equal(growth.targetPct, 40);
    assert.equal(growth.deltaInr, -20000);
    assert.equal(growth.action, 'Trim');

    const defensive = plan.actions.find((a) => a.key === 'defensive')!;
    // Actual 15% vs Moderate target 30% -> Buy 15,000
    assert.equal(defensive.deltaInr, 15000);
    assert.equal(defensive.action, 'Buy');
  });

  it('marks portfolio balanced when within tolerance band', () => {
    const balanced: Investment[] = [
      { ...SAMPLE_INVESTMENTS[1], quantity: 10, currentPrice: 4000 }, // 40% growth
      { ...SAMPLE_INVESTMENTS[0], quantity: 120, currentPrice: 250 }, // 30% diversified
      { ...SAMPLE_INVESTMENTS[2], quantity: 6, currentPrice: 5000 }, // 30% defensive
    ];
    const plan = computeRebalancingPlan(balanced, 'Moderate');
    assert.equal(plan.isBalanced, true);
    assert.equal(plan.maxAbsDriftPct, 0);
    assert.ok(plan.actions.every((a) => a.action === 'Hold'));
  });
});

describe('calculateSipGoalPlan', () => {
  it('computes inflation-adjusted target and required monthly SIP', () => {
    const res = calculateSipGoalPlan({
      targetCorpusToday: 1_000_000,
      years: 10,
      expectedAnnualReturnPct: 12,
      inflationPct: 6,
      existingSavings: 0,
    });
    const expectedTarget = 1_000_000 * Math.pow(1.06, 10);
    assert.ok(Math.abs(res.inflationAdjustedTarget - expectedTarget) < 1);
    assert.equal(res.alreadyFunded, false);
    assert.ok(res.requiredMonthlySip > 7000 && res.requiredMonthlySip < 8500);
  });

  it('handles 0% expected return safely without division by zero', () => {
    const res = calculateSipGoalPlan({
      targetCorpusToday: 120_000,
      years: 10,
      expectedAnnualReturnPct: 0,
      inflationPct: 0,
      existingSavings: 0,
    });
    assert.equal(res.remainingGap, 120_000);
    assert.equal(res.requiredMonthlySip, 1000);
  });

  it('detects already funded goal when existing savings outgrow target', () => {
    const res = calculateSipGoalPlan({
      targetCorpusToday: 500_000,
      years: 10,
      expectedAnnualReturnPct: 10,
      inflationPct: 5,
      existingSavings: 500_000,
    });
    assert.equal(res.alreadyFunded, true);
    assert.equal(res.requiredMonthlySip, 0);
  });
});

describe('calculatePostTaxRealReturn', () => {
  it('applies tax drag and exact Fisher real return equation', () => {
    const res = calculatePostTaxRealReturn({
      nominalReturnPct: 7.5,
      taxRatePct: 30,
      inflationPct: 6.0,
    });
    // Post-tax nominal = 7.5 * 0.7 = 5.25%
    assert.equal(res.postTaxNominalPct, 5.25);
    assert.equal(res.taxDragPct, 2.25);
    // Real = (1.0525 / 1.06 - 1) * 100 = -0.71%
    assert.ok(Math.abs(res.realReturnPct - -0.71) < 0.02);
  });
});

describe('buildWorkspaceBackupJson', () => {
  it('refuses export while Demo Sandbox is active', () => {
    const res = buildWorkspaceBackupJson({
      user: SAMPLE_USER,
      expenses: [],
      investments: SAMPLE_INVESTMENTS,
      watchlist: [],
      investmentCategories: ['Stocks'],
      budgets: {},
      verifiedPrices: [],
      importedInflation: [],
      isDemoSandbox: true,
    });
    assert.equal(res.ok, false);
    assert.ok(res.error?.includes('Demo Sandbox'));
  });

  it('strips any Demo Sandbox tagged rows from real backups', () => {
    const res = buildWorkspaceBackupJson({
      user: SAMPLE_USER,
      expenses: [],
      investments: [
        ...SAMPLE_INVESTMENTS,
        { ...SAMPLE_INVESTMENTS[0], id: 'demo-1', priceSource: 'Demo Sandbox' },
      ],
      watchlist: [],
      investmentCategories: ['Stocks'],
      budgets: {},
      verifiedPrices: [
        { symbol: 'DEMO', date: '2025-01-01', closePrice: 100, currency: 'INR', source: 'Demo Sandbox', importedAt: '2025-01-01T00:00:00Z' },
      ],
      importedInflation: [],
      isDemoSandbox: false,
    });
    assert.equal(res.ok, true);
    const parsed = JSON.parse(res.json!);
    assert.equal(parsed.investments.length, 3);
    assert.equal(parsed.verifiedPrices.length, 0);
  });
});

describe('parseWorkspaceBackupJson', () => {
  it('round-trips a valid backup and strips Demo Sandbox rows and raw PANs', () => {
    const payload = {
      schemaVersion: '1.0',
      exportedAt: '2026-12-27T00:00:00.000Z',
      application: 'FinSight',
      profile: {
        incomeTaxRate: 30,
        monthlyIncome: 120000,
        city: 'Bangalore',
        kycProfile: { pan: 'ABCDE1234F', panMasked: 'ABCDE1234F' },
      },
      expenses: [
        { id: 'e1', date: '2026-12-01', name: 'Rent', category: 'Housing', amount: 30000 },
      ],
      investments: [
        ...SAMPLE_INVESTMENTS,
        { ...SAMPLE_INVESTMENTS[0], id: 'demo-x', priceSource: 'Demo Sandbox' },
      ],
      watchlist: [],
      investmentCategories: ['Stocks', 'ETFs'],
      budgets: { Housing: 35000, InvalidCat: 999 },
      verifiedPrices: [
        { symbol: 'DEMO', date: '2025-01-01', closePrice: 100, currency: 'INR', source: 'Demo Sandbox', importedAt: '2025-01-01T00:00:00Z' },
      ],
      importedInflation: [],
    };
    const res = parseWorkspaceBackupJson(JSON.stringify(payload));
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.investments.length, 3);
    assert.equal(res.data.verifiedPrices.length, 0);
    assert.equal(res.data.strippedDemoRows, 2);
    assert.equal(res.data.strippedRawPan, true);
    assert.equal(res.data.budgets.Housing, 35000);
    assert.equal((res.data.budgets as Record<string, number>).InvalidCat, undefined);
    assert.equal(res.data.profileOverrides.city, 'Bangalore');
  });

  it('rejects malformed JSON and unsupported schema versions', () => {
    assert.equal(parseWorkspaceBackupJson('{bad json').ok, false);
    assert.equal(
      parseWorkspaceBackupJson(JSON.stringify({ schemaVersion: '2.0', application: 'FinSight', exportedAt: 'x' })).ok,
      false
    );
  });
});

describe('buildIndexedBenchmarkComparison', () => {
  it('indexes overlapping observations to 100 and computes relative alpha accurately', () => {
    const portfolioPoints = [
      { date: new Date('2025-01-01'), nominalValue: 100000 },
      { date: new Date('2025-06-01'), nominalValue: 112000 },
      { date: new Date('2026-01-01'), nominalValue: 120000 },
    ];
    const bench: VerifiedPricePoint[] = [
      { symbol: 'AMFI:120716', date: '2025-01-01', closePrice: 150, currency: 'INR', source: 'AMFI', importedAt: '2026-01-01' },
      { symbol: 'AMFI:120716', date: '2025-05-30', closePrice: 157.5, currency: 'INR', source: 'AMFI', importedAt: '2026-01-01' },
      { symbol: 'AMFI:120716', date: '2026-01-01', closePrice: 165, currency: 'INR', source: 'AMFI', importedAt: '2026-01-01' },
    ];
    const res = buildIndexedBenchmarkComparison(portfolioPoints, bench);
    assert.equal(res.points.length, 3);
    assert.equal(res.points[0].portfolioIndex, 100);
    assert.equal(res.points[0].benchmarkIndex, 100);
    assert.equal(res.portfolioReturnPct, 20);
    assert.equal(res.benchmarkReturnPct, 10);
    assert.equal(res.relativeAlphaPct, 10);
  });

  it('returns empty series when dates do not overlap', () => {
    const res = buildIndexedBenchmarkComparison(
      [
        { date: new Date('2020-01-01'), nominalValue: 100 },
        { date: new Date('2020-06-01'), nominalValue: 110 },
      ],
      [
        { symbol: 'AMFI:120716', date: '2025-01-01', closePrice: 150, currency: 'INR', source: 'AMFI', importedAt: '2026-01-01' },
        { symbol: 'AMFI:120716', date: '2026-01-01', closePrice: 165, currency: 'INR', source: 'AMFI', importedAt: '2026-01-01' },
      ]
    );
    assert.equal(res.points.length, 0);
  });
});

describe('computeAssetClassAllocation', () => {
  it('returns the 4 core classes at 0% with no Other slice when empty', () => {
    const res = computeAssetClassAllocation([]);
    assert.equal(res.totalValueInr, 0);
    assert.equal(res.totalHoldings, 0);
    assert.deepEqual(
      res.slices.map((s) => s.key),
      ['equity', 'mutual_funds', 'debt', 'gold']
    );
    assert.ok(res.slices.every((s) => s.sharePct === 0));
  });

  it('classifies equity, mutual funds, debt, gold and calculates shares summing to 100%', () => {
    assert.equal(classifyAssetClass('Stocks'), 'equity');
    assert.equal(classifyAssetClass('Mutual Funds'), 'mutual_funds');
    assert.equal(classifyAssetClass('ETFs'), 'mutual_funds');
    assert.equal(classifyAssetClass('Bonds'), 'debt');
    assert.equal(classifyAssetClass('Fixed Deposit'), 'debt');
    assert.equal(classifyAssetClass('Gold'), 'gold');
    assert.equal(classifyAssetClass('Sovereign Gold Bond'), 'gold');

    const res = computeAssetClassAllocation([
      { id: '1', name: 'TCS', type: 'Stocks', quantity: 10, purchasePrice: 3000, currentPrice: 4000, purchaseDate: '2025-01-01' },
      { id: '2', name: 'Parag Parikh Flexi Cap', type: 'Mutual Funds', quantity: 100, purchasePrice: 250, currentPrice: 300, purchaseDate: '2025-01-01' },
      { id: '3', name: 'RBI Floating Rate Bond', type: 'Bonds', quantity: 20, purchasePrice: 1000, currentPrice: 1000, purchaseDate: '2025-01-01' },
      { id: '4', name: 'SGB 2026', type: 'Gold', quantity: 2, purchasePrice: 4500, currentPrice: 5000, purchaseDate: '2025-01-01' },
    ]);

    assert.equal(res.totalValueInr, 100000);
    assert.equal(res.totalCostInr, 84000);
    assert.equal(res.totalHoldings, 4);
    assert.equal(res.slices.length, 4);

    const byKey = Object.fromEntries(res.slices.map((s) => [s.key, s]));
    assert.equal(byKey.equity.sharePct, 40);
    assert.equal(byKey.equity.gainInr, 10000);
    assert.equal(byKey.mutual_funds.sharePct, 30);
    assert.equal(byKey.debt.sharePct, 20);
    assert.equal(byKey.gold.sharePct, 10);

    const sumPct = res.slices.reduce((acc, s) => acc + s.sharePct, 0);
    assert.ok(Math.abs(sumPct - 100) < 1e-6);
  });

  it('rolls non-core categories into an Other slice only when value is positive and clamps negative inputs', () => {
    const res = computeAssetClassAllocation([
      { id: '1', name: 'REIT Property', type: 'Real Estate', quantity: 1, purchasePrice: 50000, currentPrice: 60000, purchaseDate: '2025-01-01' },
      { id: '2', name: 'Bad Row', type: 'Stocks', quantity: -5, purchasePrice: 100, currentPrice: 100, purchaseDate: '2025-01-01' },
    ]);
    assert.equal(res.totalValueInr, 60000);
    assert.equal(res.totalHoldings, 1);
    assert.equal(res.slices.length, 5);
    const other = res.slices.find((s) => s.key === 'other');
    assert.ok(other);
    assert.equal(other.sharePct, 100);
  });
});


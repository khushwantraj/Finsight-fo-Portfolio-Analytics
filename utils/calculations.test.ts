import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCAGRWithDiagnostics,
  calculateRealReturnPct,
  calculateEmergencyFundTargets,
  calculateRealityCheckProjection,
  calculateVerifiedPortfolioHistory,
  calculatePersonalFinanceData,
  convertInrToDisplayAmount,
  formatCurrency,
  formatAxisCurrency,
  setCurrency,
  setFxUsdToInr,
  getActiveCurrencySymbol,
} from './calculations';
import { ExpenseCategory, type Expense, type Investment, type VerifiedPricePoint } from '../types';
import { DEMO_SANDBOX_INVESTMENTS, DEMO_SANDBOX_PRICE_HISTORY } from '../data/demoSandbox';

test('calculateCAGRWithDiagnostics computes accurate multi-year CAGR and guards invalid/short inputs', () => {
  const ref = new Date('2026-01-01T00:00:00Z');
  // Exactly 2 years (~730.5 days): 100 -> 144 => ~20% CAGR
  const twoYr = calculateCAGRWithDiagnostics(100, 144, '2024-01-01T00:00:00Z', ref);
  assert.equal(twoYr.isShortPeriod, false);
  assert.ok(Math.abs(twoYr.cagr - 20) < 0.15, `Expected ~20% CAGR, got ${twoYr.cagr}`);

  // Short period (< 1 year) flags isShortPeriod: true
  const sixMo = calculateCAGRWithDiagnostics(100, 110, '2025-07-01T00:00:00Z', ref);
  assert.equal(sixMo.isShortPeriod, true);
  assert.ok(sixMo.cagr > 10);

  // Sub-1-day holding avoids explosive annualization
  const sameDay = calculateCAGRWithDiagnostics(100, 105, '2025-12-31T20:00:00Z', ref);
  assert.equal(sameDay.isShortPeriod, true);
  assert.ok(Math.abs(sameDay.cagr - 5) < 0.01);

  // Invalid / future / negative inputs return 0 cleanly
  assert.deepEqual(calculateCAGRWithDiagnostics(0, 100, '2024-01-01', ref), {
    cagr: 0,
    yearsHeld: 0,
    isShortPeriod: false,
  });
  assert.deepEqual(calculateCAGRWithDiagnostics(100, 120, 'invalid-date', ref), {
    cagr: 0,
    yearsHeld: 0,
    isShortPeriod: false,
  });
  assert.deepEqual(calculateCAGRWithDiagnostics(100, 120, '2027-01-01', ref), {
    cagr: 0,
    yearsHeld: 0,
    isShortPeriod: false,
  });
});

test('calculateRealReturnPct uses exact Fisher equation and handles extreme inputs', () => {
  const real = calculateRealReturnPct(12, 6);
  const expected = ((1.12 / 1.06) - 1) * 100;
  assert.ok(Math.abs(real - expected) < 1e-6);
  assert.equal(calculateRealReturnPct(10, -100), 0);
});

test('calculateEmergencyFundTargets and calculateRealityCheckProjection stay deterministic', () => {
  const targets = calculateEmergencyFundTargets(50000, 6, 8);
  assert.equal(targets.baseTarget, 300000);
  assert.ok(Math.abs(targets.inflationAdjustedTarget - 324000) < 1e-6);

  const zeroTargets = calculateEmergencyFundTargets(-100, 3, 5);
  assert.deepEqual(zeroTargets, { baseTarget: 0, inflationAdjustedTarget: 0 });

  const projection = calculateRealityCheckProjection({
    initialInvestment: 100000,
    monthlyContribution: 10000,
    timeHorizonYears: 5,
    expectedAnnualReturnPct: 12,
    annualInflationPct: 6,
    baseYear: 2026,
  });
  assert.equal(projection.length, 5);
  assert.equal(projection[0].date.getFullYear(), 2027);
  assert.ok(projection[4].nominalValue > projection[4].realValue);
});

test('calculateVerifiedPortfolioHistory refuses linear interpolation when history is absent', () => {
  const holdings: Investment[] = [
    {
      id: 'inv-1',
      name: 'HDFC Bank',
      type: 'Stocks',
      symbol: 'HDFCBANK.BSE',
      quantity: 10,
      purchasePrice: 1500,
      currentPrice: 1750,
      purchaseDate: '2025-01-10',
    },
  ];

  // Zero verified observations -> empty curve + symbol flagged as missing
  const emptyRes = calculateVerifiedPortfolioHistory(holdings, [], 6);
  assert.equal(emptyRes.points.length, 0);
  assert.deepEqual(emptyRes.missingSymbols, ['HDFCBANK.BSE']);

  // Single observation -> still < 2 points -> empty curve (no synthetic interpolation)
  const onePt: VerifiedPricePoint[] = [
    {
      symbol: 'HDFCBANK.BSE',
      date: '2025-06-01',
      closePrice: 1650,
      currency: 'INR',
      source: 'NSE CSV',
      importedAt: '2026-01-01T00:00:00Z',
    },
  ];
  assert.equal(calculateVerifiedPortfolioHistory(holdings, onePt, 6).points.length, 0);

  // Multiple observed rows -> exact observed valuation
  const twoPts: VerifiedPricePoint[] = [
    ...onePt,
    {
      symbol: 'HDFCBANK.BSE',
      date: '2026-06-01',
      closePrice: 1750,
      currency: 'INR',
      source: 'NSE CSV',
      importedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const validRes = calculateVerifiedPortfolioHistory(holdings, twoPts, 6);
  assert.equal(validRes.points.length, 2);
  assert.equal(validRes.points[0].nominalValue, 16500);
  assert.equal(validRes.points[1].nominalValue, 17500);
  assert.ok(validRes.points[1].realValue < validRes.points[1].nominalValue);

  // Demo sandbox verified dataset produces continuous observed valuation
  const demoSeries = calculateVerifiedPortfolioHistory(
    DEMO_SANDBOX_INVESTMENTS,
    DEMO_SANDBOX_PRICE_HISTORY,
    6
  );
  assert.ok(demoSeries.points.length >= 6);
  assert.equal(demoSeries.missingSymbols.length, 0);
});

test('calculatePersonalFinanceData weights CSV inflation overrides and verified national CPI', () => {
  const expenses: Expense[] = [
    { id: 'e1', date: '2026-12-01', name: 'Rent', category: ExpenseCategory.HOUSING, amount: 30000 },
    { id: 'e2', date: '2026-12-01', name: 'Groceries', category: ExpenseCategory.FOOD, amount: 10000 },
  ];

  const data = calculatePersonalFinanceData(expenses, [], 100000, ['Stocks'], 20, 'Bangalore', {
    importedInflationRates: [
      { category: 'Housing', yoyRatePct: 10, source: 'MoSPI CSV', observationDate: '2026-11-30' },
      { category: 'Food', yoyRatePct: 6, source: 'MoSPI CSV', observationDate: '2026-11-30' },
    ],
    verifiedNationalCpi: { rate: 4.95, source: 'World Bank Open Data (Official India CPI) (2024)' },
  });

  // Weighted average: (0.75 * 10) + (0.25 * 6) = 9.0%
  assert.ok(Math.abs(data.personalInflation - 9.0) < 1e-6);
  assert.equal(data.nationalAverageInflation, 4.95);
  assert.equal(data.nationalInflationSource, 'World Bank Open Data (Official India CPI) (2024)');
  assert.equal(data.categoryInflation.find((c) => c.category === ExpenseCategory.HOUSING)?.source, 'User CSV Import');
});

test('Currency conversion refuses silent hardcoded FX (e.g. 83.5) and converts accurately with synced FX', () => {
  setCurrency('USD');
  setFxUsdToInr(null);

  // When FX is missing, conversionMissing is true and effectiveCurrency stays INR
  const missingConv = convertInrToDisplayAmount(85000);
  assert.equal(missingConv.conversionMissing, true);
  assert.equal(missingConv.effectiveCurrency, 'INR');
  assert.equal(missingConv.value, 85000);
  assert.equal(getActiveCurrencySymbol('USD'), '₹');
  assert.match(formatCurrency(85000, 'USD', null), /₹/);

  // With verified ECB FX = 85 INR/USD, ₹85,000 -> $1,000
  setFxUsdToInr(85);
  const validConv = convertInrToDisplayAmount(85000, 'USD', 85);
  assert.equal(validConv.conversionMissing, false);
  assert.equal(validConv.effectiveCurrency, 'USD');
  assert.equal(validConv.value, 1000);
  assert.equal(getActiveCurrencySymbol('USD'), '$');
  assert.equal(formatCurrency(85000, 'USD', 85), '$1,000');
  assert.equal(formatAxisCurrency(85000, 'USD', 85), '$1k');

  // Reset global state cleanly
  setCurrency('INR');
  setFxUsdToInr(null);
});

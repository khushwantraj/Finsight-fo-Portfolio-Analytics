import type {
  Expense,
  Investment,
  PersonalFinanceData,
  CategoryInflation,
  SupportedCurrency,
  VerifiedPricePoint,
  ImportedInflationRate,
} from '../types';
import { ExpenseCategory, TruflationCategory } from '../types';
import {
  getTruflationInflationRates,
  getNationalAverageInflation,
  getCityAverageInflation,
} from '../services/truflationService';
import { EXPENSE_TO_TRUFLATION_MAP } from '../constants';

export interface CagrDiagnostic {
  cagr: number;
  yearsHeld: number;
  isShortPeriod: boolean;
}

export const calculateCAGRWithDiagnostics = (
  purchaseValue: number,
  currentValue: number,
  purchaseDateStr: string,
  referenceDate: Date = new Date()
): CagrDiagnostic => {
  if (!Number.isFinite(purchaseValue) || !Number.isFinite(currentValue) || purchaseValue <= 0 || currentValue < 0) {
    return { cagr: 0, yearsHeld: 0, isShortPeriod: false };
  }

  const purchaseDate = new Date(purchaseDateStr);
  if (Number.isNaN(purchaseDate.getTime()) || purchaseDate >= referenceDate) {
    return { cagr: 0, yearsHeld: 0, isShortPeriod: false };
  }

  const yearsHeld = (referenceDate.getTime() - purchaseDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  if (!Number.isFinite(yearsHeld) || yearsHeld <= 0) {
    return { cagr: 0, yearsHeld: 0, isShortPeriod: false };
  }

  if (yearsHeld <= 0.0027) {
    const simpleReturn = ((currentValue / purchaseValue) - 1) * 100;
    return { cagr: Number.isFinite(simpleReturn) ? simpleReturn : 0, yearsHeld, isShortPeriod: true };
  }

  const cagr = (Math.pow(currentValue / purchaseValue, 1 / yearsHeld) - 1) * 100;
  return {
    cagr: Number.isFinite(cagr) ? cagr : 0,
    yearsHeld,
    isShortPeriod: yearsHeld < 1,
  };
};

export const calculateCAGR = (
  purchaseValue: number,
  currentValue: number,
  purchaseDateStr: string,
  referenceDate: Date = new Date()
): number => {
  return calculateCAGRWithDiagnostics(purchaseValue, currentValue, purchaseDateStr, referenceDate).cagr;
};

export const calculateRealReturnPct = (nominalPct: number, inflationPct: number): number => {
  if (!Number.isFinite(nominalPct) || !Number.isFinite(inflationPct)) return 0;
  if (inflationPct <= -100) return 0;
  const real = (((1 + nominalPct / 100) / (1 + inflationPct / 100)) - 1) * 100;
  return Number.isFinite(real) ? real : 0;
};

export const calculateEmergencyFundTargets = (
  monthlyExpenses: number,
  months: number,
  personalInflationPct: number
): { baseTarget: number; inflationAdjustedTarget: number } => {
  const safeExpenses = Number.isFinite(monthlyExpenses) && monthlyExpenses > 0 ? monthlyExpenses : 0;
  const safeMonths = Number.isFinite(months) && months > 0 ? months : 0;
  const safeInflation = Number.isFinite(personalInflationPct) ? personalInflationPct : 0;
  const baseTarget = safeExpenses * safeMonths;
  const inflationAdjustedTarget = baseTarget * (1 + safeInflation / 100);
  return { baseTarget, inflationAdjustedTarget };
};

export const calculateRealityCheckProjection = (params: {
  initialInvestment: number;
  monthlyContribution: number;
  timeHorizonYears: number;
  expectedAnnualReturnPct: number;
  annualInflationPct: number;
  baseYear?: number;
}): { date: Date; nominalValue: number; realValue: number }[] => {
  const {
    initialInvestment,
    monthlyContribution,
    timeHorizonYears,
    expectedAnnualReturnPct,
    annualInflationPct,
    baseYear = new Date().getFullYear(),
  } = params;

  const data: { date: Date; nominalValue: number; realValue: number }[] = [];
  if (!Number.isFinite(timeHorizonYears) || timeHorizonYears <= 0) return data;

  const annualReturn = expectedAnnualReturnPct / 100;
  const monthlyReturn = annualReturn / 12;
  const inflationRate = annualInflationPct / 100;
  let futureValue = Number.isFinite(initialInvestment) ? initialInvestment : 0;
  const contrib = Number.isFinite(monthlyContribution) ? monthlyContribution : 0;

  for (let year = 1; year <= timeHorizonYears; year++) {
    let yearEndValue = futureValue;
    for (let month = 1; month <= 12; month++) {
      yearEndValue = (yearEndValue + contrib) * (1 + monthlyReturn);
    }
    futureValue = yearEndValue;
    const inflationDivisor = Math.pow(1 + inflationRate, year);
    const realValue = inflationDivisor > 0 ? futureValue / inflationDivisor : futureValue;
    data.push({ date: new Date(baseYear + year, 0, 1), nominalValue: futureValue, realValue });
  }
  return data;
};

/**
 * Builds a verified portfolio valuation time series strictly from observed
 * historical price rows (CSV import or verified market series). Never linearly
 * interpolates missing intermediate prices.
 */
export const calculateVerifiedPortfolioHistory = (
  investments: Investment[],
  verifiedPriceSeries: VerifiedPricePoint[],
  personalInflationPct: number
): {
  points: { date: Date; nominalValue: number; realValue: number; coveredSymbols: number }[];
  missingSymbols: string[];
} => {
  if (investments.length === 0) {
    return { points: [], missingSymbols: [] };
  }

  const seriesBySymbol = new Map<string, VerifiedPricePoint[]>();
  for (const pt of verifiedPriceSeries) {
    const key = pt.symbol.trim().toUpperCase();
    const list = seriesBySymbol.get(key) || [];
    list.push(pt);
    seriesBySymbol.set(key, list);
  }
  for (const list of seriesBySymbol.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const missingSymbols: string[] = [];
  const allDates = new Set<string>();

  for (const inv of investments) {
    const sym = (inv.symbol || '').trim().toUpperCase();
    const pts = sym ? seriesBySymbol.get(sym) : undefined;
    if (!pts || pts.length === 0) {
      missingSymbols.push(inv.symbol || inv.name);
    } else {
      for (const p of pts) {
        if (p.date >= inv.purchaseDate) {
          allDates.add(p.date);
        }
      }
    }
  }

  const sortedDates = Array.from(allDates).sort((a, b) => a.localeCompare(b));
  if (sortedDates.length < 2) {
    return { points: [], missingSymbols };
  }

  const firstDateMs = new Date(sortedDates[0]).getTime();
  const inflationRate = Number.isFinite(personalInflationPct) ? personalInflationPct : 0;

  const points: { date: Date; nominalValue: number; realValue: number; coveredSymbols: number }[] = [];

  for (const dateStr of sortedDates) {
    let nominalValue = 0;
    let coveredSymbols = 0;

    for (const inv of investments) {
      if (inv.purchaseDate > dateStr) continue;
      const sym = (inv.symbol || '').trim().toUpperCase();
      const pts = sym ? seriesBySymbol.get(sym) : undefined;
      if (!pts) continue;

      // Exact date match or most recent prior verified close (carry-forward strictly within observed history)
      let matched: VerifiedPricePoint | null = null;
      for (const p of pts) {
        if (p.date <= dateStr) {
          matched = p;
        } else {
          break;
        }
      }
      if (matched) {
        nominalValue += inv.quantity * matched.closePrice;
        coveredSymbols++;
      }
    }

    if (coveredSymbols > 0) {
      const dateObj = new Date(dateStr);
      const yearsElapsed = Math.max(0, (dateObj.getTime() - firstDateMs) / (1000 * 60 * 60 * 24 * 365.25));
      const inflationDivisor = Math.pow(1 + inflationRate / 100, yearsElapsed);
      const realValue = inflationDivisor > 0 ? nominalValue / inflationDivisor : nominalValue;
      points.push({ date: dateObj, nominalValue, realValue, coveredSymbols });
    }
  }

  return { points, missingSymbols };
};

export interface PersonalFinanceCalculationOptions {
  importedInflationRates?: ImportedInflationRate[];
  verifiedNationalCpi?: { rate: number; source: string } | null;
}

export const calculatePersonalFinanceData = (
  expenses: Expense[],
  investments: Investment[],
  income: number,
  investmentCategories: string[],
  incomeTaxRate: number,
  city?: string,
  options?: PersonalFinanceCalculationOptions
): PersonalFinanceData => {
  // 1. Get inflation rates from user CSV overrides or labeled static proxy fallback
  const truflationRates = getTruflationInflationRates(city);
  const nationalAverageInflation = options?.verifiedNationalCpi?.rate ?? getNationalAverageInflation();
  const nationalInflationSource = options?.verifiedNationalCpi?.source ?? 'Static Reference Proxy (Not Live API)';
  const cityAverageInflation = getCityAverageInflation(city);

  const importedMap = new Map<string, ImportedInflationRate>();
  for (const row of options?.importedInflationRates || []) {
    importedMap.set(row.category.trim().toLowerCase(), row);
  }

  // 2. Expense and Spending Calculations
  const postTaxIncome = Number.isFinite(income) ? income : 0;
  const totalExpenses = expenses.reduce((acc, exp) => acc + (Number.isFinite(exp.amount) ? exp.amount : 0), 0);
  const monthlySpendingPercentage = postTaxIncome > 0 ? (totalExpenses / postTaxIncome) * 100 : 0;
  const savings = postTaxIncome - totalExpenses;
  const savingsRate = postTaxIncome > 0 ? (savings / postTaxIncome) * 100 : 0;

  // 3. Personal Inflation Logic
  const categoryInflation: CategoryInflation[] = Object.values(ExpenseCategory).map((category) => {
    const categoryExpenses = expenses.filter((e) => e.category === category);
    const totalSpend = categoryExpenses.reduce((sum, exp) => sum + (Number.isFinite(exp.amount) ? exp.amount : 0), 0);

    const imported = importedMap.get(category.toLowerCase());
    if (imported) {
      return {
        category,
        inflation: imported.yoyRatePct,
        totalSpend,
        source: 'User CSV Import',
      };
    }

    if (totalSpend === 0) {
      return { category, inflation: 0, totalSpend, source: 'Static Proxy (Unverified)' };
    }

    const truflationMapping = EXPENSE_TO_TRUFLATION_MAP[category];
    let inflationRate: number;

    if (Array.isArray(truflationMapping)) {
      const rates = truflationMapping.map((tc) => truflationRates[tc] || 0).filter((rate) => rate > 0);
      inflationRate =
        rates.length > 0
          ? rates.reduce((a, b) => a + b, 0) / rates.length
          : truflationRates[TruflationCategory.MISCELLANEOUS];
    } else {
      inflationRate = truflationRates[truflationMapping] || truflationRates[TruflationCategory.MISCELLANEOUS];
    }

    return {
      category,
      inflation: inflationRate,
      totalSpend,
      source: 'Static Proxy (Unverified)',
    };
  });

  const weightedInflationSum = categoryInflation.reduce((acc, catInfo) => {
    const weight = totalExpenses > 0 ? catInfo.totalSpend / totalExpenses : 0;
    return acc + weight * catInfo.inflation;
  }, 0);

  const personalInflation = totalExpenses > 0 ? weightedInflationSum : 0;

  // 4. Investment Calculations
  const totalInvestmentValue = investments.reduce(
    (acc, inv) => acc + Math.max(0, inv.quantity) * Math.max(0, inv.currentPrice),
    0
  );
  const totalPurchaseValue = investments.reduce(
    (acc, inv) => acc + Math.max(0, inv.quantity) * Math.max(0, inv.purchasePrice),
    0
  );
  const totalInvestmentGain = totalInvestmentValue - totalPurchaseValue;
  const netWorth = totalInvestmentValue;

  let hasShortHoldingPeriodCAGR = false;
  const investmentCAGR = (() => {
    if (investments.length === 0 || totalPurchaseValue <= 0) return 0;

    let weightedPurchaseDateSum = 0;
    let validPurchaseWeight = 0;

    for (const inv of investments) {
      const purchaseValue = Math.max(0, inv.quantity) * Math.max(0, inv.purchasePrice);
      const ts = new Date(inv.purchaseDate).getTime();
      if (Number.isFinite(ts) && purchaseValue > 0) {
        weightedPurchaseDateSum += ts * purchaseValue;
        validPurchaseWeight += purchaseValue;
      }
    }

    if (validPurchaseWeight <= 0) return 0;

    const averagePurchaseDate = new Date(weightedPurchaseDateSum / validPurchaseWeight);
    if (Number.isNaN(averagePurchaseDate.getTime())) return 0;

    const diag = calculateCAGRWithDiagnostics(
      totalPurchaseValue,
      totalInvestmentValue,
      averagePurchaseDate.toISOString()
    );
    hasShortHoldingPeriodCAGR = diag.isShortPeriod;
    return diag.cagr;
  })();

  const portfolioAllocation = investmentCategories
    .map((type) => {
      const value = investments
        .filter((inv) => inv.type === type)
        .reduce((acc, inv) => acc + inv.quantity * inv.currentPrice, 0);
      return { type, value };
    })
    .filter((alloc) => alloc.value > 0);

  // 5. Projections & Emergency Fund
  const inflationMultiplier = 1 + personalInflation / 100;
  const projections = {
    maintain: totalExpenses,
    nextMonth: totalExpenses * inflationMultiplier,
    improve: totalExpenses * inflationMultiplier * 1.1,
  };

  const emergencyFund = {
    threeMonthTarget: totalExpenses * 3,
    sixMonthTarget: totalExpenses * 6,
  };

  return {
    totalExpenses,
    personalInflation,
    nationalAverageInflation,
    nationalInflationSource,
    cityAverageInflation,
    categoryInflation,
    totalInvestmentValue,
    totalInvestmentPurchaseValue: totalPurchaseValue,
    totalInvestmentGain,
    investmentCAGR,
    hasShortHoldingPeriodCAGR,
    portfolioAllocation,
    income,
    postTaxIncome,
    monthlySpendingPercentage,
    netWorth,
    savingsRate,
    projections,
    emergencyFund,
  };
};

export let currentCurrency: SupportedCurrency = 'INR';
export let currentFxUsdToInr: number | null = null;

export const setCurrency = (currency: SupportedCurrency) => {
  currentCurrency = currency;
};

export const setFxUsdToInr = (rate: number | null) => {
  currentFxUsdToInr = rate !== null && Number.isFinite(rate) && rate > 0 ? rate : null;
};

export const getActiveCurrencySymbol = (currency: SupportedCurrency = currentCurrency): string => {
  if (currency === 'USD' && currentFxUsdToInr && currentFxUsdToInr > 0) {
    return '$';
  }
  return '₹';
};

export const convertInrToDisplayAmount = (
  amountInInr: number,
  currency: SupportedCurrency = currentCurrency,
  fxUsdToInr: number | null = currentFxUsdToInr
): { value: number; effectiveCurrency: SupportedCurrency; conversionMissing: boolean } => {
  if (currency === 'USD') {
    if (fxUsdToInr && Number.isFinite(fxUsdToInr) && fxUsdToInr > 0) {
      return { value: amountInInr / fxUsdToInr, effectiveCurrency: 'USD', conversionMissing: false };
    }
    return { value: amountInInr, effectiveCurrency: 'INR', conversionMissing: true };
  }
  return { value: amountInInr, effectiveCurrency: 'INR', conversionMissing: false };
};

export const formatCurrency = (
  amountInInr: number,
  currencyOverride?: SupportedCurrency,
  fxOverride?: number | null
): string => {
  const safeAmount = Number.isFinite(amountInInr) ? amountInInr : 0;
  const targetCurrency = currencyOverride ?? currentCurrency;
  const fx = fxOverride !== undefined ? fxOverride : currentFxUsdToInr;
  const { value, effectiveCurrency } = convertInrToDisplayAmount(safeAmount, targetCurrency, fx);

  return new Intl.NumberFormat(effectiveCurrency === 'USD' ? 'en-US' : 'en-IN', {
    style: 'currency',
    currency: effectiveCurrency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

export const formatAxisCurrency = (
  amountInInr: number,
  currencyOverride?: SupportedCurrency,
  fxOverride?: number | null
): string => {
  const safeAmount = Number.isFinite(amountInInr) ? amountInInr : 0;
  const targetCurrency = currencyOverride ?? currentCurrency;
  const fx = fxOverride !== undefined ? fxOverride : currentFxUsdToInr;
  const { value, effectiveCurrency } = convertInrToDisplayAmount(safeAmount, targetCurrency, fx);

  if (effectiveCurrency === 'USD') {
    if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(0)}k`;
    return `$${value.toFixed(0)}`;
  }

  if (Math.abs(value) >= 10_000_000) return `₹${(value / 10_000_000).toFixed(1)}Cr`;
  if (Math.abs(value) >= 100_000) return `₹${(value / 100_000).toFixed(1)}L`;
  if (Math.abs(value) >= 1_000) return `₹${(value / 1_000).toFixed(0)}k`;
  return `₹${value.toFixed(0)}`;
};

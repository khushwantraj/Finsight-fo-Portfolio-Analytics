import React, { useState, useMemo, useEffect } from 'react';
import type { PersonalFinanceData, SupportedCurrency } from '../types';
import Card from './Card';
import MethodologyTooltip from './MethodologyTooltip';
import { calculateEmergencyFundTargets, formatCurrency, getActiveCurrencySymbol } from '../utils/calculations';
import { calculatePostTaxRealReturn, calculateSipGoalPlan } from '../utils/portfolioAnalytics';
import { CalculatorIcon } from './Icons';

interface EmergencyFundToolProps {
  data: PersonalFinanceData;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
  incomeTaxRate?: number;
}

const EmergencyFundTool: React.FC<EmergencyFundToolProps> = ({
  data,
  currency = 'INR',
  fxUsdToInr = null,
  incomeTaxRate = 20,
}) => {
  const [emergencyMonths, setEmergencyMonths] = useState(6);
  const [futureAmount, setFutureAmount] = useState('');
  const [futureYears, setFutureYears] = useState('');
  const [calculatedFutureValue, setCalculatedFutureValue] = useState<number | null>(null);

  // SIP Goal Planner state
  const [sipTargetToday, setSipTargetToday] = useState('5000000');
  const [sipYears, setSipYears] = useState('15');
  const [sipExpectedReturn, setSipExpectedReturn] = useState('11');
  const [sipInflation, setSipInflation] = useState(() =>
    data.personalInflation > 0 ? data.personalInflation.toFixed(1) : '6.0'
  );
  const [sipExistingSavings, setSipExistingSavings] = useState('0');

  // Post-Tax Real Return state
  const [ptNominalReturn, setPtNominalReturn] = useState('7.5');
  const [ptTaxRate, setPtTaxRate] = useState(String(incomeTaxRate));
  const [ptInflation, setPtInflation] = useState(() =>
    data.personalInflation > 0 ? data.personalInflation.toFixed(1) : '6.0'
  );

  useEffect(() => {
    setPtTaxRate(String(incomeTaxRate));
  }, [incomeTaxRate]);

  useEffect(() => {
    if (data.personalInflation > 0) {
      setSipInflation(data.personalInflation.toFixed(1));
      setPtInflation(data.personalInflation.toFixed(1));
    }
  }, [data.personalInflation]);

  const activeSymbol = getActiveCurrencySymbol(currency);

  const { baseTarget, inflationAdjustedTarget } = useMemo(
    () => calculateEmergencyFundTargets(data.totalExpenses, emergencyMonths, data.personalInflation),
    [data.totalExpenses, emergencyMonths, data.personalInflation]
  );

  const sipResult = useMemo(
    () =>
      calculateSipGoalPlan({
        targetCorpusToday: parseFloat(sipTargetToday) || 0,
        years: parseFloat(sipYears) || 0,
        expectedAnnualReturnPct: parseFloat(sipExpectedReturn) || 0,
        inflationPct: parseFloat(sipInflation) || 0,
        existingSavings: parseFloat(sipExistingSavings) || 0,
      }),
    [sipTargetToday, sipYears, sipExpectedReturn, sipInflation, sipExistingSavings]
  );

  const postTaxResult = useMemo(
    () =>
      calculatePostTaxRealReturn({
        nominalReturnPct: parseFloat(ptNominalReturn) || 0,
        taxRatePct: parseFloat(ptTaxRate) || 0,
        inflationPct: parseFloat(ptInflation) || 0,
      }),
    [ptNominalReturn, ptTaxRate, ptInflation]
  );

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFutureAmount(e.target.value);
    setCalculatedFutureValue(null);
  };

  const handleYearsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFutureYears(e.target.value);
    setCalculatedFutureValue(null);
  };

  const handleCalculateFutureValue = () => {
    const amount = parseFloat(futureAmount);
    const years = parseInt(futureYears, 10);
    if (isNaN(amount) || isNaN(years) || amount <= 0 || years <= 0) {
      setCalculatedFutureValue(null);
      return;
    }
    const result = amount * Math.pow(1 + data.personalInflation / 100, years);
    setCalculatedFutureValue(result);
  };

  const isCalculationDisabled =
    !futureAmount || !futureYears || parseFloat(futureAmount) <= 0 || parseInt(futureYears, 10) <= 0;

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Financial Tools</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Deterministic calculators for emergency reserves, inflation-adjusted SIP goal planning, and post-tax real returns.
        </p>
      </div>

      <Card>
        <h3 className="text-lg font-bold mb-1 text-slate-900 dark:text-white">Emergency Fund Calculator</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          Determine your financial safety net. A 3–6 month fund is typically recommended.
        </p>

        <div className="space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Based on your Current Monthly Expenses of:
            </p>
            <p className="text-3xl font-bold font-mono tabular-nums text-[#2563EB] dark:text-[#3B82F6] mt-1">
              {formatCurrency(data.totalExpenses, currency, fxUsdToInr)}
            </p>
          </div>

          <div>
            <label htmlFor="months-slider" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Fund Duration:{' '}
              <span className="font-bold text-slate-900 dark:text-white text-sm tabular-nums">
                {emergencyMonths} months
              </span>
            </label>
            <input
              type="range"
              id="months-slider"
              min="1"
              max="24"
              step="1"
              value={emergencyMonths}
              onChange={(e) => setEmergencyMonths(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#2563EB]"
            />
          </div>

          <div className="bg-slate-50 dark:bg-[#0B1426] p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Your {emergencyMonths}-Month Target Fund
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Includes adjustment for your {data.personalInflation.toFixed(1)}% personal inflation.
                </p>
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#059669] dark:text-emerald-400 mt-2 sm:mt-0">
                {formatCurrency(inflationAdjustedTarget, currency, fxUsdToInr)}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 opacity-85">
              <div>
                <p className="font-medium text-slate-500 dark:text-slate-400 text-xs">
                  Base Target (Current Costs)
                </p>
              </div>
              <p className="text-base font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-1 sm:mt-0">
                {formatCurrency(baseTarget, currency, fxUsdToInr)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Inflation-Adjusted SIP Goal Planner */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Inflation-Adjusted SIP Goal Planner
              </h3>
              <MethodologyTooltip
                title="SIP Annuity Formula"
                formula="PMT = Gap / (((1 + r/12)^n - 1) / (r/12)), where Target_FV = Target_Today × (1 + inf)^years"
                source="Deterministic Financial Engine (utils/portfolioAnalytics.ts)"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Calculates the required monthly SIP to fund a future goal in today&apos;s purchasing power.
            </p>
          </div>
          {data.totalInvestmentValue > 0 && (
            <button
              type="button"
              onClick={() => setSipExistingSavings(String(Math.round(data.totalInvestmentValue)))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Use Current Portfolio
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Goal (Today&apos;s {activeSymbol})
            </span>
            <input
              type="number"
              min="0"
              value={sipTargetToday}
              onChange={(e) => setSipTargetToday(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Time Horizon (Years)
            </span>
            <input
              type="number"
              min="1"
              max="50"
              value={sipYears}
              onChange={(e) => setSipYears(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Assumed Return (%/yr)
            </span>
            <input
              type="number"
              step="0.1"
              value={sipExpectedReturn}
              onChange={(e) => setSipExpectedReturn(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Inflation Rate (%/yr)
            </span>
            <input
              type="number"
              step="0.1"
              value={sipInflation}
              onChange={(e) => setSipInflation(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Existing Corpus ({activeSymbol})
            </span>
            <input
              type="number"
              min="0"
              value={sipExistingSavings}
              onChange={(e) => setSipExistingSavings(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Inflation-Adjusted Target</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {formatCurrency(sipResult.inflationAdjustedTarget, currency, fxUsdToInr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Existing Corpus Future Value</p>
            <p className="text-xl font-bold text-[#2563EB] dark:text-sky-400 mt-1">
              {formatCurrency(sipResult.futureValueOfExisting, currency, fxUsdToInr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Funding Gap</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {formatCurrency(sipResult.remainingGap, currency, fxUsdToInr)}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4">
            <p className="font-sans text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {sipResult.alreadyFunded ? 'Goal Status' : 'Required Monthly SIP'}
            </p>
            <p className="text-xl font-bold text-[#059669] dark:text-emerald-400 mt-1">
              {sipResult.alreadyFunded
                ? 'Fully Funded'
                : formatCurrency(sipResult.requiredMonthlySip, currency, fxUsdToInr)}
            </p>
          </div>
        </div>
      </Card>

      {/* Post-Tax Real Return Calculator */}
      <Card>
        <div className="flex items-center gap-2 mb-1">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Post-Tax Real Return Calculator
          </h3>
          <MethodologyTooltip
            title="Post-Tax Fisher Real Return"
            formula="((1 + Nominal × (1 - Tax%)) / (1 + Inflation%)) - 1"
            source="Deterministic Calculation Engine"
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Measure true purchasing power growth of fixed deposits, debt funds, or taxable investments after income tax and inflation.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nominal Annual Return (%)
            </span>
            <input
              type="number"
              step="0.1"
              value={ptNominalReturn}
              onChange={(e) => setPtNominalReturn(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Effective Tax Rate (%)
            </span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={ptTaxRate}
              onChange={(e) => setPtTaxRate(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
          <label className="flex flex-col text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 mb-1">
              Annual Inflation Rate (%)
            </span>
            <input
              type="number"
              step="0.1"
              value={ptInflation}
              onChange={(e) => setPtInflation(e.target.value)}
              className="form-input tabular-nums"
            />
          </label>
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Tax Drag</p>
            <p className="text-xl font-bold text-[#D97706] dark:text-amber-400 mt-1">
              -{postTaxResult.taxDragPct.toFixed(2)}%
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Post-Tax Nominal</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {postTaxResult.postTaxNominalPct.toFixed(2)}%
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">Pre-Tax Real Return</p>
            <p
              className={`text-xl font-bold mt-1 ${
                postTaxResult.preTaxRealReturnPct >= 0
                  ? 'text-[#059669] dark:text-emerald-400'
                  : 'text-[#DC2626] dark:text-red-400'
              }`}
            >
              {postTaxResult.preTaxRealReturnPct >= 0 ? '+' : ''}
              {postTaxResult.preTaxRealReturnPct.toFixed(2)}%
            </p>
          </div>
          <div
            className={`rounded-lg border p-4 ${
              postTaxResult.realReturnPct >= 0
                ? 'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30'
                : 'border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30'
            }`}
          >
            <p
              className={`font-sans text-xs font-semibold ${
                postTaxResult.realReturnPct >= 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-red-700 dark:text-red-300'
              }`}
            >
              Post-Tax Real Return
            </p>
            <p
              className={`text-xl font-bold mt-1 ${
                postTaxResult.realReturnPct >= 0
                  ? 'text-[#059669] dark:text-emerald-400'
                  : 'text-[#DC2626] dark:text-red-400'
              }`}
            >
              {postTaxResult.realReturnPct >= 0 ? '+' : ''}
              {postTaxResult.realReturnPct.toFixed(2)}%
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <h3 className="text-lg font-bold mb-1 text-slate-900 dark:text-white">Future Value Analysis</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          See how personal inflation impacts the future rupee equivalent needed.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label htmlFor="amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Current Amount ({activeSymbol})
            </label>
            <input
              type="number"
              id="amount"
              value={futureAmount}
              onChange={handleAmountChange}
              className="form-input w-full tabular-nums"
              placeholder="e.g., 100000"
            />
          </div>
          <div>
            <label htmlFor="years" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Time Period (Years)
            </label>
            <input
              type="number"
              id="years"
              value={futureYears}
              onChange={handleYearsChange}
              className="form-input w-full tabular-nums"
              placeholder="e.g., 5"
            />
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={handleCalculateFutureValue}
            disabled={isCalculationDisabled}
            className="w-full md:w-auto bg-[#059669] text-white font-semibold py-2 px-5 rounded-lg flex items-center justify-center disabled:opacity-50 hover:bg-emerald-700 transition-colors text-xs"
          >
            <CalculatorIcon className="h-4 w-4 mr-2" />
            <span>Calculate Future Value</span>
          </button>
        </div>

        {calculatedFutureValue !== null && (
          <div className="mt-5 bg-blue-50 dark:bg-blue-950/30 p-4 rounded-lg border border-blue-200 dark:border-blue-500/40">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">Future Cost Equivalent</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
              {formatCurrency(calculatedFutureValue, currency, fxUsdToInr)}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
              This is the amount needed in {futureYears} years to preserve the buying power of{' '}
              {formatCurrency(parseFloat(futureAmount), currency, fxUsdToInr)} today at{' '}
              {data.personalInflation.toFixed(2)}% annual inflation.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
};

export default EmergencyFundTool;

import React, { useState, useMemo, useEffect } from 'react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import Card from './Card';
import MethodologyTooltip from './MethodologyTooltip';
import PortfolioGrowthChart from './PortfolioGrowthChart';
import WealthTrajectory3D from './WealthTrajectory3D';
import { calculateRealityCheckProjection, formatCurrency, getActiveCurrencySymbol } from '../utils/calculations';
import { fetchFxHistory, type FxHistoryResult } from '../services/marketDataService';
import type { FxHistoryRange, PersonalFinanceData, Page, SupportedCurrency } from '../types';

interface InvestmentRealityCheckProps {
  personalInflation: number;
  data?: PersonalFinanceData;
  setActivePage?: (page: Page) => void;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
}

const InvestmentRealityCheck: React.FC<InvestmentRealityCheckProps> = ({
    personalInflation: initialPersonalInflation,
    data,
    setActivePage,
    currency = 'INR',
    fxUsdToInr = null,
}) => {
    const [initialInvestment, setInitialInvestment] = useState(2500000);
    const [monthlyContribution, setMonthlyContribution] = useState(50000);
    const [timeHorizon, setTimeHorizon] = useState(35);
    const [expectedReturn, setExpectedReturn] = useState(7.0);
    const [personalInflation, setPersonalInflation] = useState(initialPersonalInflation);
    const activeSymbol = getActiveCurrencySymbol(currency);

    const [fxRange, setFxRange] = useState<FxHistoryRange>('3Y');
    const [fxHistory, setFxHistory] = useState<FxHistoryResult | null>(null);
    const [fxLoading, setFxLoading] = useState(true);

    useEffect(() => {
        let active = true;
        setFxLoading(true);
        void fetchFxHistory(fxRange).then((res) => {
            if (!active) return;
            setFxHistory(res);
            setFxLoading(false);
        });
        return () => {
            active = false;
        };
    }, [fxRange]);

    // Automatically update local state when the calculated personal inflation changes
    useEffect(() => {
        setPersonalInflation(initialPersonalInflation);
    }, [initialPersonalInflation]);

    const projectionData = useMemo(
        () =>
            calculateRealityCheckProjection({
                initialInvestment,
                monthlyContribution,
                timeHorizonYears: timeHorizon,
                expectedAnnualReturnPct: expectedReturn,
                annualInflationPct: personalInflation,
            }),
        [initialInvestment, monthlyContribution, timeHorizon, expectedReturn, personalInflation]
    );

    const finalNominalValue = projectionData.length > 0 ? projectionData[projectionData.length - 1].nominalValue : initialInvestment;
    const finalRealValue = projectionData.length > 0 ? projectionData[projectionData.length - 1].realValue : initialInvestment;
    const totalContributions = initialInvestment + (monthlyContribution * 12 * timeHorizon);

    return (
        <div className="flex flex-col w-full max-w-7xl mx-auto gap-6 pb-12">
            <div className="flex flex-wrap justify-between gap-4">
                <div className="flex min-w-72 flex-col gap-1">
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Investment Reality Check</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Model your investment strategy against your personal inflation rate to see real purchasing power.</p>
                </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <Card className="lg:col-span-1 flex flex-col gap-5">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Simulation Parameters</h3>
                    <div className="flex flex-col gap-5">
                        <label className="flex flex-col">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 pb-1.5">Initial Investment</span>
                            <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">{activeSymbol}</span>
                                <input 
                                    type="number"
                                    value={initialInvestment}
                                    onChange={(e) => setInitialInvestment(Number(e.target.value))}
                                    className="form-input w-full pl-7 tabular-nums" 
                                />
                            </div>
                        </label>
                        <div className="w-full">
                            <div className="flex items-center justify-between text-xs mb-2">
                                <span className="font-medium text-slate-700 dark:text-slate-300">Monthly Contribution</span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{formatCurrency(monthlyContribution, currency, fxUsdToInr)}</span>
                            </div>
                            <input 
                                type="range" 
                                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#2563EB]" 
                                min="0" max="200000" step="1000"
                                value={monthlyContribution}
                                onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                            />
                        </div>
                        <div className="w-full">
                            <div className="flex items-center justify-between text-xs mb-2">
                                <span className="font-medium text-slate-700 dark:text-slate-300">Time Horizon</span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{timeHorizon} Years</span>
                            </div>
                            <input 
                                type="range" 
                                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#2563EB]" 
                                min="1" max="50"
                                value={timeHorizon}
                                onChange={(e) => setTimeHorizon(Number(e.target.value))}
                            />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                            <label className="flex flex-col">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 pb-1.5">Expected Return (%)</span>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={expectedReturn}
                                    onChange={(e) => setExpectedReturn(Number(e.target.value))}
                                    className="form-input text-right tabular-nums" 
                                />
                            </label>
                            <label className="flex flex-col">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 pb-1.5">Personal Inflation (%)</span>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={personalInflation}
                                    onChange={(e) => setPersonalInflation(Number(e.target.value))}
                                    className="form-input text-right tabular-nums"
                                />
                            </label>
                        </div>
                    </div>
                </Card>

                <div className="lg:col-span-2 flex flex-col gap-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Card className="p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Final Nominal Value</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">{formatCurrency(finalNominalValue, currency, fxUsdToInr)}</p>
                        </Card>
                        <Card className="p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Final Real Value</p>
                            <p className="text-2xl font-bold text-[#059669] dark:text-emerald-400 font-mono tabular-nums">{formatCurrency(finalRealValue, currency, fxUsdToInr)}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">(today&apos;s purchasing power)</p>
                        </Card>
                        <Card className="p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Total Contributions</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">{formatCurrency(totalContributions, currency, fxUsdToInr)}</p>
                        </Card>
                    </div>
                    <Card className="p-5">
                        <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">Investment Growth Projection</h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Over {timeHorizon} years</p>
                            </div>
                        </div>
                        <PortfolioGrowthChart data={projectionData} currency={currency} fxUsdToInr={fxUsdToInr} />
                    </Card>
                    <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-500/40 dark:text-slate-200 text-xs leading-relaxed">
                        <span className="font-bold">Summary:</span> Your projected <span className="font-semibold tabular-nums">{formatCurrency(finalNominalValue, currency, fxUsdToInr)}</span> portfolio carries the purchasing power of approximately <span className="font-semibold text-[#059669] dark:text-emerald-400 tabular-nums">{formatCurrency(finalRealValue, currency, fxUsdToInr)}</span> in today&apos;s money at {personalInflation.toFixed(1)}% annual inflation.
                    </div>
                </div>
            </div>

            <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <div>
                        <div className="flex items-center gap-1.5">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                Verified USD / INR Trend (ECB Reference Rate)
                            </h3>
                            <MethodologyTooltip
                                title="Annualized INR Depreciation"
                                formula="(End USD/INR ÷ Start USD/INR)^(1 / Years) - 1"
                                source="European Central Bank via Frankfurter API"
                            />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Historical currency drift frames global purchasing power &amp; USD-denominated investment hurdles.
                        </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] p-1">
                        {(['1Y', '3Y', '5Y'] as FxHistoryRange[]).map((range) => (
                            <button
                                key={range}
                                type="button"
                                onClick={() => setFxRange(range)}
                                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                                    fxRange === range
                                        ? 'bg-[#2563EB] text-white'
                                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                                }`}
                            >
                                {range}
                            </button>
                        ))}
                    </div>
                </div>

                {fxLoading ? (
                    <div className="h-52 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                        Loading verified ECB USD/INR history...
                    </div>
                ) : !fxHistory || !fxHistory.ok ? (
                    <div className="h-36 flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 px-4 text-xs text-amber-800 dark:text-amber-200 text-center">
                        {fxHistory?.error || 'Unable to load ECB USD/INR historical series right now.'}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3">
                                <p className="font-sans text-slate-500 dark:text-slate-400">Start ({fxHistory.startDate})</p>
                                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                                    ₹{fxHistory.startRate?.toFixed(2)}
                                </p>
                            </div>
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3">
                                <p className="font-sans text-slate-500 dark:text-slate-400">Latest ({fxHistory.endDate})</p>
                                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                                    ₹{fxHistory.endRate?.toFixed(2)}
                                </p>
                            </div>
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3">
                                <p className="font-sans text-slate-500 dark:text-slate-400">{fxRange} USD/INR Move</p>
                                <p className={`text-base font-bold mt-0.5 ${(fxHistory.totalChangePct ?? 0) >= 0 ? 'text-[#D97706] dark:text-amber-400' : 'text-[#059669] dark:text-emerald-400'}`}>
                                    {(fxHistory.totalChangePct ?? 0) >= 0 ? '+' : ''}
                                    {fxHistory.totalChangePct?.toFixed(2)}%
                                </p>
                            </div>
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3">
                                <p className="font-sans text-slate-500 dark:text-slate-400">Annualized INR Drift</p>
                                <p className="text-base font-bold text-[#DC2626] dark:text-red-400 mt-0.5">
                                    {(fxHistory.annualizedInrDepreciationPct ?? 0) >= 0 ? '+' : ''}
                                    {fxHistory.annualizedInrDepreciationPct?.toFixed(2)}%/yr
                                </p>
                            </div>
                        </div>

                        <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={fxHistory.points} margin={{ top: 8, right: 16, left: -6, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="fxInrGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                                            <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.2} />
                                    <XAxis
                                        dataKey="date"
                                        tick={{ fontSize: 10, fill: '#64748B' }}
                                        tickFormatter={(d: string) => d.slice(0, 7)}
                                        minTickGap={28}
                                    />
                                    <YAxis
                                        domain={['auto', 'auto']}
                                        tick={{ fontSize: 11, fill: '#64748B' }}
                                        tickFormatter={(v: number) => `₹${v.toFixed(0)}`}
                                    />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#0B1426',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            fontSize: '12px',
                                            color: '#F8FAFC',
                                        }}
                                        formatter={(val) => [`₹${Number(val).toFixed(4)} / $1`, 'USD/INR']}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="rate"
                                        stroke="#2563EB"
                                        strokeWidth={2}
                                        fill="url(#fxInrGrad)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}
            </Card>

            {data && (
                <div className="mt-2">
                    <WealthTrajectory3D data={data} setActivePage={setActivePage} compact={true} currency={currency} fxUsdToInr={fxUsdToInr} />
                </div>
            )}
        </div>
    );
};

export default InvestmentRealityCheck;

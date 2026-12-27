
import React, { useState, useMemo, useEffect } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CpiHistoryPoint,
  Expense,
  PersonalFinanceData,
  Page,
  User,
  SupportedCurrency,
} from '../types';
import { ExpenseCategory } from '../types';
import Card from './Card';
import ChartModal from './ChartModal';
import ExpenseChart from './ExpenseChart';
import MethodologyTooltip from './MethodologyTooltip';
import { formatCurrency, getActiveCurrencySymbol } from '../utils/calculations';
import { fetchIndiaCpiHistory } from '../services/marketDataService';
import { ArrowUpIcon, ArrowDownIcon } from './Icons';

interface PersonalInflationCalculatorProps {
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;
  data: PersonalFinanceData;
  setActivePage: (page: Page) => void;
  user: User;
  updateUser: (updatedFields: Partial<User>) => void;
  budgets: Partial<Record<ExpenseCategory, number>>;
  updateBudget: (category: ExpenseCategory, amount: number) => void;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
}


const BudgetProgressBar: React.FC<{ spent: number; budget: number }> = ({ spent, budget }) => {
  if (budget <= 0) return null;
  const percentage = Math.min((spent / budget) * 100, 100);
  const isOverBudget = spent > budget;

  let barColorClass = 'bg-positive';
  if (isOverBudget) {
    barColorClass = 'bg-negative';
  } else if (percentage > 80) {
    barColorClass = 'bg-neutral';
  }

  return (
    <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 mt-2 overflow-hidden">
      <div
        className={`${barColorClass} h-2 rounded-full transition-all duration-500 ${isOverBudget ? 'animate-pulse' : ''}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
};


const CategoryBudgetCard: React.FC<{
  category: ExpenseCategory;
  expenses: Expense[];
  budget: number;
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;
  updateBudget: (category: ExpenseCategory, amount: number) => void;
}> = ({ category, expenses, budget, addExpense, updateExpense, deleteExpense, updateBudget }) => {
  
  const consolidatedExpense = useMemo(() => 
    expenses.find(e => e.category === category),
    [expenses, category]
  );

  const [spentAmount, setSpentAmount] = useState(consolidatedExpense?.amount.toString() || '');
  const [budgetAmount, setBudgetAmount] = useState(budget > 0 ? budget.toString() : '');

  useEffect(() => {
    setSpentAmount(consolidatedExpense?.amount.toString() || '');
  }, [consolidatedExpense]);

  useEffect(() => {
    setBudgetAmount(budget > 0 ? budget.toString() : '');
  }, [budget]);

  const handleSpentBlur = () => {
    const value = parseFloat(spentAmount);
    if (!isNaN(value) && value >= 0) {
      if (consolidatedExpense) {
        if (value > 0) {
           if (consolidatedExpense.amount !== value) {
                updateExpense({ ...consolidatedExpense, amount: value });
            }
        } else {
            deleteExpense(consolidatedExpense.id);
        }
      } else if (value > 0) {
        addExpense({ name: category, amount: value, category });
      }
    } else {
        if (consolidatedExpense) {
            deleteExpense(consolidatedExpense.id);
        }
        setSpentAmount('');
    }
  };
  
  const handleBudgetBlur = () => {
    const value = parseFloat(budgetAmount);
     if (!isNaN(value) && value >= 0) {
        if (budget !== value) {
            updateBudget(category, value);
        }
    } else {
        if (budget > 0) {
            updateBudget(category, 0);
        }
        setBudgetAmount('');
    }
  };

  const spentValue = consolidatedExpense?.amount || 0;
  const budgetValue = budget || 0;
  const remaining = budgetValue - spentValue;
  const isOverBudget = remaining < 0;

  let remainingColorClass = 'text-gray-400';
  if (budgetValue > 0) {
    remainingColorClass = isOverBudget ? 'text-negative' : 'text-positive';
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h4 className="font-bold text-slate-900 dark:text-white text-sm">{category}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={`spent-${category}`} className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Amount Spent
          </label>
          <input
            type="number"
            id={`spent-${category}`}
            value={spentAmount}
            onChange={(e) => setSpentAmount(e.target.value)}
            onBlur={handleSpentBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder="0 (Base INR)"
            className="form-input w-full tabular-nums"
          />
        </div>
        <div>
          <label htmlFor={`budget-${category}`} className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Budget Limit
          </label>
          <input
            type="number"
            id={`budget-${category}`}
            value={budgetAmount}
            onChange={(e) => setBudgetAmount(e.target.value)}
            onBlur={handleBudgetBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder="Set a limit"
            className="form-input w-full tabular-nums"
          />
        </div>
      </div>
      {budgetValue > 0 && (
        <div>
          <div className="flex justify-between items-baseline text-xs">
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">
              {formatCurrency(spentValue)} of {formatCurrency(budgetValue)}
            </span>
            <span className={`font-semibold tabular-nums ${remainingColorClass}`}>
              {isOverBudget ? `${formatCurrency(Math.abs(remaining))} Over` : `${formatCurrency(remaining)} Left`}
            </span>
          </div>
          <BudgetProgressBar spent={spentValue} budget={budgetValue} />
        </div>
      )}
    </Card>
  );
};


const PersonalInflationCalculator: React.FC<PersonalInflationCalculatorProps> = (props) => {
    const { data, user, updateUser, budgets, setActivePage, currency = 'INR', fxUsdToInr = null } = props;
    const [localIncome, setLocalIncome] = useState((user.monthlyIncome || 0) > 0 ? (user.monthlyIncome || 0).toString() : '');
    const activeSymbol = getActiveCurrencySymbol(currency);

    const [cpiHistory, setCpiHistory] = useState<CpiHistoryPoint[]>([]);
    const [cpiHistoryError, setCpiHistoryError] = useState<string | null>(null);
    const [cpiHistoryLoading, setCpiHistoryLoading] = useState(true);
    const [isCpiModalOpen, setIsCpiModalOpen] = useState(false);

    useEffect(() => {
        let active = true;
        setCpiHistoryLoading(true);
        void fetchIndiaCpiHistory().then((res) => {
            if (!active) return;
            setCpiHistoryLoading(false);
            if (res.ok) {
                setCpiHistory(res.points);
                setCpiHistoryError(null);
            } else {
                setCpiHistoryError(res.error || 'Unable to load World Bank India CPI history.');
            }
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        setLocalIncome((user.monthlyIncome || 0) > 0 ? (user.monthlyIncome || 0).toString() : '');
    }, [user.monthlyIncome]);

    const handleIncomeBlur = () => {
        const newIncome = parseFloat(localIncome);
        if (!isNaN(newIncome) && newIncome >= 0) {
            if (user.monthlyIncome !== newIncome) {
                updateUser({ monthlyIncome: newIncome });
            }
        } else {
            if ((user.monthlyIncome || 0) !== 0) {
                 updateUser({ monthlyIncome: 0 });
            }
            setLocalIncome('');
        }
    };

    const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const city = e.target.value as User['city'];
        updateUser({ city });
    };


    const categories = [
        ExpenseCategory.HOUSING,
        ExpenseCategory.FOOD,
        ExpenseCategory.TRANSPORTATION,
        ExpenseCategory.BILLS_UTILITIES,
        ExpenseCategory.HEALTHCARE,
        ExpenseCategory.ENTERTAINMENT,
        ExpenseCategory.SHOPPING,
        ExpenseCategory.EDUCATION,
        ExpenseCategory.OTHER,
    ];

    const nationalAvg = data.nationalAverageInflation;
    const totalBudget = useMemo(() => Object.values(budgets).reduce((sum: number, amount) => sum + (Number(amount) || 0), 0), [budgets]);
    const totalSpent = data.totalExpenses;
    const totalRemaining = totalBudget - totalSpent;
    const savings = data.postTaxIncome - totalSpent;

    // Sort category inflation descending
    const sortedCategoryInflation = [...data.categoryInflation].sort((a, b) => b.inflation - a.inflation).filter(c => c.totalSpend > 0);

    return (
        <div className="space-y-6 max-w-6xl mx-auto pb-12">
            <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Spending &amp; Personal Inflation</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Track monthly expenses against budgets and measure expenditure-weighted inflation.</p>
            </div>
            
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                <div className="lg:col-span-3 space-y-6">
                    <Card>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="monthly-income" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Your Monthly Income (Post-Tax)</label>
                                <div className="relative">
                                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">{activeSymbol}</span>
                                    <input
                                        type="number"
                                        id="monthly-income"
                                        value={localIncome}
                                        onChange={(e) => setLocalIncome(e.target.value)}
                                        onBlur={handleIncomeBlur}
                                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                        className="form-input h-11 w-full pl-8 tabular-nums"
                                        placeholder="50000"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="city-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Location (City)</label>
                                <select
                                    id="city-select"
                                    value={user.city || 'Other'}
                                    onChange={handleCityChange}
                                    className="form-select h-11 w-full"
                                >
                                    <option value="Other">All-India Average</option>
                                    <option value="Delhi">Delhi</option>
                                    <option value="Mumbai">Mumbai</option>
                                    <option value="Bangalore">Bangalore</option>
                                    <option value="Kolkata">Kolkata</option>
                                </select>
                            </div>
                        </div>
                    </Card>
                     <Card>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">This Month&apos;s Summary</h3>
                        <div className="grid grid-cols-2 gap-5 text-center font-mono tabular-nums">
                             <div>
                                <p className="text-xs font-sans text-slate-500 dark:text-slate-400">Total Spent</p>
                                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(totalSpent, currency, fxUsdToInr)}</p>
                            </div>
                            <div>
                                <p className="text-xs font-sans text-slate-500 dark:text-slate-400">Savings</p>
                                <p className={`text-2xl font-bold mt-1 ${savings >= 0 ? 'text-[#059669] dark:text-emerald-400' : 'text-[#DC2626] dark:text-red-400'}`}>
                                    {formatCurrency(savings, currency, fxUsdToInr)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs font-sans text-slate-500 dark:text-slate-400">Total Budget</p>
                                <p className="text-2xl font-bold text-[#2563EB] dark:text-[#3B82F6] mt-1">{formatCurrency(totalBudget, currency, fxUsdToInr)}</p>
                            </div>
                            <div>
                                <p className="text-xs font-sans text-slate-500 dark:text-slate-400">Remaining</p>
                                <p className={`text-2xl font-bold mt-1 ${totalRemaining >= 0 ? 'text-[#059669] dark:text-emerald-400' : 'text-[#DC2626] dark:text-red-400'}`}>
                                    {formatCurrency(totalRemaining, currency, fxUsdToInr)}
                                </p>
                            </div>
                        </div>
                        {totalBudget > 0 && (
                            <div className="mt-5">
                                <BudgetProgressBar spent={totalSpent} budget={totalBudget} />
                            </div>
                        )}
                    </Card>
                    <div className="space-y-4">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white px-1">Category Budgets</h3>
                        {categories.map(cat => (
                            <CategoryBudgetCard key={cat} category={cat} budget={budgets[cat] || 0} {...props} />
                        ))}
                    </div>
                </div>

                <div className="lg:col-span-2 space-y-6">
                    <Card className="sticky top-20">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Your Spending Breakdown</h3>
                        <ExpenseChart expenses={props.expenses} />
                        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                            <div className="text-center mb-5">
                                <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Your Personal Inflation</p>
                                <p className="text-4xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
                                    {data.personalInflation.toFixed(2)}%
                                    <span className="text-lg text-slate-500 dark:text-slate-400 font-normal"> YoY</span>
                                </p>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 mb-5">
                                <div className="bg-slate-50 dark:bg-[#0B1426] rounded-lg p-3.5 flex flex-col items-center justify-center text-center border border-slate-200 dark:border-slate-800">
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">National Avg</p>
                                    {nationalAvg !== null ? (
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">{nationalAvg.toFixed(1)}%</span>
                                            {data.totalExpenses > 0 && (
                                                data.personalInflation > nationalAvg ? (
                                                    <span className="flex items-center text-[11px] font-medium text-[#DC2626] bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded">
                                                        <ArrowUpIcon className="w-3 h-3 mr-0.5" />
                                                        {(data.personalInflation - nationalAvg).toFixed(1)}%
                                                    </span>
                                                ) : data.personalInflation < nationalAvg ? (
                                                    <span className="flex items-center text-[11px] font-medium text-[#059669] bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                                                        <ArrowDownIcon className="w-3 h-3 mr-0.5" />
                                                        {(nationalAvg - data.personalInflation).toFixed(1)}%
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">Match</span>
                                                )
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-400 mt-1">N/A</span>
                                    )}
                                </div>
                                
                                <div className="bg-slate-50 dark:bg-[#0B1426] rounded-lg p-3.5 flex flex-col items-center justify-center text-center border border-slate-200 dark:border-slate-800">
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{user.city && user.city !== 'Other' ? `${user.city} Avg` : 'City Avg'}</p>
                                    {data.cityAverageInflation !== null ? (
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">{data.cityAverageInflation.toFixed(1)}%</span>
                                            {data.totalExpenses > 0 && (
                                                data.personalInflation > data.cityAverageInflation ? (
                                                    <span className="flex items-center text-[11px] font-medium text-[#DC2626] bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded">
                                                        <ArrowUpIcon className="w-3 h-3 mr-0.5" />
                                                        {(data.personalInflation - data.cityAverageInflation).toFixed(1)}%
                                                    </span>
                                                ) : data.personalInflation < data.cityAverageInflation ? (
                                                    <span className="flex items-center text-[11px] font-medium text-[#059669] bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                                                        <ArrowDownIcon className="w-3 h-3 mr-0.5" />
                                                        {(data.cityAverageInflation - data.personalInflation).toFixed(1)}%
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">Match</span>
                                                )
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-400 mt-1">N/A</span>
                                    )}
                                </div>
                            </div>

                            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-3">Inflation by Category</h4>
                                <div className="space-y-2">
                                    {sortedCategoryInflation.length > 0 ? sortedCategoryInflation.map((cat, idx) => (
                                        <div key={idx} className="flex justify-between items-center text-xs">
                                            <span className="text-slate-600 dark:text-slate-400">
                                                {cat.category}
                                                <span className="ml-1.5 text-[10px] text-slate-400 dark:text-slate-500">({cat.source === 'User CSV Import' ? 'CSV' : 'Proxy'})</span>
                                            </span>
                                            <span className={`font-semibold font-mono tabular-nums ${nationalAvg !== null && cat.inflation > nationalAvg ? 'text-[#DC2626]' : 'text-[#059669]'}`}>
                                                {cat.inflation.toFixed(1)}%
                                            </span>
                                        </div>
                                    )) : (
                                        <p className="text-xs text-slate-500 text-center">Add expenses to see breakdown.</p>
                                    )}
                                </div>
                            </div>
                            <div className="mt-4 text-xs text-slate-500 dark:text-slate-400 text-center space-y-1">
                                <div className="flex items-center justify-center gap-1">
                                    <span className="material-symbols-outlined text-[14px]">info</span>
                                    <span>Benchmark: {data.nationalInflationSource}. Category weights use CSV overrides or static reference proxies (2026-04-01).</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActivePage('dataQuality')}
                                    className="text-[#2563EB] dark:text-[#3B82F6] hover:underline font-medium"
                                >
                                    Inspect &amp; Import Category CPI in Data Quality Centre →
                                </button>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            <Card>
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <div>
                        <div className="flex items-center gap-1.5">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                Official India CPI History (World Bank Open Data)
                            </h3>
                            <MethodologyTooltip
                                title="World Bank India CPI"
                                formula="Annual % change in Consumer Price Index (FP.CPI.TOTL.ZG)"
                                source="api.worldbank.org/v2/country/IND"
                                limitation="Annual series carries ~1 year lag compared to monthly MoSPI releases."
                            />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Verified annual % consumer price inflation (indicator FP.CPI.TOTL.ZG) vs. your current personal basket.
                        </p>
                    </div>
                    {cpiHistory.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setIsCpiModalOpen(true)}
                            aria-label="Expand India CPI History chart"
                            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            <span className="material-symbols-outlined text-[18px]">open_in_full</span>
                        </button>
                    )}
                </div>

                {cpiHistoryLoading ? (
                    <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                        Loading verified World Bank India CPI series...
                    </div>
                ) : cpiHistoryError || cpiHistory.length === 0 ? (
                    <div className="h-40 flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 px-4 text-xs text-amber-800 dark:text-amber-200 text-center">
                        {cpiHistoryError || 'No historical CPI observations available right now. No fallback values are fabricated.'}
                    </div>
                ) : (
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={cpiHistory} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.2} />
                                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: '#0B1426',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        fontSize: '12px',
                                        color: '#F8FAFC',
                                    }}
                                    formatter={(val) => [`${Number(val).toFixed(2)}%`, 'India CPI']}
                                />
                                {data.personalInflation > 0 && (
                                    <ReferenceLine
                                        y={data.personalInflation}
                                        stroke="#DC2626"
                                        strokeDasharray="4 4"
                                        label={{
                                            value: `Yours ${data.personalInflation.toFixed(1)}%`,
                                            fill: '#DC2626',
                                            fontSize: 10,
                                            position: 'insideTopRight',
                                        }}
                                    />
                                )}
                                <Bar dataKey="rate" fill="#2563EB" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </Card>

            <ChartModal
                isOpen={isCpiModalOpen}
                onClose={() => setIsCpiModalOpen(false)}
                title="Official India CPI History (World Bank Open Data)"
                subtitle="Annual % consumer price inflation (FP.CPI.TOTL.ZG) vs. Personal Inflation"
            >
                <div className="h-[60vh] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={cpiHistory} margin={{ top: 16, right: 24, left: 0, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.2} />
                            <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#64748B' }} />
                            <YAxis unit="%" tick={{ fontSize: 12, fill: '#64748B' }} />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: '#0B1426',
                                    border: '1px solid #334155',
                                    borderRadius: '8px',
                                    fontSize: '12px',
                                    color: '#F8FAFC',
                                }}
                                formatter={(val) => [`${Number(val).toFixed(2)}%`, 'India CPI']}
                            />
                            {data.personalInflation > 0 && (
                                <ReferenceLine
                                    y={data.personalInflation}
                                    stroke="#DC2626"
                                    strokeDasharray="4 4"
                                    label={{
                                        value: `Personal ${data.personalInflation.toFixed(1)}%`,
                                        fill: '#DC2626',
                                        fontSize: 11,
                                    }}
                                />
                            )}
                            <Bar dataKey="rate" fill="#2563EB" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </ChartModal>
        </div>
    );
};
export default PersonalInflationCalculator;

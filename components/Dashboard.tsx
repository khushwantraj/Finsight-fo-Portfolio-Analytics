import React, { useState, useEffect, useMemo } from 'react';
import type {
  DateRangePreset,
  Expense,
  Investment,
  Page,
  PersonalFinanceData,
  SupportedCurrency,
  User,
} from '../types';
import Card from './Card';
import ChartModal from './ChartModal';
import MethodologyTooltip from './MethodologyTooltip';
import { formatAxisCurrency, formatCurrency } from '../utils/calculations';
import { buildDashboardAnalystBriefing } from '../utils/analyst';
import { escapeCsvCell } from '../utils/csvImport';
import { PlusIcon, TrashIcon, PencilIcon } from './Icons';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import confetti from 'canvas-confetti';
import WealthTrajectory3D from './WealthTrajectory3D';

interface DashboardProps {
  data: PersonalFinanceData;
  setActivePage: (page: Page) => void;
  expenses: Expense[];
  investments: Investment[];
  currentUser: User | null;
  budgets?: Partial<Record<string, number>>;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
  isDemoSandbox?: boolean;
  onToggleDemoSandbox?: () => void;
}

interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  createdAt: string;
}

const MetricCard: React.FC<{
  title: string;
  value: string | React.ReactNode;
  icon: React.ReactNode;
  tooltip?: React.ReactNode;
  onClick?: () => void;
}> = ({ title, value, icon, tooltip, onClick }) => (
  <Card
    className={`relative flex flex-col justify-between p-5 ${
      onClick ? 'cursor-pointer hover:border-[#2563EB]/50 dark:hover:border-[#3B82F6]/50' : ''
    } transition-colors`}
    onClick={onClick}
  >
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {title}
        </p>
        {tooltip}
      </div>
      <div className="rounded-lg bg-blue-50 dark:bg-blue-950/60 p-2 text-[#2563EB] dark:text-[#3B82F6]">
        {icon}
      </div>
    </div>
    <div className="mt-3 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
      {value}
    </div>
  </Card>
);

const Dashboard: React.FC<DashboardProps> = ({
  data,
  setActivePage,
  expenses,
  investments,
  currentUser,
  budgets,
  currency = 'INR',
  fxUsdToInr = null,
  isDemoSandbox = false,
}) => {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalDate, setNewGoalDate] = useState('');

  const [addingFundsId, setAddingFundsId] = useState<string | null>(null);
  const [addFundsAmount, setAddFundsAmount] = useState('');
  const [adjustingGoalId, setAdjustingGoalId] = useState<string | null>(null);
  const [adjustTargetAmount, setAdjustTargetAmount] = useState('');
  const [adjustTargetDate, setAdjustTargetDate] = useState('');

  const [dateRange, setDateRange] = useState<DateRangePreset>('6M');
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);

  const briefing = useMemo(
    () => buildDashboardAnalystBriefing(data, investments, expenses, currency, fxUsdToInr),
    [data, investments, expenses, currency, fxUsdToInr]
  );

  const downloadFinancialReport = () => {
    let csv = 'Type,Date,Name,Category/Asset Type,Amount/Value\n';
    expenses.forEach((e) => {
      csv += [
        'Expense',
        escapeCsvCell(e.date),
        escapeCsvCell(e.name),
        escapeCsvCell(e.category),
        escapeCsvCell(e.amount),
      ].join(',') + '\n';
    });
    investments.forEach((i) => {
      const val = i.quantity * i.currentPrice;
      csv += [
        'Investment',
        escapeCsvCell(i.purchaseDate),
        escapeCsvCell(i.name),
        escapeCsvCell(i.type),
        escapeCsvCell(val),
      ].join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'financial_report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const spendingSuggestions = useMemo(() => {
    if (!currentUser?.monthlyIncome) return [];
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    let discretionarySpend = 0;
    const discretionaryCategories = ['Entertainment', 'Shopping', 'Eating Out', 'Other'];

    expenses.forEach((exp) => {
      const d = new Date(exp.date);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        if (discretionaryCategories.includes(exp.category)) {
          discretionarySpend += exp.amount;
        }
      }
    });

    const suggestions = [];
    const discretionaryPercentage = (discretionarySpend / currentUser.monthlyIncome) * 100;

    if (discretionaryPercentage > 20) {
      suggestions.push({
        title: 'High Discretionary Spending Detected',
        message: `You've spent ${formatCurrency(discretionarySpend, currency, fxUsdToInr)} (${discretionaryPercentage.toFixed(0)}% of your income) on non-essentials this month. Consider setting a strict budget for these categories or moving 10% into savings.`,
      });
    }

    if (data.savingsRate < 10) {
      suggestions.push({
        title: 'Boost Your Savings Rate',
        message: `Your savings rate is currently ${data.savingsRate.toFixed(1)}%. Try trimming non-essential expenses to hit a 20% savings target.`,
      });
    }
    return suggestions;
  }, [expenses, currentUser, data.savingsRate, currency, fxUsdToInr]);

  const budgetAlerts = useMemo(() => {
    if (!budgets) return [];
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    const categorySpending: Record<string, number> = {};
    expenses.forEach((exp) => {
      const d = new Date(exp.date);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        categorySpending[exp.category] = (categorySpending[exp.category] || 0) + exp.amount;
      }
    });

    const alerts: { category: string; spent: number; limit: number; percentage: number }[] = [];
    Object.entries(budgets).forEach(([category, limit]) => {
      if (!limit) return;
      const spent = categorySpending[category] || 0;
      const percentage = (spent / limit) * 100;
      if (percentage >= 90) {
        alerts.push({ category, spent, limit, percentage });
      }
    });
    return alerts;
  }, [expenses, budgets]);

  useEffect(() => {
    if (isDemoSandbox) {
      setGoals([]);
      return;
    }
    const savedGoals = localStorage.getItem('savingsGoals');
    if (savedGoals) {
      try {
        setGoals(JSON.parse(savedGoals));
      } catch (e) {
        console.error(e);
      }
    } else {
      setGoals([]);
    }
  }, [isDemoSandbox]);

  const saveGoals = (newGoals: SavingsGoal[]) => {
    setGoals(newGoals);
    if (!isDemoSandbox) {
      localStorage.setItem('savingsGoals', JSON.stringify(newGoals));
    }
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalName || !newGoalTarget || !newGoalDate) return;
    const goal: SavingsGoal = {
      id: Date.now().toString(),
      name: newGoalName,
      targetAmount: parseFloat(newGoalTarget),
      currentAmount: 0,
      targetDate: newGoalDate,
      createdAt: new Date().toISOString(),
    };
    saveGoals([...goals, goal]);
    setNewGoalName('');
    setNewGoalTarget('');
    setNewGoalDate('');
  };

  const handleDeleteGoal = (id: string) => {
    saveGoals(goals.filter((g) => g.id !== id));
  };

  const fireConfetti = () => {
    const duration = 2200;
    const end = Date.now() + duration;
    const frame = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#2563EB', '#059669', '#D97706'],
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#2563EB', '#059669', '#D97706'],
      });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  };

  const handleAddFunds = (id: string) => {
    const amount = parseFloat(addFundsAmount);
    if (isNaN(amount) || amount <= 0) return;
    const newGoals = goals.map((g) => {
      if (g.id === id) {
        const newAmount = g.currentAmount + amount;
        if (newAmount >= g.targetAmount && g.currentAmount < g.targetAmount) fireConfetti();
        return { ...g, currentAmount: newAmount };
      }
      return g;
    });
    saveGoals(newGoals);
    setAddingFundsId(null);
    setAddFundsAmount('');
  };

  const handleAdjustGoal = (id: string) => {
    const amount = parseFloat(adjustTargetAmount);
    if (isNaN(amount) || amount <= 0 || !adjustTargetDate) return;
    const newGoals = goals.map((g) => {
      if (g.id === id) {
        if (g.currentAmount >= amount && g.currentAmount < g.targetAmount) fireConfetti();
        return { ...g, targetAmount: amount, targetDate: adjustTargetDate };
      }
      return g;
    });
    saveGoals(newGoals);
    setAdjustingGoalId(null);
    setAdjustTargetAmount('');
    setAdjustTargetDate('');
  };

  const monthsWindow = dateRange === '1M' ? 1 : dateRange === '3M' ? 3 : dateRange === '1Y' ? 12 : 6;

  const chartData = useMemo(() => {
    const months: string[] = [];
    const today = new Date();
    for (let i = monthsWindow - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      months.push(d.toLocaleString('default', { month: 'short', year: '2-digit' }));
    }

    const expensesByMonth: Record<string, number> = {};
    expenses.forEach((exp) => {
      const d = new Date(exp.date);
      const mStr = d.toLocaleString('default', { month: 'short', year: '2-digit' });
      expensesByMonth[mStr] = (expensesByMonth[mStr] || 0) + exp.amount;
    });

    const income = currentUser?.monthlyIncome || 0;
    return months.map((m) => ({
      name: m,
      Income: income,
      Expenses: expensesByMonth[m] || 0,
    }));
  }, [expenses, currentUser, monthsWindow]);

  const maxChartVal = useMemo(
    () => Math.max(0, ...chartData.map((d) => Math.max(d.Income, d.Expenses))),
    [chartData]
  );

  const renderCashFlowChart = (heightClass: string) => (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 20, left: 16, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.25} vertical={false} />
          <XAxis
            dataKey="name"
            stroke="#64748B"
            tick={{ fill: '#64748B', fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#64748B"
            domain={[0, maxChartVal > 0 ? 'auto' : 1000]}
            tick={{ fill: '#64748B', fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(val) => formatAxisCurrency(Number(val), currency, fxUsdToInr)}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0B1426',
              borderColor: '#1E293B',
              color: '#F8FAFC',
              borderRadius: '8px',
            }}
            itemStyle={{ color: '#E2E8F0' }}
            formatter={(value: unknown) => formatCurrency(Number(value), currency, fxUsdToInr)}
          />
          <Legend wrapperStyle={{ paddingTop: '14px' }} />
          <Line
            type="monotone"
            dataKey="Income"
            stroke="#059669"
            strokeWidth={2.5}
            dot={{ fill: '#059669', strokeWidth: 2, r: 4 }}
            activeDot={{ r: 6 }}
          />
          <Line
            type="monotone"
            dataKey="Expenses"
            stroke="#DC2626"
            strokeWidth={2.5}
            dot={{ fill: '#DC2626', strokeWidth: 2, r: 4 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Executive Dashboard
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time purchasing power, savings discipline, and verified portfolio telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setActivePage('watchlist')}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">visibility</span>
            Watchlists
          </button>
          <button
            type="button"
            onClick={() => setActivePage('trajectory3d')}
            className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">3d_rotation</span>
            3D Wealth Terrain
          </button>
          <button
            type="button"
            onClick={downloadFinancialReport}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            Print / PDF
          </button>
        </div>
      </div>

      {/* Mandatory 3-Question Institutional Analyst Briefing */}
      <Card className="p-4 sm:p-5 border-l-4 border-l-[#2563EB]">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#3B82F6]">
              1. What Happened
            </p>
            <p className="mt-1 text-slate-700 dark:text-slate-200 leading-relaxed">
              {briefing.happened}
            </p>
          </div>
          <div className="lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-4">
            <p className="font-semibold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
              2. Why It Matters
            </p>
            <p className="mt-1 text-slate-700 dark:text-slate-200 leading-relaxed">
              {briefing.matters}
            </p>
          </div>
          <div className="lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-4">
            <p className="font-semibold uppercase tracking-wider text-[#D97706] dark:text-amber-400">
              3. Investigate Next
            </p>
            <p className="mt-1 text-slate-700 dark:text-slate-200 leading-relaxed">
              {briefing.investigateNext}
            </p>
          </div>
        </div>
      </Card>

      {spendingSuggestions.length > 0 && (
        <div className="space-y-3">
          {spendingSuggestions.map((sug, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900 dark:border-blue-500/30 dark:bg-blue-950/30 dark:text-blue-200"
            >
              <span className="material-symbols-outlined shrink-0 mt-0.5 text-[#2563EB] dark:text-blue-400">
                lightbulb
              </span>
              <div>
                <h4 className="font-semibold text-sm">{sug.title}</h4>
                <p className="text-xs mt-1 opacity-90">{sug.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {budgetAlerts.length > 0 && (
        <div className="space-y-3">
          {budgetAlerts.map((alert) => (
            <div
              key={alert.category}
              className={`flex items-start gap-3 rounded-lg border p-4 ${
                alert.percentage >= 100
                  ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              <span className="material-symbols-outlined shrink-0 mt-0.5">
                {alert.percentage >= 100 ? 'error' : 'warning'}
              </span>
              <div>
                <h4 className="font-semibold text-sm">
                  {alert.percentage >= 100 ? 'Budget Exceeded' : 'Nearing Budget Limit'} — {alert.category}
                </h4>
                <p className="text-xs mt-1 opacity-90">
                  Spent {formatCurrency(alert.spent, currency, fxUsdToInr)} out of {formatCurrency(alert.limit, currency, fxUsdToInr)} ({alert.percentage.toFixed(0)}%).
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <MetricCard
          title="Net Worth (Invested)"
          value={formatCurrency(data.netWorth, currency, fxUsdToInr)}
          icon={<span className="material-symbols-outlined">account_balance</span>}
          tooltip={
            <MethodologyTooltip
              title="Net Worth (Invested)"
              formula="Σ (quantity × currentPrice)"
              source="Portfolio Holdings (Manual / AMFI / Alpha Vantage / CSV)"
              limitation="Excludes unrecorded liabilities or cash balances outside FinSight holdings."
            />
          }
          onClick={() => setActivePage('investments')}
        />
        <MetricCard
          title="Personal Inflation (YoY)"
          value={`${data.personalInflation.toFixed(2)}%`}
          icon={<span className="material-symbols-outlined">trending_up</span>}
          tooltip={
            <MethodologyTooltip
              title="Personal Inflation"
              formula="Σ (Category Spend / Total Spend × Category Inflation %)"
              source={data.nationalInflationSource}
              limitation="Category inflation uses CSV overrides when imported, or static benchmark proxies."
            />
          }
          onClick={() => setActivePage('inflation')}
        />
        <MetricCard
          title="Savings Rate"
          value={
            <span className={data.savingsRate >= 20 ? 'text-[#059669] dark:text-emerald-400' : ''}>
              {data.savingsRate.toFixed(1)}%
            </span>
          }
          icon={<span className="material-symbols-outlined">savings</span>}
          tooltip={
            <MethodologyTooltip
              title="Savings Rate"
              formula="((Post-Tax Income - Monthly Expenses) / Post-Tax Income) × 100"
              source="Account Profile & Expense Ledger"
            />
          }
        />
        <MetricCard
          title="Monthly Expenses"
          value={formatCurrency(data.totalExpenses, currency, fxUsdToInr)}
          icon={<span className="material-symbols-outlined">account_balance_wallet</span>}
          onClick={() => setActivePage('inflation')}
        />
        <MetricCard
          title="Spending of Income"
          value={`${data.monthlySpendingPercentage.toFixed(1)}%`}
          icon={<span className="material-symbols-outlined">donut_small</span>}
        />
        <MetricCard
          title="KYC & Suitability"
          value={currentUser?.kycProfile?.riskTier || 'Configure KYC'}
          icon={<span className="material-symbols-outlined">badge</span>}
          onClick={() => setActivePage('kyc')}
        />
      </div>

      {/* Interactive 3D Financial Wealth Trajectory Terrain */}
      <WealthTrajectory3D
        data={data}
        setActivePage={setActivePage}
        compact={true}
        currency={currency}
        fxUsdToInr={fxUsdToInr}
      />

      {/* Income vs Expenses Chart with Dynamic Date Selection & Fullscreen */}
      <Card className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Income vs Expenses ({dateRange})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparing monthly post-tax income baseline against tracked monthly expenses.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] p-1">
              {(['1M', '3M', '6M', '1Y'] as DateRangePreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDateRange(preset)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    dateRange === preset
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIsChartFullscreen(true)}
              aria-label="Expand Income vs Expenses chart to fullscreen"
              title="Fullscreen Chart Mode"
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <span className="material-symbols-outlined text-[18px]">open_in_full</span>
            </button>
          </div>
        </div>
        {renderCashFlowChart('h-[290px]')}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Savings Goals</h3>
          <div className="space-y-4">
            <form
              onSubmit={handleAddGoal}
              className="flex flex-wrap gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3"
            >
              <input
                type="text"
                placeholder="Goal Name (e.g. Emergency Buffer)"
                className="form-input flex-1 text-sm min-w-[130px]"
                value={newGoalName}
                onChange={(e) => setNewGoalName(e.target.value)}
                required
              />
              <input
                type="number"
                placeholder="Target (INR)"
                className="form-input flex-1 text-sm min-w-[100px] tabular-nums"
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                required
                min="1"
              />
              <input
                type="date"
                className="form-input flex-1 text-sm min-w-[120px]"
                value={newGoalDate}
                onChange={(e) => setNewGoalDate(e.target.value)}
                required
              />
              <button
                type="submit"
                aria-label="Add savings goal"
                className="flex items-center justify-center rounded-lg bg-[#2563EB] hover:bg-blue-700 p-2 text-white min-w-[40px]"
              >
                <PlusIcon className="w-5 h-5" />
              </button>
            </form>

            <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1 custom-scrollbar">
              {goals.length > 0 ? (
                goals.map((goal) => {
                  const progress = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                  const start = new Date(goal.createdAt).getTime();
                  const target = new Date(goal.targetDate).getTime();
                  const now = Date.now();
                  let timeProgress = 0;
                  let daysRemaining = 0;
                  if (target > start) {
                    timeProgress = Math.min(Math.max(((now - start) / (target - start)) * 100, 0), 100);
                    daysRemaining = Math.max(Math.ceil((target - now) / (1000 * 60 * 60 * 24)), 0);
                  }

                  return (
                    <div
                      key={goal.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4 space-y-3"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{goal.name}</p>
                          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                            {formatCurrency(goal.currentAmount, currency, fxUsdToInr)} /{' '}
                            {formatCurrency(goal.targetAmount, currency, fxUsdToInr)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (adjustingGoalId === goal.id) {
                                setAdjustingGoalId(null);
                              } else {
                                setAdjustingGoalId(goal.id);
                                setAdjustTargetAmount(goal.targetAmount.toString());
                                setAdjustTargetDate(goal.targetDate);
                                setAddingFundsId(null);
                              }
                            }}
                            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            title="Adjust Goal"
                          >
                            <PencilIcon className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGoal(goal.id)}
                            className="text-slate-400 hover:text-[#DC2626]"
                            title="Delete Goal"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                          <span>Financial Progress</span>
                          <span className="font-mono tabular-nums">{progress.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${progress >= 100 ? 'bg-[#059669]' : 'bg-[#2563EB]'}`}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                            Timeline
                          </span>
                          <span>{daysRemaining > 0 ? `${daysRemaining} days left` : 'Target reached'}</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="h-1.5 rounded-full bg-[#D97706]"
                            style={{ width: `${timeProgress}%` }}
                          />
                        </div>
                      </div>

                      <div className="pt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (addingFundsId === goal.id) setAddingFundsId(null);
                            else {
                              setAddingFundsId(goal.id);
                              setAddFundsAmount('');
                              setAdjustingGoalId(null);
                            }
                          }}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          Add Funds
                        </button>
                      </div>

                      {addingFundsId === goal.id && (
                        <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            className="form-input text-xs py-1 flex-1 tabular-nums"
                            placeholder="Amount (INR)"
                            value={addFundsAmount}
                            onChange={(e) => setAddFundsAmount(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => handleAddFunds(goal.id)}
                            className="rounded bg-[#2563EB] hover:bg-blue-700 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      )}

                      {adjustingGoalId === goal.id && (
                        <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              className="form-input text-xs py-1 flex-1 tabular-nums"
                              value={adjustTargetAmount}
                              onChange={(e) => setAdjustTargetAmount(e.target.value)}
                            />
                            <input
                              type="date"
                              className="form-input text-xs py-1 flex-1"
                              value={adjustTargetDate}
                              onChange={(e) => setAdjustTargetDate(e.target.value)}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAdjustGoal(goal.id)}
                            className="rounded bg-[#2563EB] hover:bg-blue-700 py-1 text-xs font-semibold text-white"
                          >
                            Update Goal
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No goals added yet. Set a target above to start tracking.
                </p>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            Inflation by Category
          </h3>
          <div className="space-y-3">
            {data.categoryInflation
              .filter((c) => c.totalSpend > 0)
              .sort((a, b) => b.inflation - a.inflation)
              .slice(0, 6)
              .map(({ category, inflation }) => (
                <div key={category}>
                  <div className="flex justify-between mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{category}</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        inflation > data.personalInflation ? 'text-[#DC2626]' : 'text-[#059669]'
                      }`}
                    >
                      {inflation.toFixed(2)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                    <div
                      className="bg-[#2563EB] h-2 rounded-full"
                      style={{ width: `${Math.min(Math.abs(inflation) * 5, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            {data.categoryInflation.filter((c) => c.totalSpend > 0).length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No expenses recorded yet. Visit Inflation &amp; Budgets to calculate category-weighted inflation.
              </p>
            )}
          </div>
        </Card>
      </div>

      <ChartModal
        isOpen={isChartFullscreen}
        onClose={() => setIsChartFullscreen(false)}
        title={`Income vs Expenses (${dateRange})`}
        subtitle="Fullscreen analytical cash-flow breakdown"
      >
        {renderCashFlowChart('h-[65vh] min-h-[380px]')}
      </ChartModal>
    </div>
  );
};

export default Dashboard;

import React, { useState, useMemo, useEffect } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DateRangeFilter,
  DateRangePreset,
  Investment,
  KycRiskTier,
  Page,
  PersonalFinanceData,
  SupportedCurrency,
  VerifiedPricePoint,
} from '../types';
import Card from './Card';
import ChartModal from './ChartModal';
import MethodologyTooltip from './MethodologyTooltip';
import {
  calculateCAGR,
  calculateVerifiedPortfolioHistory,
  formatCurrency,
} from '../utils/calculations';
import { filterChartPointsByDate } from '../utils/analyst';
import { escapeCsvCell } from '../utils/csvImport';
import {
  buildIndexedBenchmarkComparison,
  computePortfolioRiskMetrics,
  computeRebalancingPlan,
} from '../utils/portfolioAnalytics';
import { fetchAmfiSchemeNavSeries } from '../services/marketDataService';
import InvestmentForm from './InvestmentForm';
import ManageCategoriesModal from './ManageCategoriesModal';
import { CogIcon, PencilIcon, PlusIcon, TrashIcon } from './Icons';
import PortfolioGrowthChart from './PortfolioGrowthChart';
import AssetAllocationDonut from './AssetAllocationDonut';

interface InvestmentPortfolioProps {
  data: PersonalFinanceData;
  investments: Investment[];
  verifiedPrices: VerifiedPricePoint[];
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
  isDemoSandbox?: boolean;
  kycRiskTier?: KycRiskTier;
  onRefreshQuote: (inv: Investment) => Promise<{ ok: boolean; message: string }>;
  onRefreshAllQuotes: () => Promise<void>;
  onImportHistoricalPrices?: (rows: VerifiedPricePoint[]) => void;
  isRefreshingQuotes?: boolean;
  setActivePage: (page: Page) => void;
  addInvestment: (investment: Omit<Investment, 'id'>) => Investment;
  updateInvestment: (investment: Investment) => void;
  deleteInvestment: (investmentId: string) => void;
  investmentCategories: string[];
  addInvestmentCategory: (name: string) => void;
  updateInvestmentCategory: (oldName: string, newName: string) => void;
  deleteInvestmentCategory: (name: string) => void;
}

type InvestmentTab = 'Overview' | 'Risk Profile' | string;
type GainFilter = 'All' | 'Winners' | 'Losers';

interface VisibleColumns {
  quantity: boolean;
  purchasePrice: boolean;
  currentPrice: boolean;
  currentValue: boolean;
  realReturn: boolean;
  cagr: boolean;
}

const DEFAULT_COLUMNS: VisibleColumns = {
  quantity: true,
  purchasePrice: true,
  currentPrice: true,
  currentValue: true,
  realReturn: true,
  cagr: true,
};

const StatCard: React.FC<{
  title: string;
  value: string;
  subtitle?: string;
  tooltip?: React.ReactNode;
}> = ({ title, value, subtitle, tooltip }) => (
  <Card className="flex flex-col gap-1.5 p-5">
    <div className="flex items-center gap-1.5">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#5A5D64] dark:text-[#A8A29E]">
        {title}
      </p>
      {tooltip}
    </div>
    <p className="text-2xl font-bold leading-tight font-mono tabular-nums text-[#1C1D1F] dark:text-[#F3EFE6]">
      {value}
    </p>
    {subtitle && <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E]">{subtitle}</p>}
  </Card>
);

const getSingularType = (type: string): string => {
  if (type === 'Mutual Funds') return 'Mutual Fund';
  if (type.endsWith('s')) return type.slice(0, -1);
  return type;
};

const InvestmentPortfolio: React.FC<InvestmentPortfolioProps> = ({
  data,
  investments,
  verifiedPrices,
  currency = 'INR',
  fxUsdToInr = null,
  isDemoSandbox = false,
  kycRiskTier,
  onRefreshQuote,
  onRefreshAllQuotes,
  onImportHistoricalPrices,
  isRefreshingQuotes = false,
  setActivePage,
  addInvestment,
  updateInvestment,
  deleteInvestment,
  investmentCategories,
  addInvestmentCategory,
  updateInvestmentCategory,
  deleteInvestmentCategory,
}) => {
  const [activeTab, setActiveTab] = useState<InvestmentTab>('Overview');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [formConfig, setFormConfig] = useState<{ type: string; investment?: Investment | null }>({
    type: investmentCategories[0] || 'Stocks',
  });
  const [recentlyChangedId, setRecentlyChangedId] = useState<string | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  const [previewRiskTier, setPreviewRiskTier] = useState<KycRiskTier>(kycRiskTier || 'Moderate');
  const [showBenchmark, setShowBenchmark] = useState(false);
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [benchmarkPoints, setBenchmarkPoints] = useState<VerifiedPricePoint[]>([]);
  const [benchmarkMeta, setBenchmarkMeta] = useState<{ schemeName: string; latestDate: string } | null>(null);

  useEffect(() => {
    if (kycRiskTier) {
      setPreviewRiskTier(kycRiskTier);
    }
  }, [kycRiskTier]);

  // Date Range state (with Custom support)
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>({ preset: 'All' });

  // Advanced filtering & Column customization state
  const [searchText, setSearchText] = useState('');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [gainFilter, setGainFilter] = useState<GainFilter>('All');
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<VisibleColumns>(() => {
    try {
      const saved = localStorage.getItem('finsight_portfolio_cols');
      return saved ? { ...DEFAULT_COLUMNS, ...(JSON.parse(saved) as Partial<VisibleColumns>) } : DEFAULT_COLUMNS;
    } catch {
      return DEFAULT_COLUMNS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('finsight_portfolio_cols', JSON.stringify(visibleCols));
    } catch {
      // ignore storage quota errors
    }
  }, [visibleCols]);

  const [sortConfig, setSortConfig] = useState<{
    key: string | null;
    direction: 'ascending' | 'descending';
  }>({ key: null, direction: 'ascending' });

  const inflationForCalc = data.personalInflation || 0;

  const requestSort = (key: string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const handleTabClick = (tab: InvestmentTab) => {
    setSortConfig({ key: null, direction: 'ascending' });
    setActiveTab(tab);
  };

  const handleOpenForm = (type: string, investment: Investment | null = null) => {
    setFormConfig({ type, investment });
    setIsFormOpen(true);
  };

  const handleSuccess = (investmentId: string) => {
    setRecentlyChangedId(investmentId);
    setTimeout(() => setRecentlyChangedId(null), 1500);
  };

  const handleRefreshSingle = async (inv: Investment) => {
    setRefreshingId(inv.id);
    setQuoteStatus(null);
    const res = await onRefreshQuote(inv);
    setQuoteStatus(res);
    setRefreshingId(null);
  };

  const handleToggleBenchmark = async () => {
    if (showBenchmark) {
      setShowBenchmark(false);
      return;
    }
    setShowBenchmark(true);
    if (benchmarkPoints.length > 0 || benchmarkLoading) return;
    setBenchmarkLoading(true);
    setBenchmarkError(null);
    const res = await fetchAmfiSchemeNavSeries('120716');
    setBenchmarkLoading(false);
    if (!res.ok || !res.result) {
      setBenchmarkError(
        res.error || 'Unable to load live AMFI:120716 (NIFTY 50 Index Fund) benchmark NAV history.'
      );
      return;
    }
    setBenchmarkPoints(res.result.points);
    setBenchmarkMeta({ schemeName: res.result.schemeName, latestDate: res.result.latestDate });
  };

  const handleExportHoldingsCsv = (items: Investment[]) => {
    let csv = 'Name,Type,Symbol,Quantity,PurchasePriceINR,CurrentPriceINR,CurrentValueINR,PurchaseDate,Source\n';
    items.forEach((i) => {
      csv += [
        escapeCsvCell(i.name),
        escapeCsvCell(i.type),
        escapeCsvCell(i.symbol || ''),
        escapeCsvCell(i.quantity),
        escapeCsvCell(i.purchasePrice),
        escapeCsvCell(i.currentPrice),
        escapeCsvCell(i.quantity * i.currentPrice),
        escapeCsvCell(i.purchaseDate),
        escapeCsvCell(i.priceSource || 'Manual Entry'),
      ].join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finsight_holdings_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const tabs: InvestmentTab[] = ['Overview', 'Risk Profile', ...investmentCategories];

  const verifiedHistory = useMemo(
    () => calculateVerifiedPortfolioHistory(investments, verifiedPrices, inflationForCalc),
    [investments, verifiedPrices, inflationForCalc]
  );

  const filteredHistoricalData = useMemo(
    () => filterChartPointsByDate(verifiedHistory.points, dateFilter),
    [verifiedHistory.points, dateFilter]
  );

  const benchmarkComparison = useMemo(
    () => buildIndexedBenchmarkComparison(filteredHistoricalData, benchmarkPoints),
    [filteredHistoricalData, benchmarkPoints]
  );

  const dateControls = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1 rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-slate-50 dark:bg-[#141416] p-1">
        {(['1M', '6M', '1Y', '5Y', 'All', 'Custom'] as DateRangePreset[]).map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setDateFilter((prev) => ({ ...prev, preset }))}
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
              dateFilter.preset === preset
                ? 'bg-[#9A3412] text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>
      {dateFilter.preset === 'Custom' && (
        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="date"
            value={dateFilter.startDate || ''}
            onChange={(e) => setDateFilter((prev) => ({ ...prev, startDate: e.target.value }))}
            aria-label="Custom start date"
            className="form-input py-1 text-xs"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={dateFilter.endDate || ''}
            onChange={(e) => setDateFilter((prev) => ({ ...prev, endDate: e.target.value }))}
            aria-label="Custom end date"
            className="form-input py-1 text-xs"
          />
        </div>
      )}
    </div>
  );

  const renderRiskProfile = () => {
    const metrics = computePortfolioRiskMetrics(investments);
    const plan = computeRebalancingPlan(investments, previewRiskTier);

    if (metrics.totalValueInr === 0) {
      return (
        <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-[#1C1D20] border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 rounded-none mt-4">
          Add investments to compute your asset allocation, HHI concentration index, and KYC-aligned rebalancing plan.
        </div>
      );
    }

    const chartData = plan.actions.map((a) => ({
      bucket: a.key === 'growth' ? 'Growth' : a.key === 'diversified' ? 'Diversified' : 'Defensive',
      Actual: a.actualPct,
      Target: a.targetPct,
    }));

    return (
      <div className="space-y-6 pt-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Portfolio Risk Score"
            value={`${metrics.riskScore.toFixed(1)} / 10`}
            subtitle={`Derived profile: ${metrics.derivedRiskCategory}`}
            tooltip={
              <MethodologyTooltip
                title="Weighted Volatility Score"
                formula="(Growth% × 10 + Diversified% × 5 + Defensive% × 1) / 100"
                source="Portfolio Holdings Valuation"
              />
            }
          />
          <StatCard
            title="HHI Concentration"
            value={metrics.hhiScore.toLocaleString('en-IN')}
            subtitle={metrics.concentrationLabel}
            tooltip={
              <MethodologyTooltip
                title="Herfindahl-Hirschman Index (HHI)"
                formula="Σ (Holding Weight %)^2 across positive holdings (0–10,000)"
                source="Deterministic Risk Engine"
                limitation="<1,500 Diversified · 1,500–2,499 Moderate · ≥2,500 Concentrated"
              />
            }
          />
          <StatCard
            title="Top Holding Exposure"
            value={`${metrics.topHoldingSharePct.toFixed(1)}%`}
            subtitle={metrics.topHoldingName || 'N/A'}
          />
          <StatCard
            title="Max Allocation Drift"
            value={`${plan.maxAbsDriftPct.toFixed(1)}%`}
            subtitle={plan.isBalanced ? 'Within ±2.0% target band' : `vs. ${previewRiskTier} target`}
          />
        </div>

        {(metrics.overweightHoldings.length > 0 || metrics.unquotedCount > 0) && (
          <div className="rounded-none border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
            {metrics.overweightHoldings.length > 0 && (
              <p>
                <span className="font-bold">Single-Holding Concentration Warning:</span>{' '}
                {metrics.overweightHoldings
                  .map((h) => `${h.name} (${h.sharePct.toFixed(1)}%)`)
                  .join(', ')}{' '}
                exceeds 25% of portfolio value.
              </p>
            )}
            {metrics.unquotedCount > 0 && (
              <p>
                <span className="font-bold">Unquoted Holdings Notice:</span> {metrics.unquotedCount}{' '}
                holding(s) have no exchange ticker or AMFI code attached; attach symbols for live NAV/quote monitoring.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Actual vs. Target Allocation (%)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {kycRiskTier
                    ? `Synced with your KYC profile (${kycRiskTier}). Preview other tiers below.`
                    : 'Defaulting to Moderate tier. Complete KYC Onboarding to personalize.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={previewRiskTier}
                  onChange={(e) => setPreviewRiskTier(e.target.value as KycRiskTier)}
                  aria-label="Target risk tier for rebalancing comparison"
                  className="form-select text-xs py-1.5"
                >
                  <option value="Conservative">Conservative (20/25/55)</option>
                  <option value="Moderate">Moderate (40/30/30)</option>
                  <option value="Moderately Aggressive">Mod. Aggressive (55/30/15)</option>
                  <option value="Aggressive">Aggressive (70/20/10)</option>
                </select>
                {!kycRiskTier && (
                  <button
                    type="button"
                    onClick={() => setActivePage('kyc')}
                    className="text-xs font-semibold text-[#9A3412] dark:text-[#EA580C] hover:underline whitespace-nowrap"
                  >
                    Set KYC →
                  </button>
                )}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.2} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis unit="%" tick={{ fontSize: 11, fill: '#64748B' }} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1C1D1F',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(val) => [`${Number(val).toFixed(1)}%`, '']}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Actual" fill="#9A3412" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Target" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Deterministic Rebalancing Plan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Exact buy/trim adjustments to align your {formatCurrency(plan.totalValueInr, currency, fxUsdToInr)} portfolio with the {plan.targetRiskTier} model (±2% tolerance). Educational reference only.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416] text-slate-500 dark:text-slate-400 uppercase">
                  <tr>
                    <th className="p-2.5">Asset Bucket</th>
                    <th className="p-2.5 text-right">Actual</th>
                    <th className="p-2.5 text-right">Target</th>
                    <th className="p-2.5 text-right">Drift</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {plan.actions.map((row) => (
                    <tr key={row.key} className="text-slate-700 dark:text-slate-200">
                      <td className="p-2.5 font-medium">{row.label}</td>
                      <td className="p-2.5 text-right font-mono tabular-nums">
                        {row.actualPct.toFixed(1)}%
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums">
                        {row.targetPct.toFixed(1)}%
                      </td>
                      <td
                        className={`p-2.5 text-right font-mono tabular-nums font-semibold ${
                          Math.abs(row.driftPct) <= 2
                            ? 'text-[#059669] dark:text-emerald-400'
                            : 'text-[#D97706] dark:text-amber-400'
                        }`}
                      >
                        {row.driftPct > 0 ? '+' : ''}
                        {row.driftPct.toFixed(1)}%
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.action === 'Hold' ? (
                          <span className="inline-block rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 px-2 py-0.5 font-semibold">
                            Hold
                          </span>
                        ) : row.action === 'Buy' ? (
                          <span className="inline-block rounded bg-[#FFF7ED] text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74] px-2 py-0.5 font-semibold">
                            Buy {formatCurrency(Math.abs(row.deltaInr), currency, fxUsdToInr)}
                          </span>
                        ) : (
                          <span className="inline-block rounded bg-red-50 text-[#DC2626] dark:bg-red-500/20 dark:text-red-300 px-2 py-0.5 font-semibold">
                            Trim {formatCurrency(Math.abs(row.deltaInr), currency, fxUsdToInr)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    );
  };

  const renderOverview = () => {
    const nominalCAGR = data.investmentCAGR;
    const realCAGR =
      nominalCAGR > -100
        ? (((1 + nominalCAGR / 100) / (1 + inflationForCalc / 100)) - 1) * 100
        : -100;

    return (
      <div className="space-y-5 pt-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Portfolio Value"
            value={formatCurrency(data.totalInvestmentValue, currency, fxUsdToInr)}
            tooltip={
              <MethodologyTooltip
                title="Portfolio Value"
                formula="Σ (quantity × currentPrice)"
                source="Verified AMFI / Alpha Vantage / Manual / CSV"
              />
            }
          />
          <StatCard
            title="Overall CAGR (Nominal)"
            value={`${data.investmentCAGR.toFixed(2)}%`}
            subtitle={
              data.hasShortHoldingPeriodCAGR
                ? 'Includes <1Y holding (short-period annualization)'
                : 'Capital-weighted growth rate'
            }
            tooltip={
              <MethodologyTooltip
                title="Nominal CAGR"
                formula="(Current Value / Purchase Cost)^(1 / Weighted Years) - 1"
                source="Deterministic Calculation Engine"
                limitation="Short (<1Y) holdings amplify annualized returns."
              />
            }
          />
          <StatCard
            title="Overall Real CAGR"
            value={`${realCAGR.toFixed(2)}%`}
            subtitle={`Adjusted for ${inflationForCalc.toFixed(1)}% personal inflation`}
            tooltip={
              <MethodologyTooltip
                title="Real CAGR (Fisher Equation)"
                formula="((1 + Nominal CAGR) / (1 + Personal Inflation)) - 1"
                source="Portfolio + Personal Inflation Basket"
              />
            }
          />
          <StatCard
            title="Total Gain"
            value={formatCurrency(data.totalInvestmentGain, currency, fxUsdToInr)}
            subtitle="All-time nominal gain"
          />
        </div>

        <AssetAllocationDonut
          investments={investments}
          currency={currency}
          fxUsdToInr={fxUsdToInr}
          onSelectAssetClass={(slice) => {
            const matchedTab = slice.categories.find((cat) => investmentCategories.includes(cat));
            if (matchedTab) {
              handleTabClick(matchedTab);
            } else {
              handleTabClick('Risk Profile');
            }
          }}
        />

        <Card className="flex w-full flex-col gap-3">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  Portfolio Growth vs. Inflation (Verified Historical Series)
                </p>
                <MethodologyTooltip
                  title="Verified Portfolio History"
                  formula="Σ (units × observedPrice_t) per verified observation date"
                  source="AMFI Mutual Fund API & Data Quality CSV Imports"
                  limitation="Missing symbols without historical series are excluded rather than fabricated."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Plotted strictly from observed AMFI / CSV market observations — never linearly interpolated.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
              <button
                type="button"
                onClick={() => void handleToggleBenchmark()}
                className={`rounded-none border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  showBenchmark
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#141416] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {benchmarkLoading
                  ? 'Loading NIFTY 50...'
                  : showBenchmark
                    ? 'Hide NIFTY 50 Benchmark'
                    : 'Compare vs. NIFTY 50 (AMFI:120716)'}
              </button>
              {dateControls}
              <button
                type="button"
                onClick={() => setIsChartFullscreen(true)}
                aria-label="Expand Portfolio Growth chart to fullscreen"
                title="Fullscreen Chart Mode"
                className="rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <span className="material-symbols-outlined text-[18px]">open_in_full</span>
              </button>
            </div>
          </div>

          {investments.length === 0 ? (
            <div className="flex min-h-[260px] flex-col justify-center items-center gap-2 rounded-none border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416] p-6 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Add investments to track holdings, AMFI NAV syncs, and verified growth curves.
              </p>
            </div>
          ) : filteredHistoricalData.length >= 2 ? (
            <>
              {verifiedHistory.missingSymbols.length > 0 && (
                <div className="rounded-none border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                  Note: Missing historical price series for {verifiedHistory.missingSymbols.join(', ')}. Chart reflects holdings with verified observations only.
                </div>
              )}
              <PortfolioGrowthChart
                data={filteredHistoricalData}
                currency={currency}
                fxUsdToInr={fxUsdToInr}
              />
            </>
          ) : (
            <div className="flex min-h-[260px] flex-col justify-center items-center gap-3 rounded-none border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416] p-6 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Verified Historical Price Series Required for Time-Series Chart
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                FinSight refuses to fabricate intermediate portfolio curves. Add an AMFI Mutual Fund with live NAV history or import 2+ historical price rows for ({verifiedHistory.missingSymbols.join(', ') || 'your holdings'}) in Data Quality Centre.
              </p>
              <button
                type="button"
                onClick={() => setActivePage('dataQuality')}
                className="rounded-none bg-[#9A3412] hover:bg-[#7C2D12] px-4 py-2 text-xs font-semibold text-white"
              >
                Import Historical Prices in Data Quality Centre
              </button>
            </div>
          )}
        </Card>

        {showBenchmark && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Indexed Benchmark Comparison (Base = 100)
                  </h3>
                  <MethodologyTooltip
                    title="Relative Benchmark Alpha"
                    formula="Index_t = (Value_t / Value_0) × 100 · Alpha = Portfolio Return % − NIFTY 50 Return %"
                    source="Live AMFI:120716 (UTI Nifty 50 Index Fund - Direct Growth)"
                    limitation="Strictly aligned on overlapping observed dates with latest prior NAV; never interpolates missing days."
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {benchmarkMeta
                    ? `${benchmarkMeta.schemeName} · latest observed NAV ${benchmarkMeta.latestDate}`
                    : 'Zero-key live NAV series via AMFI India (api.mfapi.in)'}
                </p>
              </div>
              {benchmarkComparison.points.length >= 2 && (
                <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
                  <span className="rounded-none border border-[#FDBA74] bg-[#FFF7ED] dark:border-blue-500/40 dark:bg-blue-950/30 px-2.5 py-1 text-[#9A3412] dark:text-[#FDBA74] font-semibold">
                    Portfolio: {benchmarkComparison.portfolioReturnPct >= 0 ? '+' : ''}
                    {benchmarkComparison.portfolioReturnPct.toFixed(2)}%
                  </span>
                  <span className="rounded-none border border-emerald-200 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-950/30 px-2.5 py-1 text-[#059669] dark:text-emerald-300 font-semibold">
                    NIFTY 50: {benchmarkComparison.benchmarkReturnPct >= 0 ? '+' : ''}
                    {benchmarkComparison.benchmarkReturnPct.toFixed(2)}%
                  </span>
                  <span
                    className={`rounded-none border px-2.5 py-1 font-semibold ${
                      benchmarkComparison.relativeAlphaPct >= 0
                        ? 'border-emerald-200 bg-emerald-50 text-[#059669] dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-300'
                    }`}
                  >
                    Alpha: {benchmarkComparison.relativeAlphaPct >= 0 ? '+' : ''}
                    {benchmarkComparison.relativeAlphaPct.toFixed(2)}%
                  </span>
                </div>
              )}
            </div>

            {benchmarkLoading ? (
              <div className="flex h-56 items-center justify-center rounded-none border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416] text-xs text-slate-500 dark:text-slate-400">
                Fetching live NIFTY 50 Index Fund (AMFI:120716) daily NAV history...
              </div>
            ) : benchmarkError ? (
              <div className="rounded-none border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
                {benchmarkError}
              </div>
            ) : benchmarkComparison.points.length < 2 ? (
              <div className="rounded-none border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416] px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Need at least 2 overlapping observed portfolio and AMFI:120716 dates in the selected range to compute an honest Base-100 comparison.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={benchmarkComparison.points}
                    margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#64748B" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={24} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => `${Number(v).toFixed(0)}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1C1D1F',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      formatter={(val, name) => [
                        `${Number(val).toFixed(2)}`,
                        name === 'portfolioIndex' ? 'Portfolio (Base 100)' : 'NIFTY 50 (Base 100)',
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px' }}
                      formatter={(value) =>
                        value === 'portfolioIndex' ? 'Portfolio (Base 100)' : 'NIFTY 50 (AMFI:120716)'
                      }
                    />
                    <Line
                      type="linear"
                      dataKey="portfolioIndex"
                      stroke="#9A3412"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                    />
                    <Line
                      type="linear"
                      dataKey="benchmarkIndex"
                      stroke="#059669"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        )}
      </div>
    );
  };

  const renderInvestmentCategory = (type: string) => {
    const baseCategoryList = investments.filter((inv) => inv.type === type);
    const availableSources = Array.from(
      new Set(baseCategoryList.map((i) => i.priceSource || 'Manual Entry'))
    );

    const filteredInvestments = baseCategoryList.filter((inv) => {
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        const hit =
          inv.name.toLowerCase().includes(q) || (inv.symbol || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (sourceFilter !== 'All' && (inv.priceSource || 'Manual Entry') !== sourceFilter) {
        return false;
      }
      const val = inv.quantity * inv.currentPrice;
      const cost = inv.quantity * inv.purchasePrice;
      if (gainFilter === 'Winners' && val < cost) return false;
      if (gainFilter === 'Losers' && val >= cost) return false;
      return true;
    });

    const sortedItems = (() => {
      const items = [...filteredInvestments];
      if (sortConfig.key) {
        items.sort((a, b) => {
          const currentValueA = a.quantity * a.currentPrice;
          const purchaseValueA = a.quantity * a.purchasePrice;
          const nominalReturnA =
            purchaseValueA > 0 ? (currentValueA - purchaseValueA) / purchaseValueA : 0;
          const realReturnA = (1 + nominalReturnA) / (1 + inflationForCalc / 100) - 1;
          const cagrA = calculateCAGR(purchaseValueA, currentValueA, a.purchaseDate);

          const currentValueB = b.quantity * b.currentPrice;
          const purchaseValueB = b.quantity * b.purchasePrice;
          const nominalReturnB =
            purchaseValueB > 0 ? (currentValueB - purchaseValueB) / purchaseValueB : 0;
          const realReturnB = (1 + nominalReturnB) / (1 + inflationForCalc / 100) - 1;
          const cagrB = calculateCAGR(purchaseValueB, currentValueB, b.purchaseDate);

          let valA = 0;
          let valB = 0;
          if (sortConfig.key === 'currentValue') {
            valA = currentValueA;
            valB = currentValueB;
          } else if (sortConfig.key === 'realReturn') {
            valA = realReturnA;
            valB = realReturnB;
          } else if (sortConfig.key === 'cagr') {
            valA = cagrA;
            valB = cagrB;
          }
          if (valA < valB) return sortConfig.direction === 'ascending' ? -1 : 1;
          if (valA > valB) return sortConfig.direction === 'ascending' ? 1 : -1;
          return 0;
        });
      }
      return items;
    })();

    const categoryMetrics = (() => {
      if (filteredInvestments.length === 0)
        return { cagr: 0, realCagr: 0, totalValue: 0, totalGain: 0 };

      const totalValue = filteredInvestments.reduce(
        (acc, inv) => acc + inv.quantity * inv.currentPrice,
        0
      );
      const totalPurchaseValue = filteredInvestments.reduce(
        (acc, inv) => acc + inv.quantity * inv.purchasePrice,
        0
      );
      const totalGain = totalValue - totalPurchaseValue;
      if (totalPurchaseValue <= 0) return { cagr: 0, realCagr: 0, totalValue, totalGain };

      let weightedDateSum = 0;
      let validWeight = 0;
      for (const inv of filteredInvestments) {
        const pv = inv.quantity * inv.purchasePrice;
        const ts = new Date(inv.purchaseDate).getTime();
        if (Number.isFinite(ts) && pv > 0) {
          weightedDateSum += ts * pv;
          validWeight += pv;
        }
      }
      if (validWeight <= 0) return { cagr: 0, realCagr: 0, totalValue, totalGain };
      const weightedPurchaseDate = new Date(weightedDateSum / validWeight);
      if (Number.isNaN(weightedPurchaseDate.getTime()))
        return { cagr: 0, realCagr: 0, totalValue, totalGain };

      const cagr = calculateCAGR(totalPurchaseValue, totalValue, weightedPurchaseDate.toISOString());
      const realCagr = ((1 + cagr / 100) / (1 + inflationForCalc / 100) - 1) * 100;
      return { cagr, realCagr, totalValue, totalGain };
    })();

    return (
      <div className="pt-4 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">{type} Holdings</h3>
          <div className="flex flex-wrap items-center gap-2">
            {!isDemoSandbox && baseCategoryList.some((i) => Boolean(i.symbol)) && (
              <button
                type="button"
                onClick={onRefreshAllQuotes}
                disabled={isRefreshingQuotes}
                className="rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {isRefreshingQuotes ? 'Refreshing...' : 'Refresh Quotes'}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExportHoldingsCsv(sortedItems)}
              disabled={sortedItems.length === 0}
              className="rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => handleOpenForm(type)}
              disabled={isDemoSandbox}
              className="flex items-center gap-1.5 rounded-none bg-[#9A3412] hover:bg-[#7C2D12] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <PlusIcon className="h-4 w-4" />
              Add {getSingularType(type)}
            </button>
          </div>
        </div>

        {/* Advanced Filtering & Column Customizer */}
        <Card className="p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={`Filter ${type.toLowerCase()} by name or symbol...`}
                aria-label="Filter holdings"
                className="form-input text-xs w-full sm:w-56"
              />
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filter by price source"
                className="form-select text-xs"
              >
                <option value="All">All Sources</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
              <select
                value={gainFilter}
                onChange={(e) => setGainFilter(e.target.value as GainFilter)}
                aria-label="Filter by return status"
                className="form-select text-xs"
              >
                <option value="All">All Returns</option>
                <option value="Winners">Positive Gain</option>
                <option value="Losers">Unrealized Loss</option>
              </select>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColumnMenu((prev) => !prev)}
                aria-expanded={showColumnMenu}
                className="flex items-center gap-1.5 rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-slate-50 dark:bg-[#141416] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined text-[16px]">view_column</span>
                Columns
              </button>
              {showColumnMenu && (
                <div className="absolute right-0 top-9 z-30 w-48 rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3 shadow-lg space-y-2 text-xs">
                  {(
                    [
                      { key: 'quantity', label: 'Quantity' },
                      { key: 'purchasePrice', label: 'Avg. Cost' },
                      { key: 'currentPrice', label: 'Current Price' },
                      { key: 'currentValue', label: 'Current Value' },
                      { key: 'realReturn', label: 'Real Return' },
                      { key: 'cagr', label: 'CAGR' },
                    ] as const
                  ).map((col) => (
                    <label key={col.key} className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={visibleCols[col.key]}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, [col.key]: e.target.checked }))
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-[#9A3412]"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {quoteStatus && (
          <div
            className={`rounded-none border px-4 py-2.5 text-xs flex items-center justify-between ${
              quoteStatus.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
            }`}
          >
            <span>{quoteStatus.message}</span>
            <button type="button" onClick={() => setQuoteStatus(null)} className="ml-3 font-semibold hover:underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Value"
            value={formatCurrency(categoryMetrics.totalValue, currency, fxUsdToInr)}
          />
          <StatCard
            title="Total Gain"
            value={formatCurrency(categoryMetrics.totalGain, currency, fxUsdToInr)}
          />
          <StatCard title="Avg. CAGR (Nominal)" value={`${categoryMetrics.cagr.toFixed(2)}%`} />
          <StatCard
            title="Avg. Real CAGR"
            value={`${categoryMetrics.realCagr.toFixed(2)}%`}
            subtitle="Inflation Adjusted"
          />
        </div>

        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left">
            <thead className="border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-slate-50 dark:bg-[#141416]">
              <tr className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase">
                <th className="p-4">Asset &amp; Source</th>
                {visibleCols.quantity && <th className="p-4 text-right">Quantity</th>}
                {visibleCols.purchasePrice && <th className="p-4 text-right">Avg. Cost</th>}
                {visibleCols.currentPrice && <th className="p-4 text-right">Current Price</th>}
                {visibleCols.currentValue && (
                  <th className="p-0 text-right">
                    <button
                      type="button"
                      onClick={() => requestSort('currentValue')}
                      className="flex items-center justify-end gap-1 w-full hover:text-slate-900 dark:hover:text-white p-4"
                    >
                      <span>Current Value</span>
                    </button>
                  </th>
                )}
                {visibleCols.realReturn && (
                  <th className="p-0 text-right">
                    <button
                      type="button"
                      onClick={() => requestSort('realReturn')}
                      className="flex items-center justify-end gap-1 w-full hover:text-slate-900 dark:hover:text-white p-4"
                    >
                      <span>Real Return</span>
                    </button>
                  </th>
                )}
                {visibleCols.cagr && (
                  <th className="p-0 text-right">
                    <button
                      type="button"
                      onClick={() => requestSort('cagr')}
                      className="flex items-center justify-end gap-1 w-full hover:text-slate-900 dark:hover:text-white p-4"
                    >
                      <span>CAGR</span>
                    </button>
                  </th>
                )}
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sortedItems.length > 0 ? (
                sortedItems.map((inv) => {
                  const currentValue = inv.quantity * inv.currentPrice;
                  const purchaseValue = inv.quantity * inv.purchasePrice;
                  const nominalReturn =
                    purchaseValue === 0 ? 0 : (currentValue - purchaseValue) / purchaseValue;
                  const realReturn = (1 + nominalReturn) / (1 + inflationForCalc / 100) - 1;
                  const cagr = calculateCAGR(purchaseValue, currentValue, inv.purchaseDate);

                  return (
                    <tr
                      key={inv.id}
                      className={`text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172338]/60 ${
                        recentlyChangedId === inv.id ? 'animate-flash' : ''
                      }`}
                    >
                      <td className="p-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{inv.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {inv.symbol && <span className="mr-2 font-mono">{inv.symbol}</span>}
                          <span className="inline-block rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] text-[#9A3412] dark:text-[#FDBA74]">
                            {inv.priceSource || 'Manual Entry'}
                          </span>
                        </div>
                      </td>
                      {visibleCols.quantity && (
                        <td className="p-4 text-right font-mono tabular-nums">
                          {inv.quantity.toLocaleString()}
                        </td>
                      )}
                      {visibleCols.purchasePrice && (
                        <td className="p-4 text-right font-mono tabular-nums">
                          {formatCurrency(inv.purchasePrice, currency, fxUsdToInr)}
                        </td>
                      )}
                      {visibleCols.currentPrice && (
                        <td className="p-4 text-right font-mono tabular-nums">
                          {formatCurrency(inv.currentPrice, currency, fxUsdToInr)}
                        </td>
                      )}
                      {visibleCols.currentValue && (
                        <td className="p-4 text-right font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(currentValue, currency, fxUsdToInr)}
                        </td>
                      )}
                      {visibleCols.realReturn && (
                        <td
                          className={`p-4 text-right font-bold font-mono tabular-nums ${
                            realReturn >= 0 ? 'text-[#059669] dark:text-emerald-400' : 'text-[#DC2626] dark:text-red-400'
                          }`}
                        >
                          {(realReturn * 100).toFixed(1)}%
                        </td>
                      )}
                      {visibleCols.cagr && (
                        <td
                          className={`p-4 text-right font-bold font-mono tabular-nums ${
                            cagr >= 0 ? 'text-[#059669] dark:text-emerald-400' : 'text-[#DC2626] dark:text-red-400'
                          }`}
                        >
                          {cagr.toFixed(1)}%
                        </td>
                      )}
                      <td className="p-4 text-center">
                        <div className="flex justify-center items-center gap-2">
                          {inv.symbol && !isDemoSandbox && (
                            <button
                              type="button"
                              onClick={() => void handleRefreshSingle(inv)}
                              disabled={refreshingId === inv.id}
                              title={`Sync quote/NAV for ${inv.symbol}`}
                              aria-label={`Refresh quote for ${inv.name}`}
                              className="rounded border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-[#9A3412] dark:text-[#FDBA74] disabled:opacity-40"
                            >
                              {refreshingId === inv.id ? '...' : 'Sync'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenForm(type, inv)}
                            disabled={isDemoSandbox}
                            aria-label={`Edit ${inv.name}`}
                            className="text-slate-400 hover:text-[#9A3412] disabled:opacity-40"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteInvestment(inv.id)}
                            disabled={isDemoSandbox}
                            aria-label={`Delete ${inv.name}`}
                            className="text-slate-400 hover:text-[#DC2626] disabled:opacity-40"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="text-center p-8 text-sm text-slate-500 dark:text-slate-400">
                    No {type.toLowerCase()} matched your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-12">
      <div className="flex flex-col gap-1 border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C]">
          Portfolio &amp; Research // Register
        </p>
        <h2 className="font-serif text-4xl sm:text-[2.6rem] font-bold leading-none text-[#1C1D1F] dark:text-[#F3EFE6]">
          Investment Portfolio
        </h2>
        <p className="text-sm text-[#5A5D64] dark:text-[#A8A29E] mt-1">
          Track verified equities, AMFI Mutual Funds, and inflation-adjusted real compounding.
        </p>
      </div>

      <div className="border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 flex justify-between items-center">
        <nav className="-mb-px flex space-x-5 overflow-x-auto" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleTabClick(tab)}
              className={`whitespace-nowrap py-3 px-1 border-b-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                activeTab === tab
                  ? 'border-[#9A3412] dark:border-[#EA580C] text-[#9A3412] dark:text-[#EA580C] font-bold'
                  : 'border-transparent text-[#5A5D64] hover:text-[#1C1D1F] dark:text-[#A8A29E] dark:hover:text-[#F3EFE6]'
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setIsManageModalOpen(true)}
          disabled={isDemoSandbox}
          className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#5A5D64] hover:text-[#1C1D1F] dark:text-[#A8A29E] dark:hover:text-[#F3EFE6] px-2.5 py-1.5 border border-transparent hover:border-[#1C1D1F]/30 dark:hover:border-[#F3EFE6]/30 disabled:opacity-40 flex-shrink-0 ml-4"
        >
          <CogIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Manage Categories</span>
        </button>
      </div>

      <div>
        {activeTab === 'Overview' && renderOverview()}
        {activeTab === 'Risk Profile' && renderRiskProfile()}
        {activeTab !== 'Overview' &&
          activeTab !== 'Risk Profile' &&
          renderInvestmentCategory(activeTab)}
      </div>

      {isFormOpen && (
        <InvestmentForm
          onClose={() => setIsFormOpen(false)}
          addInvestment={addInvestment}
          updateInvestment={updateInvestment}
          onImportHistoricalPrices={onImportHistoricalPrices}
          investmentToEdit={formConfig.investment}
          investmentType={formConfig.type}
          onSuccess={handleSuccess}
        />
      )}
      {isManageModalOpen && (
        <ManageCategoriesModal
          onClose={() => setIsManageModalOpen(false)}
          categories={investmentCategories}
          investments={investments}
          addCategory={addInvestmentCategory}
          updateCategory={updateInvestmentCategory}
          deleteCategory={deleteInvestmentCategory}
        />
      )}

      <ChartModal
        isOpen={isChartFullscreen}
        onClose={() => setIsChartFullscreen(false)}
        title="Portfolio Growth vs. Inflation (Verified Historical Series)"
        subtitle="Plotted strictly from observed AMFI / CSV market observations"
        controls={dateControls}
      >
        {filteredHistoricalData.length >= 2 ? (
          <PortfolioGrowthChart
            data={filteredHistoricalData}
            currency={currency}
            fxUsdToInr={fxUsdToInr}
          />
        ) : (
          <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            Select a wider date range or import 2+ verified observations in Data Quality Centre.
          </div>
        )}
      </ChartModal>
    </div>
  );
};

export default InvestmentPortfolio;

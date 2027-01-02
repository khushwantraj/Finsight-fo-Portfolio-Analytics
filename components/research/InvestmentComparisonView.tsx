import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
  BrinsonSegmentInput,
  ResearchCurrency,
  ResearchWorkspaceState,
  StrategyFinancialMetrics,
} from '../../types/research';
import { DEFAULT_STRESS_PERIODS } from '../../data/researchCandidates';
import { computeFundAgeYears, formatResearchPct } from '../../utils/researchEngine';
import { computeStrategyMetrics } from '../../utils/research/financialMetrics';
import {
  buildUnderwaterSeries,
  buildWealthGrowthSeries,
  type ComparisonMode,
  computeRollingMonthlySeries,
  evaluateStressPeriods,
  resolveComparisonWindow,
} from '../../utils/research/comparisonEngine';
import {
  computeActiveBreakEvenReturn,
  computeBrinsonFachlerAttribution,
  computeFeeImpactProjection,
  computePortfolioConcentration,
  computeWeightedHoldingsOverlap,
  selectPointInTimeHoldings,
  summarizeActiveVsPassive,
} from '../../utils/research/attributionAndPortfolio';
import {
  buildWeightScenarios,
  compareShortlistStability,
  computeSpearmanRankCorrelation,
  DEFAULT_ACTIVE_SCORE_MODEL,
  DEFAULT_PASSIVE_SCORE_MODEL,
  runResearchScoring,
  type StrategyScoreInput,
} from '../../utils/research/researchScoring';
import { generateDeterministicInsights } from '../../utils/research/investmentInsights';

interface InvestmentComparisonViewProps {
  state: ResearchWorkspaceState;
  asOfDate: string;
  onOpenDataHub: () => void;
  onOpenWorkbook: () => void;
}

type ComparisonTab =
  | 'overview'
  | 'returns'
  | 'rolling'
  | 'risk'
  | 'attribution'
  | 'peers'
  | 'holdings'
  | 'fees'
  | 'active_passive'
  | 'score'
  | 'insights';

const TABS: Array<{ id: ComparisonTab; label: string }> = [
  { id: 'overview', label: '1. Executive Overview' },
  { id: 'returns', label: '2. Returns & Growth' },
  { id: 'rolling', label: '3. Rolling Performance' },
  { id: 'risk', label: '4. Risk & Drawdowns' },
  { id: 'attribution', label: '5. Benchmark & Attribution' },
  { id: 'peers', label: '6. Peer Group Analysis' },
  { id: 'holdings', label: '7. Holdings & Diversification' },
  { id: 'fees', label: '8. Fees & Implementation' },
  { id: 'active_passive', label: '9. Active vs Passive' },
  { id: 'score', label: '10. Research Score' },
  { id: 'insights', label: '11. Investment Insights' },
];

const SERIES_COLORS = ['#0F4C81', '#9A3412', '#166534', '#6D28D9', '#B45309', '#0E7490', '#BE123C', '#374151', '#4D7C0F', '#1D4ED8'];

const INITIAL_BRINSON: BrinsonSegmentInput[] = [
  { segment: 'Financials', portfolioWeight: 0.35, benchmarkWeight: 0.30, portfolioReturn: 0.14, benchmarkReturn: 0.12 },
  { segment: 'IT Services', portfolioWeight: 0.25, benchmarkWeight: 0.20, portfolioReturn: 0.18, benchmarkReturn: 0.15 },
  { segment: 'Consumer', portfolioWeight: 0.20, benchmarkWeight: 0.25, portfolioReturn: 0.09, benchmarkReturn: 0.10 },
  { segment: 'Industrials & Other', portfolioWeight: 0.20, benchmarkWeight: 0.25, portfolioReturn: 0.11, benchmarkReturn: 0.08 },
];

const InvestmentComparisonView: React.FC<InvestmentComparisonViewProps> = ({
  state,
  asOfDate,
  onOpenDataHub,
  onOpenWorkbook,
}) => {
  const [activeTab, setActiveTab] = useState<ComparisonTab>('overview');
  const [reportingCurrency, setReportingCurrency] = useState<ResearchCurrency>(state.preferences.defaultCurrency || 'GBP');
  const [periodMode, setPeriodMode] = useState<ComparisonMode>('common');
  const [growthMode, setGrowthMode] = useState<'wealth_10000' | 'indexed_100' | 'cumulative_pct'>('wealth_10000');
  const [scoringMode, setScoringMode] = useState<'active' | 'passive'>('active');
  const [allowSmallSample, setAllowSmallSample] = useState(false);
  const [showTableMode, setShowTableMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    state.strategies.slice(0, 10).map((s) => s.strategyId)
  );

  // Interactive calculators (work cleanly even with 0 imported funds)
  const [feeInitial, setFeeInitial] = useState(10000);
  const [feeGrossReturn, setFeeGrossReturn] = useState(10);
  const [feeActiveOcf, setFeeActiveOcf] = useState(1.1);
  const [feePassiveOcf, setFeePassiveOcf] = useState(0.19);
  const [feeYears, setFeeYears] = useState(10);
  const [brinsonRows, setBrinsonRows] = useState<BrinsonSegmentInput[]>(INITIAL_BRINSON);

  const selectedStrategies = useMemo(() => {
    const chosen = state.strategies.filter((s) => selectedIds.includes(s.strategyId));
    return chosen.length > 0 ? chosen.slice(0, 10) : state.strategies.slice(0, 10);
  }, [state.strategies, selectedIds]);

  const benchmark = state.benchmarks?.[0];

  const metricsMap = useMemo(() => {
    const map = new Map<string, StrategyFinancialMetrics>();
    for (const s of selectedStrategies) {
      const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
      const nav = sc ? state.navSeries?.[sc.shareClassId] : undefined;
      map.set(
        s.strategyId,
        computeStrategyMetrics({
          strategy: s,
          shareClass: sc,
          navSeries: nav,
          benchmark,
          fxRates: state.historicalFx || [],
          reportingCurrency,
          asOfDate,
          riskFreeRatePct: state.riskFreeRatePct ?? null,
          frequency: 'monthly',
        })
      );
    }
    return map;
  }, [selectedStrategies, state, benchmark, reportingCurrency, asOfDate]);

  const seriesEntries = useMemo(() => {
    return selectedStrategies
      .map((s) => {
        const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
        const nav = sc ? state.navSeries?.[sc.shareClassId] : undefined;
        const pts = (nav?.observations || [])
          .filter((o) => o.date.slice(0, 10) <= asOfDate && Number.isFinite(o.nav) && o.nav > 0)
          .map((o) => ({ date: o.date.slice(0, 10), value: o.nav }));
        return { strategyId: s.strategyId, label: s.officialName, points: pts };
      })
      .filter((e) => e.points.length >= 2);
  }, [selectedStrategies, state.shareClasses, state.navSeries, asOfDate]);

  const windowInfo = useMemo(() => resolveComparisonWindow(seriesEntries, periodMode), [seriesEntries, periodMode]);

  const wealthSeries = useMemo(() => {
    if (seriesEntries.length === 0) return [];
    const byDate = new Map<string, Record<string, number>>();
    for (const e of seriesEntries) {
      const pts = e.points.filter(
        (p) =>
          (!windowInfo.commonStart || p.date >= windowInfo.commonStart) &&
          (!windowInfo.commonEnd || p.date <= windowInfo.commonEnd)
      );
      const wg = buildWealthGrowthSeries(pts, 10000);
      for (const row of wg.series) {
        const existing = byDate.get(row.date) || {};
        existing[e.strategyId] =
          growthMode === 'wealth_10000'
            ? row.value
            : growthMode === 'indexed_100'
              ? row.indexed100
              : row.cumulativePct;
        byDate.set(row.date, existing);
      }
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, values]) => ({ date, values }));
  }, [seriesEntries, growthMode, windowInfo]);

  const brinson = useMemo(() => computeBrinsonFachlerAttribution(brinsonRows), [brinsonRows]);

  const feeActiveProj = useMemo(
    () =>
      computeFeeImpactProjection({
        initialAmount: feeInitial,
        grossAnnualReturnPct: feeGrossReturn,
        annualRecurringChargePct: feeActiveOcf,
        horizonYears: feeYears,
      }),
    [feeInitial, feeGrossReturn, feeActiveOcf, feeYears]
  );

  const feePassiveProj = useMemo(
    () =>
      computeFeeImpactProjection({
        initialAmount: feeInitial,
        grossAnnualReturnPct: feeGrossReturn,
        annualRecurringChargePct: feePassiveOcf,
        horizonYears: feeYears,
      }),
    [feeInitial, feeGrossReturn, feePassiveOcf, feeYears]
  );

  const breakEven = useMemo(
    () =>
      computeActiveBreakEvenReturn({
        passiveGrossReturnPct: feeGrossReturn,
        passiveFeePct: feePassiveOcf,
        activeFeePct: feeActiveOcf,
      }),
    [feeGrossReturn, feePassiveOcf, feeActiveOcf]
  );

  const avp = useMemo(
    () =>
      summarizeActiveVsPassive(
        selectedStrategies.map((s) => ({
          activePassive: s.activePassive,
          ongoingChargesPct: state.shareClasses.find((c) => c.strategyId === s.strategyId)?.ongoingChargesPct ?? null,
          metrics: metricsMap.get(s.strategyId)!,
        }))
      ),
    [selectedStrategies, state.shareClasses, metricsMap]
  );

  const scoreModel = scoringMode === 'passive' ? DEFAULT_PASSIVE_SCORE_MODEL : DEFAULT_ACTIVE_SCORE_MODEL;
  const scoreInputs: StrategyScoreInput[] = useMemo(
    () =>
      selectedStrategies.map((s) => {
        const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
        return {
          strategyId: s.strategyId,
          officialName: s.officialName,
          activePassive: s.activePassive,
          metrics: metricsMap.get(s.strategyId)!,
          ongoingChargesPct: sc?.ongoingChargesPct ?? null,
          transactionCostsPct: sc?.transactionCostsPct ?? null,
        };
      }),
    [selectedStrategies, state.shareClasses, metricsMap]
  );

  const scoreOutput = useMemo(
    () => runResearchScoring({ items: scoreInputs, model: scoreModel, allowSmallSample }),
    [scoreInputs, scoreModel, allowSmallSample]
  );

  const sensitivityRows = useMemo(() => {
    const baseRanks = scoreOutput.results
      .filter((r) => r.rank !== null)
      .sort((a, b) => a.rank! - b.rank!)
      .map((r) => ({ id: r.strategyId, rank: r.rank! }));
    return buildWeightScenarios().map((sc) => {
      const m = {
        ...scoreModel,
        pillars: scoreModel.pillars.map((p) => ({ ...p, weightPct: sc.weights[p.pillarId] ?? p.weightPct })),
      };
      const out = runResearchScoring({ items: scoreInputs, model: m, allowSmallSample });
      const ranks = out.results
        .filter((r) => r.rank !== null)
        .sort((a, b) => a.rank! - b.rank!)
        .map((r) => ({ id: r.strategyId, rank: r.rank! }));
      return {
        name: sc.name,
        spearman: computeSpearmanRankCorrelation(baseRanks, ranks),
        jaccardTop3: (() => {
          const j = compareShortlistStability(
            baseRanks.slice(0, 3).map((r) => r.id),
            ranks.slice(0, 3).map((r) => r.id)
          );
          return j !== null ? j * 100 : null;
        })(),
        suppressed: out.suppressed,
      };
    });
  }, [scoreOutput, scoreModel, scoreInputs, allowSmallSample]);

  const toggleStrategy = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 10 ? [...prev, id] : prev
    );
  };

  const handleExportCsv = () => {
    const header = ['Strategy', 'Currency', 'FX Status', '1Y Return %', '3Y CAGR %', '5Y CAGR %', 'Vol %', 'Sharpe', 'Max DD %'];
    const lines = [header.join(',')];
    for (const s of selectedStrategies) {
      const m = metricsMap.get(s.strategyId)!;
      lines.push(
        [
          `"${s.officialName.replace(/"/g, '""')}"`,
          m.reportingCurrency,
          m.fxStatus,
          m.return1Y ?? 'N/A',
          m.cagr3Y ?? 'N/A',
          m.cagr5Y ?? 'N/A',
          m.annualisedVolatilityPct ?? 'N/A',
          m.sharpeRatio ?? 'N/A',
          m.drawdown.maxDrawdownPct ?? 'N/A',
        ].join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finsight_comparison_${reportingCurrency}_${asOfDate}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const primarySeries = seriesEntries[0];
  const underwaterData = useMemo(
    () => (primarySeries ? buildUnderwaterSeries(primarySeries.points) : []),
    [primarySeries]
  );

  const emptyUniverseBanner = state.strategies.length === 0 && (
    <div className="border-l-4 border-[#0F4C81] bg-sky-50 dark:bg-sky-950/30 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-semibold text-[#0F4C81] dark:text-sky-300">No verified funds imported yet — zero-fabrication policy active</p>
        <p className="text-[#5A5D64] dark:text-[#A3A6AE] mt-0.5">
          All comparative charts remain honestly empty until you import verified primary-source fund data. Interactive calculators (Tabs 5 &amp; 8: Brinson-Fachler Attribution, Fee Impact &amp; Active Break-Even) are fully live for analytical modelling.
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenDataHub}
        className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-1.5 font-mono text-[10px] font-bold uppercase"
      >
        Import Verified Data
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header & Global Controls */}
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-orange-400">
            Phase 3 · Institutional Terminal · As-Of {asOfDate}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
            Fund Comparison Terminal
          </h1>
          <p className="text-xs text-[#5A5D64] dark:text-[#A3A6AE]">
            Compare 2–10 strategies across returns, rolling consistency, drawdowns, Brinson-Fachler attribution, holdings overlap, fees, and quantitative research scores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Reporting currency"
            value={reportingCurrency}
            onChange={(e) => setReportingCurrency(e.target.value as ResearchCurrency)}
            className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase"
          >
            <option value="GBP">GBP (£)</option>
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
          </select>
          <select
            aria-label="Comparison period mode"
            value={periodMode}
            onChange={(e) => setPeriodMode(e.target.value as ComparisonMode)}
            className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase"
          >
            <option value="common">Common Period</option>
            <option value="available">Available History</option>
          </select>
          <button
            type="button"
            onClick={() => setShowTableMode((v) => !v)}
            className="border border-[#1C1D1F]/30 px-2.5 py-1.5 font-mono text-[10px] uppercase"
          >
            {showTableMode ? 'Chart View' : 'Table View'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="border border-[#1C1D1F]/30 px-2.5 py-1.5 font-mono text-[10px] uppercase"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={onOpenWorkbook}
            className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-1.5 font-mono text-[10px] font-bold uppercase"
          >
            27-Sheet XLSX
          </button>
        </div>
      </div>

      {emptyUniverseBanner}

      {state.strategies.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          <span className="font-mono uppercase text-[#5A5D64] self-center mr-1">Selected ({selectedStrategies.length}/10):</span>
          {state.strategies.map((s) => {
            const active = selectedIds.includes(s.strategyId);
            return (
              <button
                key={s.strategyId}
                type="button"
                onClick={() => toggleStrategy(s.strategyId)}
                className={`border px-2 py-1 font-mono uppercase transition-colors ${
                  active
                    ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                    : 'border-[#1C1D1F]/25 text-[#5A5D64] bg-white dark:bg-[#1C1D20]'
                }`}
              >
                {s.officialName.slice(0, 26)}
              </button>
            );
          })}
        </div>
      )}

      {/* 11-Tab Navigation Strip */}
      <div className="flex overflow-x-auto md:flex-wrap border-b border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 gap-0.5 pb-px">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`whitespace-nowrap px-3 py-2 font-mono text-[10px] font-bold uppercase border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-[#9A3412] text-[#9A3412] dark:text-orange-400 bg-white dark:bg-[#1C1D20]'
                : 'border-transparent text-[#5A5D64] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Executive Overview */}
      {activeTab === 'overview' && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Strategies Compared</p>
              <p className="font-serif text-3xl font-bold tabular-nums">{selectedStrategies.length}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Reporting Currency</p>
              <p className="font-serif text-3xl font-bold">{reportingCurrency}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Window Mode</p>
              <p className="font-serif text-2xl font-bold uppercase">{periodMode}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Common Range</p>
              <p className="font-mono text-[10.5px] font-bold pt-2">
                {windowInfo.commonStart && windowInfo.commonEnd
                  ? `${windowInfo.commonStart} → ${windowInfo.commonEnd}`
                  : 'N/A'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
            <table className="w-full text-left text-xs border-collapse min-w-[780px]">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2.5">Strategy</th>
                  <th className="p-2.5">FX Status</th>
                  <th className="p-2.5">1Y Return</th>
                  <th className="p-2.5">3Y CAGR</th>
                  <th className="p-2.5">5Y CAGR</th>
                  <th className="p-2.5">Volatility</th>
                  <th className="p-2.5">Sharpe</th>
                  <th className="p-2.5">Max DD</th>
                  <th className="p-2.5">OCF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10 tabular-nums">
                {selectedStrategies.map((s) => {
                  const m = metricsMap.get(s.strategyId)!;
                  const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
                  return (
                    <tr key={s.strategyId}>
                      <td className="p-2.5 font-semibold">{s.officialName}</td>
                      <td className="p-2.5 font-mono text-[9px] uppercase">{m.fxStatus}</td>
                      <td className="p-2.5">{formatResearchPct(m.return1Y)}</td>
                      <td className="p-2.5">{formatResearchPct(m.cagr3Y)}</td>
                      <td className="p-2.5">{formatResearchPct(m.cagr5Y)}</td>
                      <td className="p-2.5">{formatResearchPct(m.annualisedVolatilityPct)}</td>
                      <td className="p-2.5">{m.sharpeRatio !== null ? m.sharpeRatio.toFixed(2) : 'N/A'}</td>
                      <td className="p-2.5">{formatResearchPct(m.drawdown.maxDrawdownPct)}</td>
                      <td className="p-2.5">{formatResearchPct(sc?.ongoingChargesPct)}</td>
                    </tr>
                  );
                })}
                {selectedStrategies.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-[#5A5D64]">
                      No strategies available to compare yet. Missing data is never fabricated.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: Returns & Growth */}
      {activeTab === 'returns' && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-bold">Cumulative Growth Trajectory</h2>
              {windowInfo.warning && <p className="text-[11px] text-amber-800 dark:text-amber-300">{windowInfo.warning}</p>}
            </div>
            <div className="flex gap-1">
              {(
                [
                  ['wealth_10000', '£10,000 Growth'],
                  ['indexed_100', 'Indexed 100'],
                  ['cumulative_pct', 'Cumulative %'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGrowthMode(id)}
                  className={`border px-2.5 py-1 font-mono text-[9.5px] uppercase ${
                    growthMode === id ? 'border-[#9A3412] bg-[#9A3412] text-white' : 'border-[#1C1D1F]/25'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {wealthSeries.length === 0 ? (
            <p className="py-10 text-center text-[#5A5D64]">
              Import historical NAV series for at least 1 strategy (with &ge; 2 observations) to plot cumulative growth.
            </p>
          ) : showTableMode ? (
            <div className="overflow-x-auto max-h-80 border border-[#1C1D1F]/15">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="bg-[#F7F5F0] dark:bg-[#141416] sticky top-0">
                  <tr>
                    <th className="p-2">Date</th>
                    {seriesEntries.map((e) => (
                      <th key={e.strategyId} className="p-2">{e.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {wealthSeries.slice(-60).map((row) => (
                    <tr key={row.date} className="border-t border-[#1C1D1F]/10">
                      <td className="p-2 font-mono">{row.date}</td>
                      {seriesEntries.map((e) => (
                        <td key={e.strategyId} className="p-2">
                          {row.values[e.strategyId] !== undefined ? row.values[e.strategyId].toFixed(2) : 'N/A'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={wealthSeries.map((p) => ({ date: p.date, ...p.values }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,29,31,0.1)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={30} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {seriesEntries.map((e, idx) => (
                    <Line
                      key={e.strategyId}
                      type="monotone"
                      dataKey={e.strategyId}
                      name={e.label}
                      stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                      dot={false}
                      strokeWidth={2}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Rolling Performance */}
      {activeTab === 'rolling' && (
        <section className="space-y-3 text-xs">
          <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2 text-amber-950 dark:text-amber-200">
            <strong>Statistical Disclosure:</strong> Rolling 1Y/3Y/5Y monthly windows overlap substantially and do not represent independent statistical trials.
          </div>
          <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
            <table className="w-full text-left border-collapse min-w-[720px] tabular-nums">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2.5">Strategy</th>
                  <th className="p-2.5">Window</th>
                  <th className="p-2.5">Valid Count</th>
                  <th className="p-2.5">Min</th>
                  <th className="p-2.5">Median</th>
                  <th className="p-2.5">Max</th>
                  <th className="p-2.5">% Positive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
                {seriesEntries.flatMap((e) =>
                  ([12, 36, 60] as const).map((wm) => {
                    const st = computeRollingMonthlySeries(e.points, wm);
                    return (
                      <tr key={`${e.strategyId}-${wm}`}>
                        <td className="p-2.5 font-medium">{e.label}</td>
                        <td className="p-2.5 font-mono">{wm}m</td>
                        <td className="p-2.5">{st.validWindowsCount}</td>
                        <td className="p-2.5">{formatResearchPct(st.minPct)}</td>
                        <td className="p-2.5">{formatResearchPct(st.medianPct)}</td>
                        <td className="p-2.5">{formatResearchPct(st.maxPct)}</td>
                        <td className="p-2.5">{formatResearchPct(st.pctPositive)}</td>
                      </tr>
                    );
                  })
                )}
                {seriesEntries.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-[#5A5D64]">
                      No monthly NAV history imported yet. 61 monthly points produce 49 trailing 1Y, 25 trailing 3Y, and 1 trailing 5Y window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 4: Risk & Drawdowns */}
      {activeTab === 'risk' && (
        <section className="space-y-4 text-xs">
          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
            <h2 className="font-serif text-xl font-bold">Underwater Drawdown Profile</h2>
            {underwaterData.length === 0 ? (
              <p className="py-8 text-center text-[#5A5D64]">Import NAV series to display peak-to-trough underwater drawdowns.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={underwaterData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(28,29,31,0.1)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="drawdownPct" name={primarySeries?.label || 'Drawdown %'} stroke="#9A3412" fill="#FDBA74" fillOpacity={0.35} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
            <h2 className="font-serif text-xl font-bold">Historical Stress Windows (No Backfilling Before Inception)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                  <tr>
                    <th className="p-2">Window</th>
                    <th className="p-2">Dates</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Fund Return</th>
                    <th className="p-2">Max DD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1D1F]/10">
                  {primarySeries ? (
                    evaluateStressPeriods(primarySeries.points, DEFAULT_STRESS_PERIODS).map((ev) => (
                      <tr key={ev.windowId}>
                        <td className="p-2 font-medium">{ev.label}</td>
                        <td className="p-2 font-mono">{ev.startDate} → {ev.endDate}</td>
                        <td className="p-2">{ev.available ? 'Available' : 'N/A (Post-start)'}</td>
                        <td className="p-2 tabular-nums">{formatResearchPct(ev.fundReturnPct)}</td>
                        <td className="p-2 tabular-nums">{formatResearchPct(ev.maxDrawdownPct)}</td>
                      </tr>
                    ))
                  ) : (
                    DEFAULT_STRESS_PERIODS.map((w) => (
                      <tr key={w.id}>
                        <td className="p-2 font-medium">{w.label}</td>
                        <td className="p-2 font-mono">{w.startDate} → {w.endDate}</td>
                        <td className="p-2 text-[#5A5D64]">Awaiting NAV series</td>
                        <td className="p-2">N/A</td>
                        <td className="p-2">N/A</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Tab 5: Benchmark & Interactive Brinson-Fachler Attribution */}
      {activeTab === 'attribution' && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-4 text-xs">
          <div>
            <h2 className="font-serif text-xl font-bold">Brinson-Fachler Single-Period Attribution Model</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Illustrative interactive model reconciling <strong>Allocation + Selection + Interaction</strong> identically to active return. Replace inputs with verified holdings-based segment returns before citing in research reports.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px] tabular-nums">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2">Segment</th>
                  <th className="p-2">Port Wt (%)</th>
                  <th className="p-2">Bench Wt (%)</th>
                  <th className="p-2">Port Ret (%)</th>
                  <th className="p-2">Bench Ret (%)</th>
                  <th className="p-2">Allocation</th>
                  <th className="p-2">Selection</th>
                  <th className="p-2">Interaction</th>
                  <th className="p-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {brinson.rows.map((r, idx) => (
                  <tr key={r.segment}>
                    <td className="p-2 font-semibold">{r.segment}</td>
                    {(['portfolioWeight', 'benchmarkWeight', 'portfolioReturn', 'benchmarkReturn'] as const).map((field) => (
                      <td key={field} className="p-1.5">
                        <input
                          type="number"
                          step="0.5"
                          value={(brinsonRows[idx][field] * 100).toFixed(1)}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) / 100;
                            setBrinsonRows((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, [field]: Number.isFinite(val) ? val : 0 } : item))
                            );
                          }}
                          className="w-16 border border-[#1C1D1F]/25 px-1.5 py-0.5 bg-transparent font-mono text-[10.5px]"
                        />
                      </td>
                    ))}
                    <td className="p-2">{r.allocationPct.toFixed(2)}%</td>
                    <td className="p-2">{r.selectionPct.toFixed(2)}%</td>
                    <td className="p-2">{r.interactionPct.toFixed(2)}%</td>
                    <td className="p-2 font-bold">{r.totalEffectPct.toFixed(2)}%</td>
                  </tr>
                ))}
                {brinson.available && (
                  <tr className="bg-[#F7F5F0] dark:bg-[#141416] font-bold">
                    <td className="p-2">TOTAL</td>
                    <td colSpan={4} className="p-2 font-mono text-[10px]">
                      Port {(brinson.totalPortfolioReturn ?? 0).toFixed(2)}% vs Bench {(brinson.totalBenchmarkReturn ?? 0).toFixed(2)}% · Diff {(brinson.reconciliationDiff ?? 0).toFixed(4)}%
                    </td>
                    <td className="p-2">{(brinson.totalAllocation ?? 0).toFixed(2)}%</td>
                    <td className="p-2">{(brinson.totalSelection ?? 0).toFixed(2)}%</td>
                    <td className="p-2">{(brinson.totalInteraction ?? 0).toFixed(2)}%</td>
                    <td className="p-2 text-[#0F4C81] dark:text-sky-300">{(brinson.totalActiveReturn ?? 0).toFixed(2)}%</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 6: Peer Group Analysis */}
      {activeTab === 'peers' && (
        <section className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] text-xs">
          <table className="w-full text-left border-collapse min-w-[740px] tabular-nums">
            <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
              <tr>
                <th className="p-2.5">Strategy</th>
                <th className="p-2.5">Category</th>
                <th className="p-2.5">Active/Passive</th>
                <th className="p-2.5">Alpha</th>
                <th className="p-2.5">Beta</th>
                <th className="p-2.5">Tracking Error</th>
                <th className="p-2.5">Info Ratio</th>
                <th className="p-2.5">Upside Cap</th>
                <th className="p-2.5">Downside Cap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {selectedStrategies.map((s) => {
                const m = metricsMap.get(s.strategyId)!;
                return (
                  <tr key={s.strategyId}>
                    <td className="p-2.5 font-semibold">{s.officialName}</td>
                    <td className="p-2.5">{s.category}</td>
                    <td className="p-2.5">{s.activePassive}</td>
                    <td className="p-2.5">{formatResearchPct(m.jensensAlphaPct)}</td>
                    <td className="p-2.5">{m.beta !== null ? m.beta.toFixed(2) : 'N/A'}</td>
                    <td className="p-2.5">{formatResearchPct(m.trackingErrorPct)}</td>
                    <td className="p-2.5">{m.informationRatio !== null ? m.informationRatio.toFixed(2) : 'N/A'}</td>
                    <td className="p-2.5">{formatResearchPct(m.upsideCapturePct)}</td>
                    <td className="p-2.5">{formatResearchPct(m.downsideCapturePct)}</td>
                  </tr>
                );
              })}
              {selectedStrategies.length === 0 && (
                <tr><td colSpan={9} className="p-6 text-center text-[#5A5D64]">No peer strategies loaded yet.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* Tab 7: Holdings & Diversification */}
      {activeTab === 'holdings' && (
        <section className="space-y-4 text-xs">
          <div className="border-l-4 border-[#0F4C81] bg-sky-50 dark:bg-sky-950/30 px-4 py-2 text-[#1C1D1F] dark:text-sky-100">
            <strong>Point-in-Time Holdings Safeguard:</strong> Only snapshots with <code>publicationDate &le; {asOfDate}</code> are selected. Full-portfolio HHI and effective holdings are strictly suppressed when disclosed coverage is incomplete (&lt; 85%).
          </div>
          <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
            <table className="w-full text-left border-collapse min-w-[680px] tabular-nums">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2.5">Strategy</th>
                  <th className="p-2.5">Coverage %</th>
                  <th className="p-2.5">Top 10 %</th>
                  <th className="p-2.5">HHI (0-1)</th>
                  <th className="p-2.5">Effective Holdings</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {selectedStrategies.map((s) => {
                  const snap = selectPointInTimeHoldings(state.holdingsSnapshots || [], s.strategyId, asOfDate);
                  const conc = computePortfolioConcentration(snap);
                  return (
                    <tr key={s.strategyId}>
                      <td className="p-2.5 font-semibold">{s.officialName}</td>
                      <td className="p-2.5">{formatResearchPct(conc.disclosedCoveragePct)}</td>
                      <td className="p-2.5">{formatResearchPct(conc.top10Pct)}</td>
                      <td className="p-2.5">{conc.hhi !== null ? conc.hhi.toFixed(4) : 'Suppressed'}</td>
                      <td className="p-2.5">{conc.effectiveNumberOfHoldings !== null ? conc.effectiveNumberOfHoldings.toFixed(1) : 'Suppressed'}</td>
                      <td className="p-2.5 text-[#5A5D64]">{conc.warning || (conc.available ? 'Verified PIT' : 'No holdings snapshot')}</td>
                    </tr>
                  );
                })}
                {selectedStrategies.length === 0 && (
                  <tr><td colSpan={6} className="p-6 text-center text-[#5A5D64]">No holdings snapshots imported yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {selectedStrategies.length >= 2 && (
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
              <h3 className="font-serif text-lg font-bold">Pairwise Weighted Holdings Overlap</h3>
              {(() => {
                const a = selectPointInTimeHoldings(state.holdingsSnapshots || [], selectedStrategies[0].strategyId, asOfDate);
                const b = selectPointInTimeHoldings(state.holdingsSnapshots || [], selectedStrategies[1].strategyId, asOfDate);
                const ov = computeWeightedHoldingsOverlap(a, b);
                return (
                  <p>
                    <strong>{selectedStrategies[0].officialName}</strong> vs <strong>{selectedStrategies[1].officialName}</strong>:{' '}
                    {ov.weightedOverlapPct !== null ? `${ov.weightedOverlapPct.toFixed(2)}%` : 'N/A'} — {ov.note}
                  </p>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* Tab 8: Fees & Active Break-Even Calculator */}
      {activeTab === 'fees' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
            <h2 className="font-serif text-xl font-bold">Hypothetical Fee Impact Calculator</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Multiplicative compounding illustration only — historical net NAV returns are never deducted a second time.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[9px] uppercase text-[#5A5D64]">Amount (£)</span>
                <input type="number" value={feeInitial} onChange={(e) => setFeeInitial(Number(e.target.value) || 0)} className="w-full border border-[#1C1D1F]/30 px-2 py-1 bg-transparent font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[9px] uppercase text-[#5A5D64]">Gross Ret (%)</span>
                <input type="number" step="0.5" value={feeGrossReturn} onChange={(e) => setFeeGrossReturn(Number(e.target.value) || 0)} className="w-full border border-[#1C1D1F]/30 px-2 py-1 bg-transparent font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[9px] uppercase text-[#5A5D64]">Horizon (Yrs)</span>
                <input type="number" min="1" max="40" value={feeYears} onChange={(e) => setFeeYears(Math.max(1, Number(e.target.value) || 1))} className="w-full border border-[#1C1D1F]/30 px-2 py-1 bg-transparent font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[9px] uppercase text-[#5A5D64]">Active OCF (%)</span>
                <input type="number" step="0.05" value={feeActiveOcf} onChange={(e) => setFeeActiveOcf(Number(e.target.value) || 0)} className="w-full border border-[#1C1D1F]/30 px-2 py-1 bg-transparent font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[9px] uppercase text-[#5A5D64]">Passive OCF (%)</span>
                <input type="number" step="0.05" value={feePassiveOcf} onChange={(e) => setFeePassiveOcf(Number(e.target.value) || 0)} className="w-full border border-[#1C1D1F]/30 px-2 py-1 bg-transparent font-mono" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 tabular-nums">
              <div className="border border-[#9A3412]/35 bg-orange-50/50 dark:bg-orange-950/20 p-3">
                <p className="font-mono text-[9px] uppercase text-[#9A3412]">Active Net Terminal</p>
                <p className="font-serif text-2xl font-bold">£{feeActiveProj.netTerminal.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</p>
                <p className="text-[10.5px] text-[#5A5D64]">Drag: £{feeActiveProj.cumulativeFeeImpact.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</p>
              </div>
              <div className="border border-[#0F4C81]/35 bg-sky-50/50 dark:bg-sky-950/20 p-3">
                <p className="font-mono text-[9px] uppercase text-[#0F4C81]">Passive Net Terminal</p>
                <p className="font-serif text-2xl font-bold">£{feePassiveProj.netTerminal.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</p>
                <p className="text-[10.5px] text-[#5A5D64]">Drag: £{feePassiveProj.cumulativeFeeImpact.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</p>
              </div>
            </div>
          </div>

          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
            <h2 className="font-serif text-xl font-bold">Active Management Break-Even Hurdle</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Exact multiplicative hurdle: <code>[(1 + Passive Gross) × (1 − Passive Fee) / (1 − Active Fee)] − 1</code>
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 tabular-nums">
              <div className="border border-[#1C1D1F]/20 p-3">
                <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Required Active Gross</p>
                <p className="font-serif text-3xl font-bold text-[#9A3412] dark:text-orange-400">
                  {breakEven.requiredActiveGrossPct !== null ? `${breakEven.requiredActiveGrossPct.toFixed(4)}%` : 'N/A'}
                </p>
              </div>
              <div className="border border-[#1C1D1F]/20 p-3">
                <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Additional Gross Needed</p>
                <p className="font-serif text-3xl font-bold">
                  {breakEven.additionalGrossNeededPctPts !== null ? `+${breakEven.additionalGrossNeededPctPts.toFixed(4)} pp` : 'N/A'}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#5A5D64]">
              Fee spread: <strong>{breakEven.feeSpreadPctPts !== null ? `${breakEven.feeSpreadPctPts.toFixed(2)} pp` : 'N/A'}</strong>. Higher active fees demand compounding gross alpha every single year simply to break even net of fees.
            </p>
          </div>
        </section>
      )}

      {/* Tab 9: Active vs Passive */}
      {activeTab === 'active_passive' && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
          <h2 className="font-serif text-xl font-bold">Active vs Passive Research Summary</h2>
          <p className="text-[#5A5D64] dark:text-[#A3A6AE]">{avp.disclosure}</p>
          <table className="w-full text-left border-collapse tabular-nums">
            <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
              <tr>
                <th className="p-2.5">Metric</th>
                <th className="p-2.5">Active ({avp.activeCount})</th>
                <th className="p-2.5">Passive ({avp.passiveCount})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              <tr><td className="p-2.5">Median OCF</td><td className="p-2.5">{formatResearchPct(avp.activeMedianOcfPct)}</td><td className="p-2.5">{formatResearchPct(avp.passiveMedianOcfPct)}</td></tr>
              <tr><td className="p-2.5">Median 3Y CAGR</td><td className="p-2.5">{formatResearchPct(avp.activeMedianCagr3YPct)}</td><td className="p-2.5">{formatResearchPct(avp.passiveMedianCagr3YPct)}</td></tr>
              <tr><td className="p-2.5">Median Max Drawdown</td><td className="p-2.5">{formatResearchPct(avp.activeMedianMaxDdPct)}</td><td className="p-2.5">{formatResearchPct(avp.passiveMedianMaxDdPct)}</td></tr>
              <tr><td className="p-2.5">% Active Beating Passive Median (3Y)</td><td colSpan={2} className="p-2.5">{formatResearchPct(avp.pctActiveBeatingPassive3Y)}</td></tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Tab 10: Research Score & Sensitivity */}
      {activeTab === 'score' && (
        <section className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setScoringMode('active')}
                className={`border px-3 py-1 font-mono text-[10px] font-bold uppercase ${scoringMode === 'active' ? 'border-[#0F4C81] bg-[#0F4C81] text-white' : 'border-[#1C1D1F]/25'}`}
              >
                Active Model (25/20/20/15/10/10)
              </button>
              <button
                type="button"
                onClick={() => setScoringMode('passive')}
                className={`border px-3 py-1 font-mono text-[10px] font-bold uppercase ${scoringMode === 'passive' ? 'border-[#0F4C81] bg-[#0F4C81] text-white' : 'border-[#1C1D1F]/25'}`}
              >
                Passive Model (30/25/15/15/15)
              </button>
            </div>
            <label className="flex items-center gap-2 font-mono text-[10px] uppercase cursor-pointer">
              <input type="checkbox" checked={allowSmallSample} onChange={(e) => setAllowSmallSample(e.target.checked)} />
              Allow Small-Sample Override (&lt; {scoreModel.minPeerSample})
            </label>
          </div>

          {scoreOutput.suppressed && (
            <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-amber-950 dark:text-amber-200">
              {scoreOutput.message}
            </div>
          )}

          <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
            <table className="w-full text-left border-collapse min-w-[680px] tabular-nums">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2.5">Rank</th>
                  <th className="p-2.5">Strategy</th>
                  <th className="p-2.5">Composite Score</th>
                  <th className="p-2.5">Classification</th>
                  <th className="p-2.5">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {scoreOutput.results.map((r) => (
                  <tr key={r.strategyId}>
                    <td className="p-2.5 font-mono">{r.rank ?? 'N/A'}</td>
                    <td className="p-2.5 font-semibold">{r.officialName}</td>
                    <td className="p-2.5">{r.compositeScore !== null ? r.compositeScore.toFixed(1) : 'N/A'}</td>
                    <td className="p-2.5">{r.classification}</td>
                    <td className="p-2.5 text-[#5A5D64]">{r.explanation}</td>
                  </tr>
                ))}
                {scoreOutput.results.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center text-[#5A5D64]">No strategies scored yet. Requires &ge; {scoreModel.minPeerSample} strategies for default peer-relative scoring.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
            <h3 className="font-serif text-lg font-bold">Weight-Change Ranking Sensitivity</h3>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2">Scenario</th>
                  <th className="p-2">Spearman Rank Correlation</th>
                  <th className="p-2">Top-3 Shortlist Jaccard Overlap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {sensitivityRows.map((sr) => (
                  <tr key={sr.name}>
                    <td className="p-2">{sr.name}</td>
                    <td className="p-2">{sr.spearman !== null ? sr.spearman.toFixed(3) : 'N/A'}</td>
                    <td className="p-2">{sr.jaccardTop3 !== null ? `${sr.jaccardTop3.toFixed(1)}%` : 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 11: Deterministic 8-Part Investment Insights */}
      {activeTab === 'insights' && (
        <section className="space-y-3 text-xs">
          {selectedStrategies.flatMap((s) => {
            const m = metricsMap.get(s.strategyId)!;
            const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
            return generateDeterministicInsights({
              strategyName: s.officialName,
              metrics: m,
              ongoingChargesPct: sc?.ongoingChargesPct ?? null,
              benchmarkName: benchmark?.name,
            });
          }).map((ins) => (
            <article key={ins.id} className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-1.5">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-mono text-[9.5px] font-bold uppercase text-[#9A3412] dark:text-orange-400">{ins.category} · {ins.origin}</span>
                <span className="font-mono text-[9px] text-[#5A5D64]">{ins.sourceRef}</span>
              </div>
              <p className="font-serif text-lg font-bold">{ins.observation}</p>
              <p><strong>Evidence:</strong> {ins.evidence}</p>
              <p><strong>Interpretation:</strong> {ins.interpretation}</p>
              <p><strong>Alternative Explanation:</strong> {ins.alternativeExplanation}</p>
              <p><strong>Investment Relevance:</strong> {ins.investmentRelevance}</p>
              <p><strong>Limitation:</strong> {ins.limitation}</p>
              <p><strong>Follow-Up Question:</strong> {ins.followUpQuestion}</p>
            </article>
          ))}
          {selectedStrategies.length === 0 && (
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-8 text-center text-[#5A5D64]">
              Import strategies with verified historical NAVs to generate deterministic 8-part institutional investment insights.
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default InvestmentComparisonView;

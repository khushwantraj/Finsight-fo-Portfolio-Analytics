import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ResearchDataQualityWarning,
  ResearchFilterState,
  ResearchPersistenceStatus,
  ResearchWorkspaceState,
} from '../../types/research';
import {
  buildSafeCsv,
  computeFundAgeYears,
  computeStrategyCompleteness,
  computeUniverseMetrics,
  triggerDownload,
} from '../../utils/researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from '../../utils/research/researchQuality';
import { PersistenceBadge } from './ResearchBadges';

interface ResearchOverviewProps {
  state: ResearchWorkspaceState;
  warnings: ResearchDataQualityWarning[];
  persistenceStatus: ResearchPersistenceStatus;
  persistenceBackend: string;
  isDemoMode: boolean;
  onOpenFilteredUniverse: (preset: Partial<ResearchFilterState>) => void;
  onOpenAmfiAdd: () => void;
  onOpenImport: () => void;
  onGoMandates: () => void;
  onGoCollections: () => void;
  onGoDataQuality: () => void;
  onRefreshResearch: () => void;
}

const CHART_PALETTE = ['#0F4C81', '#0D9488', '#334155', '#B45309', '#4F46E5', '#64748B', '#059669'];

interface DistributionDatum {
  name: string;
  value: number;
}

interface ChartPanelProps {
  title: string;
  subtitle: string;
  data: DistributionDatum[];
  source: string;
  asOf: string;
  included: number;
  excluded: number;
  type?: 'bar' | 'pie';
}

const DistributionChartCard: React.FC<ChartPanelProps> = ({
  title,
  subtitle,
  data,
  source,
  asOf,
  included,
  excluded,
  type = 'bar',
}) => {
  const [showTable, setShowTable] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const exportCsv = () => {
    const csv = buildSafeCsv(
      ['Bucket', 'Count', 'Source', 'ObservationDate'],
      data.map((d) => [d.name, d.value, source, asOf])
    );
    triggerDownload(csv, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`, 'text/csv;charset=utf-8;');
  };

  return (
    <div
      className={`border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 flex flex-col gap-3 ${
        expanded ? 'fixed inset-4 z-50 overflow-auto border-2 border-[#1C1D1F] dark:border-[#F3EFE6]' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-[#1C1D1F]/10 dark:border-[#F3EFE6]/10 pb-2">
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-bold leading-tight">{title}</h3>
          <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0 font-mono text-[9.5px] uppercase">
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5 hover:bg-[#EFECE5] dark:hover:bg-[#232428]"
          >
            {showTable ? 'Chart' : 'Table'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={data.length === 0}
            className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5 disabled:opacity-40 hover:bg-[#EFECE5] dark:hover:bg-[#232428]"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5 hover:bg-[#EFECE5] dark:hover:bg-[#232428]"
          >
            {expanded ? 'Close' : 'Expand'}
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#5A5D64] dark:text-[#A8A29E]">
          Insufficient underlying observations — chart omitted until genuine data is loaded.
        </div>
      ) : showTable ? (
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[#1C1D1F]/15 text-left text-[10px] uppercase">
                <th className="py-1 pr-2">Group</th>
                <th className="py-1 text-right">Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {data.map((d) => (
                <tr key={d.name}>
                  <td className="py-1 pr-2 font-sans">{d.name}</td>
                  <td className="py-1 text-right font-bold">{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={expanded ? 'h-[60vh] w-full' : 'h-48 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            {type === 'pie' ? (
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={2}>
                  {data.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            ) : (
              <BarChart data={data} margin={{ top: 6, right: 8, left: -16, bottom: 18 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={42} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0F4C81">
                  {data.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-auto border-t border-[#1C1D1F]/10 dark:border-[#F3EFE6]/10 pt-2 flex flex-wrap justify-between gap-2 font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E] tabular-nums">
        <span>Source: {source}</span>
        <span>Included: {included} · Excluded/Missing: {excluded} · As of {asOf}</span>
      </div>
    </div>
  );
};

const ResearchOverview: React.FC<ResearchOverviewProps> = ({
  state,
  warnings,
  persistenceStatus,
  persistenceBackend,
  isDemoMode,
  onOpenFilteredUniverse,
  onOpenAmfiAdd,
  onOpenImport,
  onGoMandates,
  onGoCollections,
  onGoDataQuality,
  onRefreshResearch,
}) => {
  const [searchText, setSearchText] = useState('');
  const audit = useMemo(() => computeResearchAudit(state), [state]);
  const dates = useMemo(() => computeResearchDateSummary(state), [state]);
  const metrics = useMemo(() => computeUniverseMetrics(state, audit.legacyWarnings), [state, audit.legacyWarnings]);
  const asOfDate = dates.latestNavDate || dates.latestBenchmarkDate || 'N/A';
  void warnings;

  const countBy = (values: Array<string | undefined>): { data: DistributionDatum[]; excluded: number } => {
    const map = new Map<string, number>();
    let excluded = 0;
    for (const v of values) {
      if (!v || !v.trim() || v === 'Unknown') {
        excluded++;
        continue;
      }
      map.set(v, (map.get(v) || 0) + 1);
    }
    const data = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    return { data, excluded };
  };

  const assetClassDist = useMemo(() => countBy(state.strategies.map((s) => s.assetClass)), [state.strategies]);
  const categoryDist = useMemo(() => countBy(state.strategies.map((s) => s.category)), [state.strategies]);
  const activePassiveDist = useMemo(() => countBy(state.strategies.map((s) => s.activePassive)), [state.strategies]);
  const domicileDist = useMemo(() => countBy(state.strategies.map((s) => s.domicile)), [state.strategies]);
  const currencyDist = useMemo(() => countBy(state.shareClasses.map((c) => c.shareClassCurrency)), [state.shareClasses]);

  const navCoverageDist = useMemo(() => {
    let none = 0;
    let short = 0;
    let medium = 0;
    let long = 0;
    for (const c of state.shareClasses) {
      const cnt = c.navObservationCount || 0;
      if (cnt === 0) none++;
      else if (cnt < 250) short++;
      else if (cnt < 750) medium++;
      else long++;
    }
    const data = [
      { name: '0 obs', value: none },
      { name: '1–249 obs', value: short },
      { name: '250–749 obs', value: medium },
      { name: '750+ obs', value: long },
    ].filter((d) => d.value > 0);
    return { data, included: state.shareClasses.length - none, excluded: none };
  }, [state.shareClasses]);

  const ageDist = useMemo(() => {
    let missing = 0;
    let u3 = 0;
    let b3to5 = 0;
    let p5 = 0;
    for (const s of state.strategies) {
      const age = computeFundAgeYears(s.inceptionDate);
      if (age === null) missing++;
      else if (age < 3) u3++;
      else if (age < 5) b3to5++;
      else p5++;
    }
    return {
      data: [
        { name: '<3 yrs', value: u3 },
        { name: '3–5 yrs', value: b3to5 },
        { name: '5+ yrs', value: p5 },
      ].filter((d) => d.value > 0),
      included: state.strategies.length - missing,
      excluded: missing,
    };
  }, [state.strategies]);

  const expenseDist = useMemo(() => {
    let missing = 0;
    let low = 0;
    let mid = 0;
    let high = 0;
    for (const c of state.shareClasses) {
      if (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined) {
        missing++;
      } else if (c.ongoingChargesPct < 0.5) low++;
      else if (c.ongoingChargesPct <= 1.0) mid++;
      else high++;
    }
    return {
      data: [
        { name: '<0.50%', value: low },
        { name: '0.50–1.00%', value: mid },
        { name: '>1.00%', value: high },
      ].filter((d) => d.value > 0),
      included: state.shareClasses.length - missing,
      excluded: missing,
    };
  }, [state.shareClasses]);

  const completenessByCat = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const s of state.strategies) {
      const comp = computeStrategyCompleteness(s, state.shareClasses, state.documents).pct;
      const cur = map.get(s.category) || { sum: 0, count: 0 };
      cur.sum += comp;
      cur.count += 1;
      map.set(s.category, cur);
    }
    return Array.from(map.entries()).map(([name, v]) => ({
      name,
      value: Math.round(v.sum / v.count),
    }));
  }, [state.strategies, state.shareClasses, state.documents]);

  const kpis: Array<{
    label: string;
    value: number;
    onClick: () => void;
    tone?: string;
  }> = [
    { label: 'Investment Strategies', value: metrics.totalStrategies, onClick: () => onOpenFilteredUniverse({ quickPreset: 'all' }) },
    { label: 'Fund Share Classes', value: metrics.totalShareClasses, onClick: () => onOpenFilteredUniverse({ quickPreset: 'all' }) },
    { label: 'Active Funds', value: metrics.activeFunds, onClick: () => onOpenFilteredUniverse({ quickPreset: 'active' }) },
    { label: 'Inactive / Closed Funds', value: metrics.inactiveOrClosedFunds, onClick: () => onOpenFilteredUniverse({ quickPreset: 'inactive' }) },
    { label: 'Verified Historical NAV', value: metrics.fundsWithVerifiedNav, onClick: () => onOpenFilteredUniverse({ quickPreset: 'verified_nav' }) },
    { label: 'Verified Factsheets', value: metrics.fundsWithVerifiedFactsheets, onClick: () => onOpenFilteredUniverse({ quickPreset: 'verified_factsheet' }) },
    { label: 'Complete Expense Info', value: metrics.fundsWithCompleteExpenses, onClick: () => onOpenFilteredUniverse({ quickPreset: 'complete_expense' }) },
    { label: 'Missing Information', value: metrics.fundsWithMissingInfo, onClick: () => onOpenFilteredUniverse({ quickPreset: 'missing_info' }), tone: metrics.fundsWithMissingInfo > 0 ? 'text-amber-700 dark:text-amber-400' : '' },
    { label: 'Investment Categories', value: metrics.availableCategories, onClick: () => onOpenFilteredUniverse({ quickPreset: 'all' }) },
    { label: 'Active Mandates', value: metrics.activeMandates, onClick: onGoMandates },
    { label: 'Research Collections', value: metrics.collectionsCount, onClick: onGoCollections },
    { label: 'DQ Findings (Reconciled)', value: audit.summary.totalFindings, onClick: onGoDataQuality, tone: audit.summary.totalFindings > 0 ? 'text-[#9A3412] dark:text-[#EA580C]' : '' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
                FinSight Research Workspace
              </span>
              <PersistenceBadge status={persistenceStatus} backend={persistenceBackend} />
              {isDemoMode && (
                <span className="border border-[#9A3412] bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#9A3412] dark:text-[#FDBA74]">
                  Research in Preparation · Public Educational Showcase
                </span>
              )}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none">
              Investment Research Overview
            </h1>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E] tabular-nums">
              Reporting: <strong className="text-[#1C1D1F] dark:text-[#F3EFE6]">{state.preferences.defaultCurrency}</strong> · Latest NAV: {dates.latestNavDate || 'N/A'} · Latest FX: {dates.latestFxDate || 'N/A'} · Last Sync: {dates.lastSuccessfulSyncDate || 'Never'} · Audit: {audit.summary.criticalErrors} Err / {audit.summary.warnings} Warn / {audit.summary.informationalNotices + audit.summary.methodologicalLimitations + audit.summary.unverifiedClassifications} Notes ({audit.summary.totalFindings} total)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onRefreshResearch} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 bg-white dark:bg-[#1C1D20] px-3 py-2 font-mono text-[10px] uppercase tracking-wider hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
              Refresh
            </button>
            <button type="button" onClick={onOpenImport} className="border border-[#1C1D1F] dark:border-[#F3EFE6] bg-white dark:bg-[#1C1D20] px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider hover:bg-[#1C1D1F] hover:text-white">
              Import Data
            </button>
            <button type="button" onClick={onOpenAmfiAdd} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:bg-[#0B3A63]">
              Add Fund (AMFI Live)
            </button>
            <button type="button" onClick={onGoMandates} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3 py-2 font-mono text-[10px] uppercase tracking-wider">
              Mandates
            </button>
            <button type="button" onClick={onGoCollections} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3 py-2 font-mono text-[10px] uppercase tracking-wider">
              Collections
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onOpenFilteredUniverse({ search: searchText, quickPreset: 'all' });
          }}
          className="flex gap-2 max-w-xl"
        >
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search instruments by fund name, AMC, ISIN, ticker, or AMFI code..."
            aria-label="Global instrument search"
            className="flex-1 rounded-none border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-3 py-2 text-xs"
          />
          <button type="submit" className="border border-[#1C1D1F] dark:border-[#F3EFE6] bg-[#1C1D1F] dark:bg-[#F3EFE6] px-4 py-2 font-mono text-[10px] font-bold uppercase text-[#F7F5F0] dark:text-[#141416]">
            Search Universe
          </button>
        </form>
      </div>

      {/* 12 Clickable Summary Metrics */}
      <section aria-label="Research summary metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3 text-left hover:border-[#0F4C81] dark:hover:border-sky-400 transition-colors"
          >
            <p className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#5A5D64] dark:text-[#A8A29E] leading-tight">
              {kpi.label}
            </p>
            <p className={`mt-2 font-serif text-3xl font-bold tabular-nums leading-none ${kpi.tone || 'text-[#1C1D1F] dark:text-[#F3EFE6]'}`}>
              {kpi.value}
            </p>
          </button>
        ))}
      </section>

      {/* Empty state if no strategies yet */}
      {state.strategies.length === 0 ? (
        <section className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-6 sm:p-8 space-y-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#0F4C81] dark:text-sky-400">
            Zero Fabricated Data Policy Active
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold">
            No investment strategies in this universe yet
          </h2>
          <p className="text-sm text-[#5A5D64] dark:text-[#A8A29E] max-w-2xl">
            FinSight never pre-populates fake fund returns, NAVs, ISINs, or expense ratios. Retrieve genuine live Indian mutual funds via <strong>AMFI / api.mfapi.in</strong>, import an official <strong>XLSX / CSV / JSON</strong> dataset, or review the flagship mandate <strong>India Equity Fund Selection for UK Investors</strong> (GBP reporting currency).
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button type="button" onClick={onOpenAmfiAdd} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[11px] font-bold uppercase text-white hover:bg-[#0B3A63]">
              Retrieve Live Fund from AMFI
            </button>
            <button type="button" onClick={onOpenImport} className="border border-[#1C1D1F] dark:border-[#F3EFE6] px-4 py-2 font-mono text-[11px] font-bold uppercase">
              Open 11-Step Import Wizard
            </button>
            <button type="button" onClick={onGoMandates} className="border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/40 px-4 py-2 font-mono text-[11px] uppercase">
              Inspect UK–India Flagship Mandate
            </button>
          </div>
        </section>
      ) : (
        /* Interactive Charts (only rendered when underlying data exists) */
        <section aria-label="Research distribution visualisations" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <DistributionChartCard
            title="Universe by Asset Class"
            subtitle="Level 1 strategy count grouped by asset class"
            data={assetClassDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={state.strategies.length - assetClassDist.excluded}
            excluded={assetClassDist.excluded}
            type="pie"
          />
          <DistributionChartCard
            title="Universe by Investment Category"
            subtitle="Level 1 strategies per category"
            data={categoryDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={state.strategies.length - categoryDist.excluded}
            excluded={categoryDist.excluded}
          />
          <DistributionChartCard
            title="Active vs Passive Distribution"
            subtitle="Strategy management style classification"
            data={activePassiveDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={state.strategies.length - activePassiveDist.excluded}
            excluded={activePassiveDist.excluded}
            type="pie"
          />
          <DistributionChartCard
            title="Distribution by Domicile"
            subtitle="Legal fund domicile country"
            data={domicileDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={state.strategies.length - domicileDist.excluded}
            excluded={domicileDist.excluded}
          />
          <DistributionChartCard
            title="Share Classes by Currency"
            subtitle="Native share-class currency (unconverted)"
            data={currencyDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={state.shareClasses.length - currencyDist.excluded}
            excluded={currencyDist.excluded}
          />
          <DistributionChartCard
            title="Historical NAV Coverage"
            subtitle="Verified daily observation count per share class"
            data={navCoverageDist.data}
            source="AMFI / Imported NAV"
            asOf={asOfDate}
            included={navCoverageDist.included}
            excluded={navCoverageDist.excluded}
          />
          <DistributionChartCard
            title="Expense Ratio (OCF/TER) Distribution"
            subtitle="Excludes missing fees — never counted as 0.00%"
            data={expenseDist.data}
            source="Factsheet / Imported Expenses"
            asOf={asOfDate}
            included={expenseDist.included}
            excluded={expenseDist.excluded}
          />
          <DistributionChartCard
            title="Fund Age Distribution"
            subtitle="Years since verified inception date"
            data={ageDist.data}
            source="Security Master"
            asOf={asOfDate}
            included={ageDist.included}
            excluded={ageDist.excluded}
          />
          <DistributionChartCard
            title="Avg Data Completeness by Category (%)"
            subtitle="Metadata completeness — distinct from investment quality"
            data={completenessByCat}
            source="Research Data Quality Engine"
            asOf={asOfDate}
            included={state.strategies.length}
            excluded={0}
          />
        </section>
      )}
    </div>
  );
};

export default ResearchOverview;

import React, { useMemo, useState } from 'react';
import type {
  FundStrategy,
  ResearchFilterState,
  ResearchWorkspaceState,
  SavedFilterConfig,
  SavedTableLayout,
} from '../../types/research';
import { DEFAULT_RESEARCH_FILTERS } from '../../data/researchSeed';
import {
  ASSET_CLASS_CATEGORIES,
  INVESTMENT_STRUCTURES,
  RESEARCH_CURRENCIES,
  applyUniverseFilters,
  buildSafeCsv,
  computeFundAgeYears,
  computeStrategyCompleteness,
  exportResearchWorkbookXlsx,
  formatAum,
  formatQuoteValue,
  formatResearchPct,
  generateResearchId,
  triggerDownload,
} from '../../utils/researchEngine';
import { EvidenceBadge } from './ResearchBadges';

interface FundUniverseViewProps {
  state: ResearchWorkspaceState;
  filters: ResearchFilterState;
  onChangeFilters: (next: ResearchFilterState) => void;
  onSaveFilterConfig: (cfg: SavedFilterConfig) => void;
  onRenameFilterConfig: (id: string, name: string) => void;
  onSaveTableLayout: (layout: SavedTableLayout) => void;
  onOpenFundDetail: (strategyId: string, shareClassId?: string) => void;
  onOpenAmfiAdd: () => void;
  onOpenManualAdd: () => void;
  onOpenImport: () => void;
  onBulkAddToCollection: (collectionId: string, strategyIds: string[]) => void;
}

const DEFAULT_COLUMNS = [
  'officialName',
  'managementCompany',
  'category',
  'activePassive',
  'shareClassCount',
  'currency',
  'totalAum',
  'ongoingCharges',
  'fundAge',
  'benchmark',
  'navCoverage',
  'dataQuality',
  'researchStatus',
  'updatedAt',
];

const OPTIONAL_COLUMNS = ['isin', 'domicile', 'legalStructure', 'latestNav', 'navDate', 'sourceProvider'];

const ALL_COLUMNS = [...DEFAULT_COLUMNS, ...OPTIONAL_COLUMNS];

const COLUMN_LABELS: Record<string, string> = {
  officialName: 'Fund Name',
  managementCompany: 'AMC / Manager',
  category: 'Category',
  activePassive: 'Active/Passive',
  shareClassCount: 'Share Class',
  currency: 'Currency',
  totalAum: 'Fund AUM',
  ongoingCharges: 'Ongoing Charges',
  fundAge: 'Fund Age',
  benchmark: 'Benchmark',
  navCoverage: 'Hist. Coverage',
  dataQuality: 'Completeness',
  researchStatus: 'Research Status',
  updatedAt: 'Last Updated',
  isin: 'ISIN',
  domicile: 'Domicile',
  legalStructure: 'Structure',
  latestNav: 'Latest NAV',
  navDate: 'NAV Date',
  sourceProvider: 'Source',
};

const FundUniverseView: React.FC<FundUniverseViewProps> = ({
  state,
  filters,
  onChangeFilters,
  onSaveFilterConfig,
  onRenameFilterConfig,
  onSaveTableLayout,
  onOpenFundDetail,
  onOpenAmfiAdd,
  onOpenManualAdd,
  onOpenImport,
  onBulkAddToCollection,
}) => {
  const [viewLevel, setViewLevel] = useState<'strategy' | 'shareClass' | 'listing'>(
    state.preferences.defaultViewLevel || 'strategy'
  );
  const [showFilters, setShowFilters] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [visibleCols, setVisibleCols] = useState<string[]>(DEFAULT_COLUMNS);
  const [colOrder, setColOrder] = useState<string[]>(ALL_COLUMNS);
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [sortCol, setSortCol] = useState<string>('officialName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedStrategyIds, setExpandedStrategyIds] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [fullscreen, setFullscreen] = useState(false);
  const [colSearch, setColSearch] = useState<Record<string, string>>({});
  const [saveFilterName, setSaveFilterName] = useState('');
  const [saveLayoutName, setSaveLayoutName] = useState('');
  const [bulkColId, setBulkColId] = useState(state.collections[0]?.collectionId || '');
  const [toast, setToast] = useState<string | null>(null);

  const filtered = useMemo(() => applyUniverseFilters(state, filters), [state, filters]);

  const activeCols = useMemo(
    () => colOrder.filter((c) => visibleCols.includes(c)),
    [colOrder, visibleCols]
  );

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const moveColumn = (col: string, dir: -1 | 1) => {
    const idx = colOrder.indexOf(col);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= colOrder.length) return;
    const copy = [...colOrder];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setColOrder(copy);
  };

  const sortedStrategies = useMemo(() => {
    let list = [...filtered.strategies];
    Object.entries(colSearch).forEach(([k, val]) => {
      const q = val.trim().toLowerCase();
      if (!q) return;
      list = list.filter((s) => {
        if (k === 'officialName') return s.officialName.toLowerCase().includes(q);
        if (k === 'managementCompany') return s.managementCompany.toLowerCase().includes(q);
        if (k === 'category') return s.category.toLowerCase().includes(q);
        if (k === 'benchmark') return (s.benchmark || '').toLowerCase().includes(q);
        return true;
      });
    });
    list.sort((a, b) => {
      const scA = state.shareClasses.filter((c) => c.strategyId === a.strategyId);
      const scB = state.shareClasses.filter((c) => c.strategyId === b.strategyId);
      let av: string | number = a.officialName;
      let bv: string | number = b.officialName;
      if (sortCol === 'managementCompany') {
        av = a.managementCompany;
        bv = b.managementCompany;
      } else if (sortCol === 'category') {
        av = a.category;
        bv = b.category;
      } else if (sortCol === 'totalAum') {
        av = a.totalAum ?? -1;
        bv = b.totalAum ?? -1;
      } else if (sortCol === 'ongoingCharges') {
        av = scA[0]?.ongoingChargesPct ?? 999;
        bv = scB[0]?.ongoingChargesPct ?? 999;
      } else if (sortCol === 'dataQuality') {
        av = computeStrategyCompleteness(a, state.shareClasses, state.documents).pct;
        bv = computeStrategyCompleteness(b, state.shareClasses, state.documents).pct;
      }
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [filtered.strategies, colSearch, sortCol, sortDir, state.shareClasses, state.documents]);

  const totalPages = Math.max(1, Math.ceil(sortedStrategies.length / pageSize));
  const pagedStrategies = sortedStrategies.slice((page - 1) * pageSize, page * pageSize);

  const exportCsv = (onlySelected: boolean) => {
    const rowsSource = onlySelected
      ? filtered.strategies.filter((s) => selectedIds.includes(s.strategyId))
      : filtered.strategies;
    const csv = buildSafeCsv(
      ['StrategyID', 'FundName', 'AMC', 'Category', 'ActivePassive', 'ShareClasses', 'Currency', 'AUM', 'OngoingCharges', 'Benchmark', 'Status', 'Source'],
      rowsSource.map((s) => {
        const sc = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
        return [
          s.strategyId,
          s.officialName,
          s.managementCompany,
          s.category,
          s.activePassive,
          sc.length,
          sc[0]?.shareClassCurrency || 'N/A',
          s.totalAum ?? 'N/A',
          formatResearchPct(sc[0]?.ongoingChargesPct),
          s.benchmark || 'N/A',
          s.fundStatus,
          s.sourceProvider,
        ];
      })
    );
    triggerDownload(csv, `finsight_fund_universe_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
    notify(`Exported ${rowsSource.length} strategy row(s) to CSV.`);
  };

  const exportXlsx = () => {
    const bytes = exportResearchWorkbookXlsx({
      strategies: filtered.strategies,
      shareClasses: filtered.shareClasses,
      listings: filtered.listings,
    });
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerDownload(
      ab,
      `finsight_security_master_${new Date().toISOString().split('T')[0]}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    notify('Exported 3-level Security Master workbook (.xlsx).');
  };

  const copySelected = async () => {
    const rowsSource =
      selectedIds.length > 0
        ? filtered.strategies.filter((s) => selectedIds.includes(s.strategyId))
        : filtered.strategies;
    const text = rowsSource.map((s) => `${s.officialName}\t${s.managementCompany}\t${s.category}\t${s.sourceProvider}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify(`Copied ${rowsSource.length} row(s) to clipboard.`);
    } catch {
      notify('Clipboard unavailable in this browser context.');
    }
  };

  const shareFilterJson = async () => {
    const json = JSON.stringify(filters, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      notify('Non-sensitive filter JSON copied to clipboard.');
    } catch {
      triggerDownload(json, 'finsight_research_filter.json', 'application/json');
      notify('Downloaded filter configuration JSON.');
    }
  };

  const renderStrategyCell = (s: FundStrategy, col: string) => {
    const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
    const primary = scList[0];
    const comp = computeStrategyCompleteness(s, state.shareClasses, state.documents);
    const age = computeFundAgeYears(s.inceptionDate);

    switch (col) {
      case 'officialName':
        return (
          <div className="flex items-center gap-1.5 min-w-[230px]">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedStrategyIds((prev) => ({
                  ...prev,
                  [s.strategyId]: !prev[s.strategyId],
                }));
              }}
              aria-expanded={Boolean(expandedStrategyIds[s.strategyId])}
              aria-label={`Toggle share classes for ${s.officialName}`}
              className="shrink-0 font-mono text-[11px] px-1.5 py-0.5 border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 hover:bg-[#EFECE5] dark:hover:bg-[#232428]"
            >
              {expandedStrategyIds[s.strategyId] ? '−' : '+'}
            </button>
            <button
              type="button"
              onClick={() => onOpenFundDetail(s.strategyId, primary?.shareClassId)}
              className="flex-1 text-left font-semibold text-[#0F4C81] dark:text-sky-400 hover:underline truncate"
            >
              {s.officialName}
            </button>
            <button
              type="button"
              onClick={() => onOpenFundDetail(s.strategyId, primary?.shareClassId)}
              className="shrink-0 border border-[#0F4C81]/50 text-[#0F4C81] dark:text-sky-400 px-1.5 py-0.5 font-mono text-[9.5px] uppercase hover:bg-[#0F4C81] hover:text-white transition-colors"
            >
              View Fund
            </button>
          </div>
        );
      case 'managementCompany':
        return <span className="truncate block max-w-[160px]">{s.managementCompany}</span>;
      case 'category':
        return <span className="whitespace-nowrap">{s.category}</span>;
      case 'activePassive':
        return <span className="font-mono text-[10px] uppercase">{s.activePassive}</span>;
      case 'shareClassCount':
        return <span className="font-mono tabular-nums">{scList.length} class{scList.length === 1 ? '' : 'es'}</span>;
      case 'currency':
        return <span className="font-mono">{primary?.shareClassCurrency || s.aumCurrency || 'N/A'}</span>;
      case 'totalAum':
        return <span className="font-mono tabular-nums">{formatAum(s.totalAum, s.aumCurrency)}</span>;
      case 'ongoingCharges':
        return (
          <span className="font-mono tabular-nums">
            {primary?.ongoingChargesPct !== null && primary?.ongoingChargesPct !== undefined
              ? formatResearchPct(primary.ongoingChargesPct)
              : 'N/A'}
          </span>
        );
      case 'fundAge':
        return <span className="font-mono tabular-nums">{age !== null ? `${age}y` : 'N/A'}</span>;
      case 'benchmark':
        return <span className="truncate block max-w-[150px]">{s.benchmark || 'N/A'}</span>;
      case 'navCoverage': {
        const obs = scList.reduce((acc, c) => Math.max(acc, c.navObservationCount || 0), 0);
        return <span className="font-mono tabular-nums">{obs > 0 ? `${obs} obs` : 'N/A'}</span>;
      }
      case 'dataQuality':
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
            <span>{comp.pct}%</span>
            <EvidenceBadge status={s.verificationStatus} compact />
          </span>
        );
      case 'researchStatus':
        return <span className="font-mono text-[10px] uppercase">{s.researchStatus}</span>;
      case 'updatedAt':
        return <span className="font-mono text-[10px] tabular-nums">{s.updatedAt.split('T')[0]}</span>;
      case 'isin':
        return <span className="font-mono text-[10px]">{primary?.isin || 'N/A'}</span>;
      case 'domicile':
        return <span>{s.domicile || 'N/A'}</span>;
      case 'legalStructure':
        return <span>{s.legalStructure}</span>;
      case 'latestNav':
        return <span className="font-mono tabular-nums">{formatQuoteValue(primary?.latestNav, primary?.navCurrency, 2)}</span>;
      case 'navDate':
        return <span className="font-mono text-[10px] tabular-nums">{primary?.navDate || 'N/A'}</span>;
      case 'sourceProvider':
        return <span className="truncate block max-w-[140px]">{s.sourceProvider}</span>;
      default:
        return 'N/A';
    }
  };

  const activeFilterCount = Object.entries(filters).filter(
    ([k, v]) => k !== 'quickPreset' && Boolean(v)
  ).length + (filters.quickPreset && filters.quickPreset !== 'all' ? 1 : 0);

  return (
    <div className={fullscreen ? 'fixed inset-0 z-50 bg-[#F7F5F0] dark:bg-[#141416] p-4 overflow-auto space-y-4' : 'space-y-4'}>
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Security Master // Fund Discovery
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Fund Universe</h1>
          <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E] tabular-nums">
            View: <strong>{viewLevel === 'strategy' ? 'Strategy-Level' : viewLevel === 'shareClass' ? 'Share-Class-Level' : 'Exchange-Listing-Level'}</strong> · Strategies: {filtered.strategies.length}/{filtered.originalStrategies} · Share Classes: {filtered.shareClasses.length}/{filtered.originalShareClasses} · Excluded: {filtered.excludedCount} · Insufficient Data: {filtered.insufficientDataCount}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenAmfiAdd} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-white hover:bg-[#0B3A63]">
            + AMFI Live Search
          </button>
          <button type="button" onClick={onOpenManualAdd} className="border border-[#1C1D1F] dark:border-[#F3EFE6] px-3 py-1.5 font-mono text-[10px] uppercase bg-white dark:bg-[#1C1D20]">
            + Manual Entry
          </button>
          <button type="button" onClick={onOpenImport} className="border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/40 px-3 py-1.5 font-mono text-[10px] uppercase bg-white dark:bg-[#1C1D20]">
            Import XLSX/CSV
          </button>
        </div>
      </div>

      {toast && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {toast}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Security Master level" className="inline-flex border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35">
            {(
              [
                ['strategy', 'Strategies'],
                ['shareClass', 'Share Classes'],
                ['listing', 'Exchange Listings'],
              ] as const
            ).map(([lvl, label]) => (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={viewLevel === lvl}
                onClick={() => setViewLevel(lvl)}
                className={`px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase ${
                  viewLevel === lvl
                    ? 'bg-[#0F4C81] text-white'
                    : 'text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={filters.search}
            onChange={(e) => {
              onChangeFilters({ ...filters, search: e.target.value });
              setPage(1);
            }}
            placeholder="Search name, AMC, ISIN, AMFI, ticker..."
            aria-label="Search fund universe"
            className="w-full sm:w-72 border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5 text-xs"
          />

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`border px-2.5 py-1.5 font-mono text-[10px] uppercase font-bold ${
              showFilters || activeFilterCount > 0
                ? 'border-[#0F4C81] text-[#0F4C81] dark:border-sky-400 dark:text-sky-300'
                : 'border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30'
            }`}
          >
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>

          <button
            type="button"
            onClick={() => setShowColumns((v) => !v)}
            className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2.5 py-1.5 font-mono text-[10px] uppercase"
          >
            Columns
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase">
          <button type="button" onClick={() => exportCsv(false)} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2 py-1.5">CSV</button>
          <button type="button" onClick={exportXlsx} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2 py-1.5">XLSX</button>
          <button type="button" onClick={() => void copySelected()} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2 py-1.5">Copy</button>
          <button type="button" onClick={() => setFullscreen((v) => !v)} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2 py-1.5">
            {fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Bulk actions bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-[#0F4C81] bg-sky-50 dark:bg-sky-950/35 px-3 py-2 text-xs">
          <span className="font-mono font-bold uppercase text-[#0F4C81] dark:text-sky-300">
            {selectedIds.length} selected
          </span>
          <select
            value={bulkColId}
            onChange={(e) => setBulkColId(e.target.value)}
            aria-label="Target research collection"
            className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2 py-1 text-xs"
          >
            {state.collections.map((c) => <option key={c.collectionId} value={c.collectionId}>{c.name}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!bulkColId) return;
              onBulkAddToCollection(bulkColId, selectedIds);
              notify(`Added ${selectedIds.length} fund(s) to collection.`);
              setSelectedIds([]);
            }}
            className="border border-[#0F4C81] bg-[#0F4C81] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-white"
          >
            Add to Collection
          </button>
          <button type="button" onClick={() => exportCsv(true)} className="border border-[#1C1D1F]/30 px-2.5 py-1 font-mono text-[10px] uppercase bg-white dark:bg-[#1C1D20]">
            Export Selected CSV
          </button>
          <button type="button" onClick={() => setSelectedIds([])} className="ml-auto font-mono text-[10px] uppercase underline">
            Clear Selection
          </button>
        </div>
      )}

      {/* Basic Discovery Filters Panel */}
      {showFilters && (
        <div className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1D1F]/15 pb-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
              Basic Discovery Filters (missing values never treated as 0)
            </p>
            <div className="flex flex-wrap gap-2 font-mono text-[10px] uppercase">
              <button type="button" onClick={() => void shareFilterJson()} className="border border-[#1C1D1F]/30 px-2 py-1">Share JSON</button>
              <button type="button" onClick={() => onChangeFilters({ ...DEFAULT_RESEARCH_FILTERS })} className="border border-[#9A3412] text-[#9A3412] px-2 py-1">Reset All</button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <select value={filters.assetClass} onChange={(e) => onChangeFilters({ ...filters, assetClass: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">All Asset Classes</option>
              {Object.keys(ASSET_CLASS_CATEGORIES).map((ac) => <option key={ac} value={ac}>{ac}</option>)}
            </select>
            <select value={filters.category} onChange={(e) => onChangeFilters({ ...filters, category: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">All Categories</option>
              {Object.values(ASSET_CLASS_CATEGORIES).flat().map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filters.activePassive} onChange={(e) => onChangeFilters({ ...filters, activePassive: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">Active / Passive</option>
              <option value="Active">Active</option>
              <option value="Passive">Passive</option>
            </select>
            <select value={filters.currency} onChange={(e) => onChangeFilters({ ...filters, currency: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">All Currencies</option>
              {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filters.legalStructure} onChange={(e) => onChangeFilters({ ...filters, legalStructure: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">All Structures</option>
              {INVESTMENT_STRUCTURES.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <select value={filters.hedgingStatus} onChange={(e) => onChangeFilters({ ...filters, hedgingStatus: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">Hedging Status</option>
              <option value="Unhedged">Unhedged</option>
              <option value="Currency Hedged">Currency Hedged</option>
              <option value="Unknown">Unknown</option>
            </select>
            <select value={filters.fundStatus} onChange={(e) => onChangeFilters({ ...filters, fundStatus: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">Fund Status</option>
              <option value="Active">Active</option>
              <option value="Closed">Closed</option>
              <option value="Merged">Merged</option>
            </select>
            <select value={filters.collectionId} onChange={(e) => onChangeFilters({ ...filters, collectionId: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">All Collections</option>
              {state.collections.map((c) => <option key={c.collectionId} value={c.collectionId}>{c.name}</option>)}
            </select>
            <input placeholder="Min OCF %" value={filters.minOngoingCharges} onChange={(e) => onChangeFilters({ ...filters, minOngoingCharges: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input placeholder="Max OCF %" value={filters.maxOngoingCharges} onChange={(e) => onChangeFilters({ ...filters, maxOngoingCharges: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input placeholder="Min Age (yrs)" value={filters.minAgeYears} onChange={(e) => onChangeFilters({ ...filters, minAgeYears: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input placeholder="Min NAV obs" value={filters.minNavObservations} onChange={(e) => onChangeFilters({ ...filters, minNavObservations: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input placeholder="Domicile" value={filters.domicile} onChange={(e) => onChangeFilters({ ...filters, domicile: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input placeholder="AMC / Manager" value={filters.managementCompany} onChange={(e) => onChangeFilters({ ...filters, managementCompany: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <select value={filters.factsheetAvailable} onChange={(e) => onChangeFilters({ ...filters, factsheetAvailable: e.target.value })} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">Factsheet Any</option>
              <option value="yes">Has Factsheet</option>
              <option value="no">Missing Factsheet</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1C1D1F]/10">
            <input
              placeholder="Save filter name..."
              value={saveFilterName}
              onChange={(e) => setSaveFilterName(e.target.value)}
              className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1"
            />
            <button
              type="button"
              onClick={() => {
                if (!saveFilterName.trim()) return;
                onSaveFilterConfig({
                  id: generateResearchId('flt'),
                  name: saveFilterName.trim(),
                  filters: { ...filters },
                  createdAt: new Date().toISOString(),
                });
                setSaveFilterName('');
                notify('Saved filter configuration.');
              }}
              className="border border-[#0F4C81] text-[#0F4C81] px-2.5 py-1 font-mono text-[10px] uppercase font-bold"
            >
              Save Filter
            </button>
            {state.preferences.savedFilters.map((sf) => (
              <div key={sf.id} className="inline-flex items-center border border-[#1C1D1F]/25 px-2 py-0.5 gap-1.5">
                <button type="button" onClick={() => onChangeFilters(sf.filters)} className="font-mono text-[10px] hover:underline">
                  {sf.name}
                </button>
                <button
                  type="button"
                  title="Rename filter"
                  onClick={() => {
                    const nextName = `${sf.name} (Updated)`;
                    onRenameFilterConfig(sf.id, nextName);
                  }}
                  className="text-[9px] text-[#5A5D64]"
                >
                  ✎
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Column Visibility & Reorder Panel */}
      {showColumns && (
        <div className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-bold uppercase">Columns, Order &amp; Saved Table Layout</p>
            <button
              type="button"
              onClick={() => {
                setVisibleCols(DEFAULT_COLUMNS);
                setColOrder(ALL_COLUMNS);
                setColWidths({});
                notify('Reset table layout to defaults.');
              }}
              className="border border-[#1C1D1F]/30 px-2 py-1 font-mono text-[10px] uppercase"
            >
              Reset Layout
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {colOrder.map((col) => (
              <div key={col} className="flex items-center justify-between border border-[#1C1D1F]/15 px-2 py-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleCols.includes(col)}
                    onChange={(e) => {
                      if (col === 'officialName') return;
                      setVisibleCols((prev) =>
                        e.target.checked ? [...prev, col] : prev.filter((c) => c !== col)
                      );
                    }}
                  />
                  <span>{COLUMN_LABELS[col]}</span>
                </label>
                <span className="flex gap-0.5 font-mono text-[10px]">
                  <button type="button" onClick={() => moveColumn(col, -1)} aria-label={`Move ${col} left`}>‹</button>
                  <button type="button" onClick={() => moveColumn(col, 1)} aria-label={`Move ${col} right`}>›</button>
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1C1D1F]/10">
            <input
              placeholder="Layout name..."
              value={saveLayoutName}
              onChange={(e) => setSaveLayoutName(e.target.value)}
              className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1"
            />
            <button
              type="button"
              onClick={() => {
                if (!saveLayoutName.trim()) return;
                onSaveTableLayout({
                  id: generateResearchId('lyt'),
                  name: saveLayoutName.trim(),
                  visibleColumns: visibleCols,
                  columnOrder: colOrder,
                  columnWidths: colWidths,
                  createdAt: new Date().toISOString(),
                });
                setSaveLayoutName('');
                notify('Saved table layout.');
              }}
              className="border border-[#0F4C81] text-[#0F4C81] px-2.5 py-1 font-mono text-[10px] font-bold uppercase"
            >
              Save Layout
            </button>
            {state.preferences.savedTableLayouts.map((ly) => (
              <button
                key={ly.id}
                type="button"
                onClick={() => {
                  setVisibleCols(ly.visibleColumns);
                  setColOrder(ly.columnOrder);
                  setColWidths(ly.columnWidths);
                }}
                className="border border-[#1C1D1F]/25 px-2 py-0.5 font-mono text-[10px]"
              >
                {ly.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Responsive Mobile Card Layout (prevents clipped horizontal tables at 360–767px) */}
      {viewLevel === 'strategy' && (
        <div className="md:hidden space-y-2.5">
          {pagedStrategies.length === 0 ? (
            <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-4 py-8 text-center text-xs text-[#5A5D64]">
              No strategies match the current view. Use <strong>+ AMFI Live Search</strong> or <strong>Import XLSX/CSV</strong>.
            </div>
          ) : (
            pagedStrategies.map((s) => {
              const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
              const primary = scList[0];
              const comp = computeStrategyCompleteness(s, state.shareClasses, state.documents);
              return (
                <article
                  key={s.strategyId}
                  className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-serif text-base font-bold leading-snug text-[#1C1D1F] dark:text-[#F3EFE6]">
                        {s.officialName}
                      </p>
                      <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
                        {s.managementCompany} · {s.category}
                      </p>
                    </div>
                    <EvidenceBadge status={s.verificationStatus} compact />
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[10.5px] tabular-nums border-t border-[#1C1D1F]/10 pt-2">
                    <div>
                      <span className="text-[#5A5D64]">Classes:</span> {scList.length}
                    </div>
                    <div>
                      <span className="text-[#5A5D64]">Style:</span> {s.activePassive}
                    </div>
                    <div>
                      <span className="text-[#5A5D64]">NAV:</span> {formatQuoteValue(primary?.latestNav, primary?.navCurrency, 2)}
                    </div>
                    <div>
                      <span className="text-[#5A5D64]">OCF:</span> {formatResearchPct(primary?.ongoingChargesPct)}
                    </div>
                    <div>
                      <span className="text-[#5A5D64]">Obs:</span> {primary?.navObservationCount || 0}
                    </div>
                    <div>
                      <span className="text-[#5A5D64]">Complete:</span> {comp.pct}%
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenFundDetail(s.strategyId, primary?.shareClassId)}
                      className="flex-1 border border-[#0F4C81] bg-[#0F4C81] py-1.5 font-mono text-[10px] font-bold uppercase text-white"
                    >
                      View Fund
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStrategyIds((prev) => ({
                          ...prev,
                          [s.strategyId]: !prev[s.strategyId],
                        }))
                      }
                      aria-expanded={Boolean(expandedStrategyIds[s.strategyId])}
                      className="border border-[#1C1D1F]/30 px-2.5 py-1.5 font-mono text-[10px] uppercase"
                    >
                      {expandedStrategyIds[s.strategyId] ? 'Hide Classes' : `Classes (${scList.length})`}
                    </button>
                  </div>
                  {expandedStrategyIds[s.strategyId] && (
                    <div className="border-t border-[#1C1D1F]/10 pt-2 space-y-1.5 font-mono text-[10.5px]">
                      {scList.map((sc) => (
                        <button
                          key={sc.shareClassId}
                          type="button"
                          onClick={() => onOpenFundDetail(s.strategyId, sc.shareClassId)}
                          className="w-full text-left border border-[#1C1D1F]/15 p-2 flex justify-between items-center gap-2"
                        >
                          <span className="font-sans truncate">{sc.shareClassName}</span>
                          <span className="shrink-0">{formatQuoteValue(sc.latestNav, sc.navCurrency, 2)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Table by View Level (bounded scroll container prevents sticky header overlapping Row 1) */}
      <div
        className={`relative border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] max-h-[68vh] min-h-[260px] overflow-auto ${
          viewLevel === 'strategy' ? 'hidden md:block' : 'block'
        }`}
      >
        {viewLevel === 'strategy' && (
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-[#EFECE5] dark:bg-[#232428] border-b-2 border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30">
              <tr>
                <th className="sticky left-0 top-0 z-30 w-9 min-w-[36px] bg-[#EFECE5] dark:bg-[#232428] px-2 py-2.5 text-left border-b border-[#1C1D1F]/20">
                  <input
                    type="checkbox"
                    aria-label="Select all strategies"
                    checked={pagedStrategies.length > 0 && pagedStrategies.every((s) => selectedIds.includes(s.strategyId))}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? pagedStrategies.map((s) => s.strategyId) : [])
                    }
                  />
                </th>
                {activeCols.map((col, idx) => (
                  <th
                    key={col}
                    style={{ width: colWidths[col] ? `${colWidths[col]}px` : undefined }}
                    className={`px-2.5 py-2.5 text-left font-mono text-[10px] font-bold uppercase tracking-[0.06em] whitespace-nowrap align-top border-b border-[#1C1D1F]/20 ${
                      idx === 0
                        ? 'sticky left-9 top-0 z-30 bg-[#EFECE5] dark:bg-[#232428] border-r border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20'
                        : 'bg-[#EFECE5] dark:bg-[#232428]'
                    }`}
                  >
                    <button type="button" onClick={() => toggleSort(col)} className="flex items-center gap-1 hover:text-[#0F4C81]">
                      {COLUMN_LABELS[col]}
                      {sortCol === col && <span>{sortDir === 'asc' ? '▲' : '▼'}</span>}
                    </button>
                    {['officialName', 'managementCompany', 'category', 'benchmark'].includes(col) && (
                      <input
                        placeholder="filter..."
                        aria-label={`Filter by ${COLUMN_LABELS[col]}`}
                        value={colSearch[col] || ''}
                        onChange={(e) => setColSearch((p) => ({ ...p, [col]: e.target.value }))}
                        className="mt-1 w-full font-sans font-normal normal-case text-[10px] border border-[#1C1D1F]/20 bg-white dark:bg-[#141416] px-1 py-0.5"
                      />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-[#F3EFE6]/10">
              {pagedStrategies.length === 0 ? (
                <tr>
                  <td colSpan={activeCols.length + 1} className="px-4 py-12 text-center text-[#5A5D64] dark:text-[#A8A29E]">
                    No strategies match the current view. Use <strong>+ AMFI Live Search</strong> or <strong>Import XLSX/CSV</strong> to populate genuine financial instruments.
                  </td>
                </tr>
              ) : (
                pagedStrategies.map((s) => {
                  const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
                  const primarySc = scList[0];
                  return (
                    <React.Fragment key={s.strategyId}>
                      <tr
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && e.target === e.currentTarget) {
                            onOpenFundDetail(s.strategyId, primarySc?.shareClassId);
                          }
                        }}
                        className="hover:bg-[#F7F5F0]/80 dark:hover:bg-[#232428]/60 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0F4C81]"
                      >
                        <td className="sticky left-0 z-10 w-9 min-w-[36px] bg-white dark:bg-[#1C1D20] px-2 py-2.5 align-middle">
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.officialName}`}
                            checked={selectedIds.includes(s.strategyId)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, s.strategyId] : prev.filter((id) => id !== s.strategyId)
                              )
                            }
                          />
                        </td>
                        {activeCols.map((col, idx) => (
                          <td
                            key={col}
                            className={`px-2.5 align-middle ${state.preferences.tableDensity === 'compact' ? 'py-2' : 'py-3'} ${
                              idx === 0
                                ? 'sticky left-9 z-10 bg-white dark:bg-[#1C1D20] border-r border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15'
                                : ''
                            }`}
                          >
                            {renderStrategyCell(s, col)}
                          </td>
                        ))}
                      </tr>
                      {expandedStrategyIds[s.strategyId] && (
                        <tr className="bg-[#F7F5F0] dark:bg-[#141416]">
                          <td colSpan={activeCols.length + 1} className="px-6 py-3">
                            <p className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#0F4C81] dark:text-sky-400 mb-2">
                              Level 2 Share Classes ({scList.length}) — not double-counted as separate strategies
                            </p>
                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px] font-mono tabular-nums">
                                <thead>
                                  <tr className="border-b border-[#1C1D1F]/15 text-left text-[9.5px] uppercase text-[#5A5D64]">
                                    <th className="py-1 pr-3">Share Class</th>
                                    <th className="py-1 pr-3">Code / ISIN</th>
                                    <th className="py-1 pr-3">Currency / Hedge</th>
                                    <th className="py-1 pr-3">Plan / Dist</th>
                                    <th className="py-1 pr-3">OCF/TER</th>
                                    <th className="py-1 pr-3">Latest NAV</th>
                                    <th className="py-1">Obs</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1C1D1F]/10">
                                  {scList.map((sc) => (
                                    <tr key={sc.shareClassId}>
                                      <td className="py-1.5 pr-3 font-sans">
                                        <button type="button" onClick={() => onOpenFundDetail(s.strategyId, sc.shareClassId)} className="text-[#0F4C81] dark:text-sky-400 hover:underline font-medium">
                                          {sc.shareClassName}
                                        </button>
                                      </td>
                                      <td className="py-1.5 pr-3">{sc.isin || (sc.amfiSchemeCode ? `AMFI:${sc.amfiSchemeCode}` : 'N/A')}</td>
                                      <td className="py-1.5 pr-3">{sc.shareClassCurrency} · {sc.hedgingStatus}</td>
                                      <td className="py-1.5 pr-3">{sc.planType} · {sc.distributionPolicy}</td>
                                      <td className="py-1.5 pr-3">{formatResearchPct(sc.ongoingChargesPct)}</td>
                                      <td className="py-1.5 pr-3">{formatQuoteValue(sc.latestNav, sc.navCurrency, 2)}</td>
                                      <td className="py-1.5">{sc.navObservationCount || 0}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {viewLevel === 'shareClass' && (
          <table className="w-full text-xs border-collapse font-mono tabular-nums">
            <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/25">
              <tr className="text-left text-[10px] uppercase">
                <th className="px-3 py-2">Share Class</th>
                <th className="px-3 py-2">Parent Strategy</th>
                <th className="px-3 py-2">ISIN / AMFI</th>
                <th className="px-3 py-2">Currency</th>
                <th className="px-3 py-2">Hedging</th>
                <th className="px-3 py-2">Plan</th>
                <th className="px-3 py-2">OCF/TER</th>
                <th className="px-3 py-2">Latest NAV</th>
                <th className="px-3 py-2">NAV Date</th>
                <th className="px-3 py-2">Obs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {filtered.shareClasses.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-10 text-center font-sans text-[#5A5D64]">No share classes in universe yet.</td></tr>
              ) : (
                filtered.shareClasses.map((sc) => {
                  const strat = state.strategies.find((s) => s.strategyId === sc.strategyId);
                  return (
                    <tr key={sc.shareClassId} className="hover:bg-[#F7F5F0]/70 dark:hover:bg-[#232428]/50">
                      <td className="px-3 py-2 font-sans">
                        <button type="button" onClick={() => onOpenFundDetail(sc.strategyId, sc.shareClassId)} className="text-[#0F4C81] dark:text-sky-400 font-semibold hover:underline text-left">
                          {sc.shareClassName}
                        </button>
                      </td>
                      <td className="px-3 py-2 font-sans">{strat?.officialName || 'N/A'}</td>
                      <td className="px-3 py-2">{sc.isin || (sc.amfiSchemeCode ? `AMFI:${sc.amfiSchemeCode}` : 'N/A')}</td>
                      <td className="px-3 py-2">{sc.shareClassCurrency}</td>
                      <td className="px-3 py-2 font-sans">{sc.hedgingStatus}</td>
                      <td className="px-3 py-2 font-sans">{sc.planType}</td>
                      <td className="px-3 py-2">{formatResearchPct(sc.ongoingChargesPct)}</td>
                      <td className="px-3 py-2">{formatQuoteValue(sc.latestNav, sc.navCurrency, 2)}</td>
                      <td className="px-3 py-2">{sc.navDate || 'N/A'}</td>
                      <td className="px-3 py-2">{sc.navObservationCount || 0}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {viewLevel === 'listing' && (
          <table className="w-full text-xs border-collapse font-mono tabular-nums">
            <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/25">
              <tr className="text-left text-[10px] uppercase">
                <th className="px-3 py-2">Exchange</th>
                <th className="px-3 py-2">Ticker</th>
                <th className="px-3 py-2">Share Class ID</th>
                <th className="px-3 py-2">Trading Currency</th>
                <th className="px-3 py-2">Quote Unit</th>
                <th className="px-3 py-2">Market Price</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {filtered.listings.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center font-sans text-[#5A5D64]">No exchange listings recorded yet. Add ETF/listed share-class lines via Manual Entry or Template 3 (Exchange Listings).</td></tr>
              ) : (
                filtered.listings.map((lst) => (
                  <tr key={lst.listingId}>
                    <td className="px-3 py-2 font-bold">{lst.exchange}</td>
                    <td className="px-3 py-2">{lst.ticker}</td>
                    <td className="px-3 py-2">{lst.shareClassId}</td>
                    <td className="px-3 py-2">{lst.tradingCurrency}</td>
                    <td className="px-3 py-2">{lst.quoteUnit}</td>
                    <td className="px-3 py-2">{formatQuoteValue(lst.marketPrice, lst.quoteUnit, 2)}</td>
                    <td className="px-3 py-2">{lst.tradingStatus}</td>
                    <td className="px-3 py-2 font-sans">{lst.sourceProvider}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {viewLevel === 'strategy' && sortedStrategies.length > pageSize && (
        <div className="flex items-center justify-between font-mono text-[10px] uppercase">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="border border-[#1C1D1F]/30 px-2.5 py-1 disabled:opacity-40">Prev</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="border border-[#1C1D1F]/30 px-2.5 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FundUniverseView;

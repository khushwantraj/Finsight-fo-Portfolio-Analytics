import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Card from './Card';
import type {
  AuditLogEntry,
  DataProviderRecord,
  Expense,
  ImportedInflationRate,
  Investment,
  PersonalFinanceData,
  ProviderConnectionStatus,
  SupportedCurrency,
  VerifiedMarketState,
  VerifiedPricePoint,
} from '../types';
import { formatCurrency } from '../utils/calculations';
import {
  CSV_TEMPLATES,
  escapeCsvCell,
  parseHoldingsCsv,
  parseHistoricalPricesCsv,
  parseInflationCsv,
} from '../utils/csvImport';
import {
  parseWorkspaceBackupJson,
  type ParsedWorkspaceBackup,
} from '../utils/portfolioAnalytics';
import { fetchAuditLogs } from '../services/marketDataService';
import type { ProviderTelemetry } from '../services/dataQualityService';

interface DataQualityCentreProps {
  providers: DataProviderRecord[];
  data: PersonalFinanceData;
  investments: Investment[];
  expenses: Expense[];
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
  marketState: VerifiedMarketState;
  alphaVantageTelemetry: ProviderTelemetry;
  currency: SupportedCurrency;
  isDemoSandbox: boolean;
  isAuthenticated: boolean;
  isSyncingFx: boolean;
  isSyncingCpi: boolean;
  isRefreshingQuotes: boolean;
  onSyncFx: () => Promise<void>;
  onSyncCpi: () => Promise<void>;
  onRefreshAllQuotes: () => Promise<void>;
  onImportHoldings: (rows: Omit<Investment, 'id'>[]) => void;
  onImportHistoricalPrices: (rows: VerifiedPricePoint[]) => void;
  onImportInflationRates: (rows: ImportedInflationRate[]) => void;
  onClearHistoricalPrices: () => void;
  onClearInflationOverrides: () => void;
  onToggleDemoSandbox: () => void;
  onExportWorkspace?: () => void;
  onRestoreWorkspace?: (backup: ParsedWorkspaceBackup) => void;
}

type ImportMode = 'prices' | 'holdings' | 'inflation';

interface ProvenanceItem {
  id: string;
  label: string;
  valueDisplay: string;
  formula: string;
  source: string;
  observationDate: string;
  limitations: string;
}

const STATUS_STYLE: Record<ProviderConnectionStatus, { label: string; className: string }> = {
  connected: {
    label: 'Connected',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
  },
  user_imported: {
    label: 'User Imported',
    className:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/40',
  },
  static_proxy: {
    label: 'Static Proxy',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
  },
  rate_limited: {
    label: 'Rate Limited',
    className:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40',
  },
  not_configured: {
    label: 'Not Configured / Unsynced',
    className:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  error: {
    label: 'Error',
    className:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40',
  },
};

const DataQualityCentre: React.FC<DataQualityCentreProps> = ({
  providers,
  data,
  investments,
  expenses,
  verifiedPrices,
  importedInflation,
  marketState,
  currency,
  isDemoSandbox,
  isAuthenticated,
  isSyncingFx,
  isSyncingCpi,
  isRefreshingQuotes,
  onSyncFx,
  onSyncCpi,
  onRefreshAllQuotes,
  onImportHoldings,
  onImportHistoricalPrices,
  onImportInflationRates,
  onClearHistoricalPrices,
  onClearInflationOverrides,
  onToggleDemoSandbox,
  onExportWorkspace,
  onRestoreWorkspace,
}) => {
  const [importMode, setImportMode] = useState<ImportMode>('prices');
  const [csvText, setCsvText] = useState('');
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    duplicatesSkipped: number;
    outliersFlagged: number;
    warnings: string[];
    errors: string[];
  } | null>(null);
  const [selectedProvId, setSelectedProvId] = useState<string>('netWorth');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLogsError, setAuditLogsError] = useState<string | null>(null);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [auditFilterText, setAuditFilterText] = useState('');
  const [pendingRestore, setPendingRestore] = useState<ParsedWorkspaceBackup | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const loadAuditLogs = useCallback(async () => {
    setAuditLogsLoading(true);
    const res = await fetchAuditLogs();
    setAuditLogsLoading(false);
    if (res.ok) {
      setAuditLogs(res.logs);
      setAuditLogsError(null);
    } else {
      setAuditLogsError(res.error || 'Failed to fetch audit logs.');
    }
  }, []);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  const provenanceItems: ProvenanceItem[] = useMemo(() => {
    const activePriceSources = Array.from(
      new Set(investments.map((i) => i.priceSource || 'Manual Entry'))
    ).join(', ');
    const realCagr =
      data.investmentCAGR > -100
        ? (((1 + data.investmentCAGR / 100) / (1 + data.personalInflation / 100)) - 1) * 100
        : -100;

    const baseItems: ProvenanceItem[] = [
      {
        id: 'netWorth',
        label: 'Net Worth (Invested)',
        valueDisplay: formatCurrency(data.netWorth, currency, marketState.fxUsdToInr),
        formula: 'Σ (quantity × currentPrice) across all holdings in current workspace',
        source: investments.length > 0 ? activePriceSources || 'Manual Entry' : 'No holdings entered',
        observationDate:
          investments
            .map((i) => i.lastRefreshed || i.purchaseDate)
            .sort()
            .pop() || 'N/A',
        limitations:
          'Reflects user-entered, CSV-imported, or Alpha Vantage equity prices in base INR; unquoted holdings retain manual price until refreshed.',
      },
      {
        id: 'nominalCagr',
        label: 'Portfolio Nominal CAGR',
        valueDisplay: `${data.investmentCAGR.toFixed(2)}%${data.hasShortHoldingPeriodCAGR ? ' (Short Horizon)' : ''}`,
        formula: '(Ending Value / Purchase Cost)^(1 / Capital-Weighted Years Held) - 1',
        source: 'Deterministic Calculation Engine (utils/calculations.ts)',
        observationDate: new Date().toISOString().split('T')[0],
        limitations: data.hasShortHoldingPeriodCAGR
          ? 'At least one holding is <1 year old; annualizing short holding periods amplifies short-term moves.'
          : 'Capital-weighted average holding period approximation; cashflows/dividends require full transaction ledger (Phase 5).',
      },
      {
        id: 'realCagr',
        label: 'Portfolio Real CAGR (Fisher)',
        valueDisplay: `${realCagr.toFixed(2)}%`,
        formula: '((1 + Nominal CAGR) / (1 + Personal Inflation)) - 1',
        source: 'Deterministic Calculation Engine + Personal Inflation Basket',
        observationDate: new Date().toISOString().split('T')[0],
        limitations: 'Accuracy depends on verified category inflation rates and verified holding market prices.',
      },
      {
        id: 'personalInflation',
        label: 'Personal Inflation (YoY)',
        valueDisplay: `${data.personalInflation.toFixed(2)}%`,
        formula: 'Σ (Category Spend / Total Monthly Expenses × Category YoY Inflation %)',
        source:
          importedInflation.length > 0
            ? `User CSV Import (${importedInflation.length} categories) + Static Proxy fallback`
            : 'Static Reference Proxy (2026-04-01 snapshot)',
        observationDate: importedInflation[0]?.observationDate || '2026-04-01',
        limitations:
          'Built-in rates are static estimates, not a live Truflation or MoSPI CPI API. Import official category rates via CSV for verified accuracy.',
      },
      {
        id: 'nationalCpi',
        label: 'Official India CPI Benchmark',
        valueDisplay:
          data.nationalAverageInflation !== null ? `${data.nationalAverageInflation.toFixed(2)}%` : 'Unsynced',
        formula: 'Latest non-null annual % change for India indicator FP.CPI.TOTL.ZG',
        source: data.nationalInflationSource,
        observationDate: marketState.officialCpiYear || 'Unsynced (Static fallback)',
        limitations: 'World Bank FP.CPI.TOTL.ZG reports annual average CPI with ~1 year reporting lag vs monthly MoSPI releases.',
      },
      {
        id: 'fxRate',
        label: 'USD / INR Spot FX Rate',
        valueDisplay:
          marketState.fxUsdToInr !== null ? `₹${marketState.fxUsdToInr.toFixed(4)} / $1` : 'Not Synced',
        formula: 'Display Value (USD) = Base Amount (INR) / ECB Spot Rate',
        source: marketState.fxSource,
        observationDate: marketState.fxObservationDate || 'Not synced',
        limitations:
          'Published once per TARGET business day by ECB (~16:00 CET). When unsynced, USD conversion is disabled rather than guessing a hardcoded FX rate.',
      },
    ];

    const holdingItems: ProvenanceItem[] = investments.map((inv) => ({
      id: `holding-${inv.id}`,
      label: `Holding: ${inv.name}${inv.symbol ? ` (${inv.symbol})` : ''}`,
      valueDisplay: formatCurrency(inv.quantity * inv.currentPrice, currency, marketState.fxUsdToInr),
      formula: `${inv.quantity} units × ₹${inv.currentPrice.toLocaleString('en-IN')} / unit`,
      source: inv.priceSource || 'Manual Entry',
      observationDate: inv.lastRefreshed ? inv.lastRefreshed.split('T')[0] : inv.purchaseDate,
      limitations: inv.symbol?.startsWith('AMFI:')
        ? 'Live daily NAV & historical observations pulled from AMFI India (api.mfapi.in).'
        : inv.symbol
          ? 'Live equity refreshes depend on Alpha Vantage server key & ticker exchange suffix (e.g. .BSE).'
          : 'No ticker/AMFI code attached; price updates via manual edit or CSV import.',
    }));

    return [...baseItems, ...holdingItems];
  }, [investments, data, importedInflation, marketState, currency]);

  const selectedProvenance =
    provenanceItems.find((p) => p.id === selectedProvId) || provenanceItems[0];

  const handleDownloadTemplate = (mode: ImportMode) => {
    const content = CSV_TEMPLATES[mode];
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finsight_${mode}_template.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportWorkbook = () => {
    let csv = 'Section,Date,Symbol,Name,Category_Type,Quantity,Unit_Cost_INR,Current_Price_INR,Total_Value_INR,Source\n';
    expenses.forEach((e) => {
      csv += [
        'Expense',
        escapeCsvCell(e.date),
        '',
        escapeCsvCell(e.name),
        escapeCsvCell(e.category),
        1,
        escapeCsvCell(e.amount),
        escapeCsvCell(e.amount),
        escapeCsvCell(e.amount),
        escapeCsvCell('User Workspace'),
      ].join(',') + '\n';
    });
    investments.forEach((i) => {
      const val = i.quantity * i.currentPrice;
      csv += [
        'Holding',
        escapeCsvCell(i.purchaseDate),
        escapeCsvCell(i.symbol || ''),
        escapeCsvCell(i.name),
        escapeCsvCell(i.type),
        escapeCsvCell(i.quantity),
        escapeCsvCell(i.purchasePrice),
        escapeCsvCell(i.currentPrice),
        escapeCsvCell(val),
        escapeCsvCell(i.priceSource || 'Manual Entry'),
      ].join(',') + '\n';
    });
    verifiedPrices.forEach((p) => {
      csv += [
        'ObservedPrice',
        escapeCsvCell(p.date),
        escapeCsvCell(p.symbol),
        escapeCsvCell(p.symbol),
        escapeCsvCell('Historical Series'),
        1,
        escapeCsvCell(p.closePrice),
        escapeCsvCell(p.closePrice),
        escapeCsvCell(p.closePrice),
        escapeCsvCell(p.source),
      ].join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finsight_verified_dataset_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreError(null);
    setPendingRestore(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setRestoreError('Could not read the selected JSON backup file.');
        return;
      }
      const parsed = parseWorkspaceBackupJson(reader.result);
      if (!parsed.ok) {
        setRestoreError(parsed.error);
        return;
      }
      setPendingRestore(parsed.data);
    };
    reader.onerror = () => setRestoreError('Failed to read backup file.');
    reader.readAsText(file);
  };

  const filteredAuditLogs = useMemo(() => {
    const q = auditFilterText.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((entry) => {
      const hay = `${entry.page} ${entry.action} ${JSON.stringify(entry.details)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [auditLogs, auditFilterText]);

  const handleExportAuditCsv = () => {
    let csv = 'Timestamp,Page,Action,Details\n';
    filteredAuditLogs.forEach((entry) => {
      csv += [
        escapeCsvCell(entry.timestamp),
        escapeCsvCell(entry.page),
        escapeCsvCell(entry.action),
        escapeCsvCell(JSON.stringify(entry.details)),
      ].join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finsight_audit_logs_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleRunImport = () => {
    setImportSummary(null);
    if (!csvText.trim()) {
      setImportSummary({
        imported: 0,
        duplicatesSkipped: 0,
        outliersFlagged: 0,
        warnings: [],
        errors: ['Paste CSV/Excel tab-separated data or upload a .csv/.tsv file first.'],
      });
      return;
    }

    if (importMode === 'holdings') {
      const res = parseHoldingsCsv(csvText);
      if (res.rows.length > 0) {
        onImportHoldings(res.rows);
      }
      setImportSummary({
        imported: res.rows.length,
        duplicatesSkipped: res.duplicatesSkipped,
        outliersFlagged: res.outliersFlagged,
        warnings: res.warnings,
        errors: res.errors,
      });
    } else if (importMode === 'prices') {
      const res = parseHistoricalPricesCsv(csvText);
      if (res.rows.length > 0) {
        onImportHistoricalPrices(res.rows);
      }
      setImportSummary({
        imported: res.rows.length,
        duplicatesSkipped: res.duplicatesSkipped,
        outliersFlagged: res.outliersFlagged,
        warnings: res.warnings,
        errors: res.errors,
      });
    } else {
      const res = parseInflationCsv(csvText);
      if (res.rows.length > 0) {
        onImportInflationRates(res.rows);
      }
      setImportSummary({
        imported: res.rows.length,
        duplicatesSkipped: res.duplicatesSkipped,
        outliersFlagged: res.outliersFlagged,
        warnings: res.warnings,
        errors: res.errors,
      });
    }
  };

  const totalWarnings = providers.reduce((acc, p) => acc + p.warnings.length, 0);
  const totalFailedCalls = providers.reduce((acc, p) => acc + p.failedApiCalls, 0);
  const totalStale = providers.reduce((acc, p) => acc + p.staleRecords, 0);
  const connectedCount = providers.filter(
    (p) => p.status === 'connected' || p.status === 'user_imported'
  ).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Data Quality Centre &amp; Provenance Audit
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Inspect live API health, upload verified CSV/Excel datasets, trace every metric to its source, and keep demo data isolated.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncFx}
            disabled={isSyncingFx}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#111B2E] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-white disabled:opacity-50 transition-colors"
          >
            {isSyncingFx ? 'Syncing ECB FX...' : 'Sync ECB FX (USD/INR)'}
          </button>
          <button
            type="button"
            onClick={onSyncCpi}
            disabled={isSyncingCpi}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#111B2E] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-white disabled:opacity-50 transition-colors"
          >
            {isSyncingCpi ? 'Syncing World Bank CPI...' : 'Sync India CPI (World Bank)'}
          </button>
          <button
            type="button"
            onClick={onRefreshAllQuotes}
            disabled={isRefreshingQuotes || investments.length === 0}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-50 transition-colors"
          >
            {isRefreshingQuotes ? 'Refreshing Quotes...' : 'Refresh Equity & AMFI Quotes'}
          </button>
          <button
            type="button"
            onClick={handleExportWorkbook}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#059669] hover:bg-emerald-700 text-white transition-colors"
          >
            Export Verified CSV
          </button>
          {onExportWorkspace && (
            <button
              type="button"
              onClick={onExportWorkspace}
              disabled={isDemoSandbox}
              title={isDemoSandbox ? 'Exit Demo Sandbox to export real workspace backup' : 'Download full workspace JSON backup'}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#111B2E] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-white disabled:opacity-50 transition-colors"
            >
              Export JSON Backup
            </button>
          )}
          {onRestoreWorkspace && (
            <label
              title={isDemoSandbox ? 'Exit Demo Sandbox to restore a workspace backup' : 'Upload a validated FinSight JSON backup'}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                isDemoSandbox
                  ? 'opacity-50 cursor-not-allowed bg-white dark:bg-[#111B2E] border-slate-200 dark:border-slate-700 text-slate-500'
                  : 'cursor-pointer bg-white dark:bg-[#111B2E] hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-[#2563EB] dark:text-sky-300'
              }`}
            >
              Restore JSON Backup
              <input
                type="file"
                accept=".json,application/json"
                disabled={isDemoSandbox}
                onChange={handleBackupFileSelected}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </div>

      {restoreError && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-500/40 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{restoreError}</span>
          <button
            type="button"
            onClick={() => setRestoreError(null)}
            className="font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingRestore && (
        <Card className="border border-blue-300 bg-blue-50/70 dark:border-blue-500/50 dark:bg-blue-950/30 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Confirm Workspace Backup Restore
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Validated FinSight v1.0 schema:{' '}
                <span className="font-mono font-semibold">{pendingRestore.expenses.length}</span> expenses,{' '}
                <span className="font-mono font-semibold">{pendingRestore.investments.length}</span> holdings,{' '}
                <span className="font-mono font-semibold">{pendingRestore.watchlist.length}</span> watchlist items,{' '}
                <span className="font-mono font-semibold">{pendingRestore.verifiedPrices.length}</span> observed prices, and{' '}
                <span className="font-mono font-semibold">{pendingRestore.importedInflation.length}</span> CPI overrides.
              </p>
              {(pendingRestore.strippedDemoRows > 0 || pendingRestore.strippedRawPan) && (
                <p className="text-xs text-amber-800 dark:text-amber-200 mt-1">
                  Safety filter applied:{' '}
                  {pendingRestore.strippedDemoRows > 0
                    ? `stripped ${pendingRestore.strippedDemoRows} Demo Sandbox row(s)`
                    : ''}
                  {pendingRestore.strippedDemoRows > 0 && pendingRestore.strippedRawPan ? ' and ' : ''}
                  {pendingRestore.strippedRawPan ? 'stripped raw PAN field(s)' : ''}.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1426] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreWorkspace?.(pendingRestore);
                  setPendingRestore(null);
                }}
                className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Apply Restore
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Isolated Demo Sandbox Banner */}
      <Card
        className={`border ${
          isDemoSandbox
            ? 'border-amber-300 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-950/30'
            : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 text-xs font-bold rounded uppercase ${
                  isDemoSandbox
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {isDemoSandbox ? 'Isolated Demo Sandbox Active' : 'Real Workspace Mode'}
              </span>
              {isAuthenticated && (
                <span className="text-xs text-[#059669] dark:text-emerald-300 font-medium">
                  Firestore writes are blocked whenever Sandbox is active.
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
              {isDemoSandbox
                ? 'You are viewing sample portfolio & historical price series from data/demoSandbox.ts. Exiting restores your real workspace untouched.'
                : 'Load an isolated demonstration portfolio (with observed sample prices) without modifying your real portfolio or Firestore records.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleDemoSandbox}
            className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              isDemoSandbox
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border border-slate-700'
            }`}
          >
            {isDemoSandbox ? 'Exit Demo Sandbox' : 'Load Isolated Demo Sandbox'}
          </button>
        </div>
      </Card>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">Active / Imported Providers</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {connectedCount} / {providers.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">Verified Historical Price Rows</p>
          <p className="text-2xl font-bold text-[#2563EB] dark:text-sky-400 mt-1">{verifiedPrices.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">Stale Observations (&gt;30d)</p>
          <p className={`text-2xl font-bold mt-1 ${totalStale > 0 ? 'text-[#D97706] dark:text-amber-400' : 'text-[#059669] dark:text-emerald-400'}`}>
            {totalStale}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">Failed Calls / Active Warnings</p>
          <p className={`text-2xl font-bold mt-1 ${totalFailedCalls > 0 || totalWarnings > 0 ? 'text-[#D97706] dark:text-amber-400' : 'text-[#059669] dark:text-emerald-400'}`}>
            {totalFailedCalls} / {totalWarnings}
          </p>
        </Card>
      </div>

      {/* Connected Providers Matrix */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Connected Financial Data Providers</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Every provider discloses auth, coverage, frequency, rate limits, license terms, fallback &amp; cost
          </span>
        </div>

        <div className="space-y-4">
          {providers.map((p) => {
            const badge = STATUS_STYLE[p.status];
            return (
              <div
                key={p.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white text-base">{p.provider}</h4>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-1 break-all">{p.endpointOrSource}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                    <div>
                      Last Sync:{' '}
                      <span className="text-slate-900 dark:text-white font-semibold">
                        {p.lastSuccessfulSync ? new Date(p.lastSuccessfulSync).toLocaleString() : 'Never'}
                      </span>
                    </div>
                    <div>
                      Instruments: <span className="text-slate-900 dark:text-white">{p.instrumentsAvailable}</span> | Missing:{' '}
                      <span className={p.missingObservations > 0 ? 'text-[#D97706]' : 'text-[#059669]'}>
                        {p.missingObservations}
                      </span>{' '}
                      | Stale:{' '}
                      <span className={p.staleRecords > 0 ? 'text-[#D97706]' : 'text-[#059669]'}>
                        {p.staleRecords}
                      </span>{' '}
                      | Errors:{' '}
                      <span className={p.failedApiCalls > 0 ? 'text-[#DC2626]' : 'text-[#059669]'}>
                        {p.failedApiCalls}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div><span className="text-slate-400 dark:text-slate-500">Auth:</span> {p.authRequirements}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Frequency:</span> {p.dataFrequency}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Coverage:</span> {p.dataCoverage}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">History Window:</span> {p.historicalCoverage}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Rate Limit:</span> {p.rateLimitStatus}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Cost Tier:</span> {p.costTier}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Licensing:</span> {p.licensingLimitations}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Quality Limitations:</span> {p.dataQualityLimitations}</div>
                  <div><span className="text-slate-400 dark:text-slate-500">Fallback Policy:</span> {p.fallbackMechanism}</div>
                </div>

                {p.warnings.length > 0 && (
                  <div className="rounded border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                    {p.warnings.map((w, idx) => (
                      <div key={idx}>Warning: {w}</div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Manual CSV / Excel-Compatible Import Workbench */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Verified CSV / Excel-Compatible Import</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload `.csv` / `.tsv` files or paste rows directly from Excel / AMFI / NSE / broker statements. Validates dates, duplicates, currencies, and 3σ outliers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {verifiedPrices.length > 0 && !isDemoSandbox && (
              <button
                type="button"
                onClick={onClearHistoricalPrices}
                className="px-3 py-1.5 rounded text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-slate-800 dark:hover:bg-red-900/40 dark:text-red-300 dark:border-red-500/30"
              >
                Clear Price History ({verifiedPrices.length})
              </button>
            )}
            {importedInflation.length > 0 && (
              <button
                type="button"
                onClick={onClearInflationOverrides}
                className="px-3 py-1.5 rounded text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-slate-800 dark:hover:bg-red-900/40 dark:text-red-300 dark:border-red-500/30"
              >
                Clear CPI Overrides ({importedInflation.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {(
            [
              { id: 'prices', label: 'Historical Price / NAV Series' },
              { id: 'holdings', label: 'Portfolio Holdings' },
              { id: 'inflation', label: 'Category Inflation (CPI)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setImportMode(tab.id);
                setImportSummary(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                importMode === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-3">
          <button
            type="button"
            onClick={() => handleDownloadTemplate(importMode)}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-white"
          >
            Download CSV Template ({importMode})
          </button>
          <button
            type="button"
            onClick={() => setCsvText(CSV_TEMPLATES[importMode])}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[#2563EB] dark:text-sky-300"
          >
            Load Sample Template into Editor
          </button>
          <label className="cursor-pointer px-3 py-1.5 rounded-md text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-white">
            Upload .CSV / .TSV File
            <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileUpload} className="sr-only" />
          </label>
        </div>

        <textarea
          rows={6}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={CSV_TEMPLATES[importMode]}
          aria-label="CSV or Tab-Separated Import Data"
          className="form-textarea w-full p-3 font-mono text-xs"
        />

        <div className="mt-3 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Supports comma-separated (`.csv`) or tab-separated Excel copy-paste (`.tsv`).
          </span>
          <button
            type="button"
            onClick={handleRunImport}
            disabled={isDemoSandbox}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-[#059669] hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors"
          >
            {isDemoSandbox ? 'Exit Sandbox to Import' : 'Validate & Import'}
          </button>
        </div>

        {importSummary && (
          <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] p-4 text-xs space-y-2">
            <div className="flex flex-wrap gap-4 font-mono">
              <span className="text-[#059669] dark:text-emerald-400 font-bold">Imported: {importSummary.imported}</span>
              <span className="text-slate-600 dark:text-slate-300">Duplicates Skipped: {importSummary.duplicatesSkipped}</span>
              <span className="text-[#D97706] dark:text-amber-300">3σ Outliers Flagged: {importSummary.outliersFlagged}</span>
              <span className="text-[#DC2626] dark:text-red-400">Errors: {importSummary.errors.length}</span>
            </div>
            {importSummary.errors.length > 0 && (
              <ul className="list-disc list-inside text-[#DC2626] dark:text-red-300 space-y-0.5">
                {importSummary.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
            {importSummary.warnings.length > 0 && (
              <ul className="list-disc list-inside text-amber-800 dark:text-amber-200 space-y-0.5">
                {importSummary.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      {/* Interactive Figure Provenance Inspector */}
      <Card>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">Figure Provenance Inspector</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Select any computed metric or holding valuation to trace its exact formula, upstream source, observation date, and limitations.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {provenanceItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedProvId(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${
                  selectedProvenance.id === item.id
                    ? 'bg-[#2563EB]/10 border-[#2563EB] text-slate-900 dark:bg-[#2563EB]/20 dark:text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-[#0B1426] dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span className="font-semibold truncate">{item.label}</span>
                <span className="font-mono tabular-nums text-[#2563EB] dark:text-sky-300 shrink-0">{item.valueDisplay}</span>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">{selectedProvenance.label}</h4>
              <span className="text-xl font-bold font-mono tabular-nums text-[#059669] dark:text-emerald-400">
                {selectedProvenance.valueDisplay}
              </span>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 font-semibold block">Formula / Derivation:</span>
                <code className="block mt-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[#2563EB] dark:text-sky-300 font-mono">
                  {selectedProvenance.formula}
                </code>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold block">Underlying Data Source:</span>
                  <span className="text-slate-900 dark:text-slate-200">{selectedProvenance.source}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold block">Observation Date:</span>
                  <span className="text-slate-900 dark:text-slate-200 font-mono">{selectedProvenance.observationDate}</span>
                </div>
              </div>
              <div className="pt-1">
                <span className="text-slate-500 dark:text-slate-400 font-semibold block">Known Limitations &amp; Assumptions:</span>
                <p className="text-amber-800 dark:text-amber-200/90 mt-0.5">{selectedProvenance.limitations}</p>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Server Audit Activity Log Viewer */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Audit Activity Log (Session Events)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Recent mutations and configuration events recorded by the Express audit log ring buffer (<code className="font-mono">GET /api/audit-logs</code>).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={auditFilterText}
              onChange={(e) => setAuditFilterText(e.target.value)}
              placeholder="Filter page, action, details..."
              aria-label="Filter audit logs"
              className="form-input py-1.5 px-2.5 text-xs w-52"
            />
            <button
              type="button"
              onClick={handleExportAuditCsv}
              disabled={filteredAuditLogs.length === 0}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1426] px-3 py-1.5 text-xs font-semibold text-[#059669] dark:text-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Export Audit CSV
            </button>
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              disabled={auditLogsLoading}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1426] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {auditLogsLoading ? 'Refreshing...' : 'Refresh Logs'}
            </button>
          </div>
        </div>

        {auditLogsError ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            {auditLogsError}
          </div>
        ) : auditLogs.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No workspace mutations logged in this server session yet. Edits to expenses, holdings, budgets, or KYC will appear here.
          </div>
        ) : filteredAuditLogs.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No audit events match "{auditFilterText}".
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Page</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredAuditLogs.map((entry, idx) => (
                  <tr key={`${entry.timestamp}-${idx}`} className="text-slate-700 dark:text-slate-200">
                    <td className="p-3 font-mono tabular-nums whitespace-nowrap text-slate-500 dark:text-slate-400">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="p-3 font-medium whitespace-nowrap">{entry.page}</td>
                    <td className="p-3 font-mono text-[#2563EB] dark:text-sky-300 whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-md truncate">
                      {JSON.stringify(entry.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default DataQualityCentre;

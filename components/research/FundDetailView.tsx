import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ResearchWorkspaceState } from '../../types/research';
import {
  buildNavSeriesCsv,
  buildSafeCsv,
  computeFundAgeYears,
  detectNavObservationGaps,
  formatAum,
  formatQuoteValue,
  formatResearchPct,
  triggerDownload,
} from '../../utils/researchEngine';
import { computeStrategyMetrics } from '../../utils/research/financialMetrics';
import { classifyFreshness } from '../../utils/research/researchQuality';
import { AccessibilityBadge, EvidenceBadge } from './ResearchBadges';

interface FundDetailViewProps {
  strategyId: string;
  initialShareClassId?: string;
  state: ResearchWorkspaceState;
  onBack: () => void;
  onAddToCollection: (collectionId: string, strategyId: string, shareClassId?: string) => void;
  onLinkMandate: (mandateId: string, strategyId: string) => void;
  onAddNote: (strategyId: string, shareClassId: string | undefined, content: string) => void;
  onGoDocuments: () => void;
}

const FundDetailView: React.FC<FundDetailViewProps> = ({
  strategyId,
  initialShareClassId,
  state,
  onBack,
  onAddToCollection,
  onLinkMandate,
  onAddNote,
  onGoDocuments,
}) => {
  const strategy = state.strategies.find((s) => s.strategyId === strategyId);
  const shareClasses = useMemo(
    () => state.shareClasses.filter((c) => c.strategyId === strategyId),
    [state.shareClasses, strategyId]
  );
  const [selectedScId, setSelectedScId] = useState<string>(
    initialShareClassId && shareClasses.some((c) => c.shareClassId === initialShareClassId)
      ? initialShareClassId
      : shareClasses[0]?.shareClassId || ''
  );
  const [range, setRange] = useState<'6M' | '1Y' | '3Y' | 'ALL'>('ALL');
  const [showNavTable, setShowNavTable] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [targetColId, setTargetColId] = useState(state.collections[0]?.collectionId || '');
  const [colRationale, setColRationale] = useState('');
  const [targetMandateId, setTargetMandateId] = useState(state.mandates[0]?.mandateId || '');
  const [showSources, setShowSources] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'warn'>('ok');

  useEffect(() => {
    if (!targetColId && state.collections[0]?.collectionId) {
      setTargetColId(state.collections[0].collectionId);
    } else if (targetColId && !state.collections.some((c) => c.collectionId === targetColId)) {
      setTargetColId(state.collections[0]?.collectionId || '');
    }
  }, [state.collections, targetColId]);

  useEffect(() => {
    if (!targetMandateId && state.mandates[0]?.mandateId) {
      setTargetMandateId(state.mandates[0].mandateId);
    }
  }, [state.mandates, targetMandateId]);

  if (!strategy) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="border border-[#1C1D1F]/35 px-3 py-1.5 font-mono text-[10px] uppercase">
          ← Back to Fund Universe
        </button>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-8 text-center">
          <p className="font-serif text-xl font-bold">Strategy not found</p>
          <p className="text-xs text-[#5A5D64] mt-1">Select a fund from the Fund Universe table.</p>
        </div>
      </div>
    );
  }

  const activeSc = shareClasses.find((c) => c.shareClassId === selectedScId) || shareClasses[0];
  const navSeries = activeSc ? state.navSeries[activeSc.shareClassId] : undefined;
  const linkedDocs = state.documents.filter((d) => d.linkedStrategyId === strategy.strategyId);
  const linkedNotes = state.notes.filter((n) => n.strategyId === strategy.strategyId);
  const ageYears = computeFundAgeYears(strategy.inceptionDate);

  const filteredObservations = useMemo(() => {
    const obs = navSeries?.observations || [];
    if (obs.length === 0 || range === 'ALL') return obs;
    const latest = new Date(`${obs[obs.length - 1].date}T00:00:00Z`);
    const start = new Date(latest);
    if (range === '6M') start.setMonth(start.getMonth() - 6);
    if (range === '1Y') start.setFullYear(start.getFullYear() - 1);
    if (range === '3Y') start.setFullYear(start.getFullYear() - 3);
    const startIso = start.toISOString().split('T')[0];
    return obs.filter((o) => o.date >= startIso);
  }, [navSeries, range]);

  const gaps = useMemo(() => detectNavObservationGaps(filteredObservations, 10), [filteredObservations]);
  const freshness = useMemo(
    () => classifyFreshness(activeSc?.navDate, new Date(), state.freshnessPolicy),
    [activeSc?.navDate, state.freshnessPolicy]
  );
  const quantMetrics = useMemo(
    () =>
      computeStrategyMetrics({
        strategy,
        shareClass: activeSc,
        navSeries,
        reportingCurrency: state.preferences.defaultCurrency,
        fxRates: state.historicalFx,
        riskFreeRatePct: state.riskFreeRatePct ?? null,
        frequency: 'monthly',
      }),
    [strategy, activeSc, navSeries, state.preferences.defaultCurrency, state.historicalFx, state.riskFreeRatePct]
  );
  const selectedCol = state.collections.find((c) => c.collectionId === targetColId);
  const alreadyInSelectedCol = Boolean(selectedCol?.instruments.some((i) => i.strategyId === strategy.strategyId));

  const exportOverview = () => {
    const csv = buildSafeCsv(
      ['Field', 'Value', 'Source'],
      [
        ['Strategy ID', strategy.strategyId, 'Security Master'],
        ['Official Name', strategy.officialName, strategy.sourceProvider],
        ['Management Company', strategy.managementCompany, strategy.sourceProvider],
        ['Category', strategy.category, strategy.sourceProvider],
        ['Active / Passive', strategy.activePassive, strategy.sourceProvider],
        ['Benchmark', strategy.benchmark || 'N/A', strategy.sourceProvider],
        ['Total AUM', formatAum(strategy.totalAum, strategy.aumCurrency), strategy.sourceProvider],
        ['Share Class', activeSc?.shareClassName || 'N/A', activeSc?.sourceProvider || 'N/A'],
        ['ISIN', activeSc?.isin || 'N/A', activeSc?.sourceProvider || 'N/A'],
        ['AMFI Code', activeSc?.amfiSchemeCode || 'N/A', activeSc?.sourceProvider || 'N/A'],
        ['Ongoing Charges (OCF/TER)', formatResearchPct(activeSc?.ongoingChargesPct), activeSc?.ongoingChargesPct != null ? activeSc.sourceProvider : 'Missing'],
        ['Latest NAV', formatQuoteValue(activeSc?.latestNav, activeSc?.navCurrency, 4), activeSc?.sourceProvider || 'N/A'],
        ['NAV Date', activeSc?.navDate || 'N/A', activeSc?.sourceProvider || 'N/A'],
      ]
    );
    triggerDownload(csv, `${strategy.officialName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_overview.csv`, 'text/csv;charset=utf-8;');
    setFeedback('Exported Fund Overview CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3 py-1.5 font-mono text-[10px] uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
          ← Back to Fund Universe
        </button>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowSources((v) => !v)} className="border border-[#1C1D1F]/35 px-2.5 py-1.5 font-mono text-[10px] uppercase">
            {showSources ? 'Hide Sources' : 'Inspect Data Sources'}
          </button>
          <button type="button" onClick={onGoDocuments} className="border border-[#1C1D1F]/35 px-2.5 py-1.5 font-mono text-[10px] uppercase">
            View Documents ({linkedDocs.length})
          </button>
          <button type="button" onClick={exportOverview} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-white">
            Export Overview CSV
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`border px-3 py-2 font-mono text-[11px] ${
            feedbackTone === 'warn'
              ? 'border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
              : 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Header */}
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-5 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <EvidenceBadge status={strategy.verificationStatus} />
          <AccessibilityBadge status={strategy.accessibilityStatus} />
          <span className="border border-[#1C1D1F]/25 px-1.5 py-0.5 font-mono text-[9.5px] uppercase">{strategy.activePassive}</span>
          <span className="border border-[#1C1D1F]/25 px-1.5 py-0.5 font-mono text-[9.5px] uppercase">{strategy.researchStatus}</span>
          <span
            title={freshness.explanation}
            className={`border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${
              freshness.status === 'current'
                ? 'border-emerald-700 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-300'
                : freshness.status === 'delayed'
                  ? 'border-amber-600 text-amber-800 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300'
                  : 'border-red-700 text-red-800 bg-red-50 dark:bg-red-950/30 dark:text-red-300'
            }`}
          >
            NAV Freshness: {freshness.label}
          </span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">{strategy.officialName}</h1>
        <p className="text-xs sm:text-sm text-[#5A5D64] dark:text-[#A8A29E] font-mono">
          {strategy.managementCompany} · {strategy.category} · {activeSc?.isin || (activeSc?.amfiSchemeCode ? `AMFI:${activeSc.amfiSchemeCode}` : 'ISIN: N/A')} · Latest NAV Date: {activeSc?.navDate || 'N/A'}
        </p>
      </div>

      {/* Overview & Financial Metrics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/10 pb-1.5">Strategy Overview</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Benchmark</dt><dd className="font-medium">{strategy.benchmark || 'N/A'}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Fund Manager</dt><dd className="font-medium">{strategy.investmentManager || 'N/A'}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Inception Date</dt><dd className="font-mono">{strategy.inceptionDate || 'N/A'}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Fund Age</dt><dd className="font-mono">{ageYears !== null ? `${ageYears} yrs` : 'N/A'}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Fund Size (AUM)</dt><dd className="font-mono">{formatAum(strategy.totalAum, strategy.aumCurrency)}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Domicile / Structure</dt><dd>{strategy.domicile || 'N/A'} · {strategy.legalStructure}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Risk Classification</dt><dd>{strategy.riskClassification || 'N/A'}</dd></div>
            <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Distribution Policy</dt><dd>{activeSc?.distributionPolicy || 'N/A'}</dd></div>
          </dl>
          {strategy.missingDataNotes && (
            <p className="border-t border-[#1C1D1F]/10 pt-2 text-[11px] text-amber-800 dark:text-amber-300">
              Data Disclosure: {strategy.missingDataNotes}
            </p>
          )}
        </div>

        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/10 pb-1.5">
            Financial Information ({activeSc?.shareClassName || 'No Share Class'})
          </h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono tabular-nums">
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Latest NAV</dt><dd className="font-bold">{formatQuoteValue(activeSc?.latestNav, activeSc?.navCurrency, 4)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">NAV Observations</dt><dd className="font-bold">{activeSc?.navObservationCount || 0} daily</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Ongoing Charges (OCF)</dt><dd className={activeSc?.ongoingChargesPct == null ? 'text-amber-700 dark:text-amber-400 font-bold' : 'font-bold'}>{formatResearchPct(activeSc?.ongoingChargesPct)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">TER</dt><dd>{formatResearchPct(activeSc?.terPct)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Management Fee</dt><dd>{formatResearchPct(activeSc?.amcFeePct)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Transaction Costs</dt><dd>{formatResearchPct(activeSc?.transactionCostsPct)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Performance Fee</dt><dd>{formatResearchPct(activeSc?.performanceFeePct)}</dd></div>
            <div><dt className="text-[9.5px] uppercase text-[#5A5D64]">Exit Load / Charge</dt><dd className="font-sans">{activeSc?.exitLoadText || formatResearchPct(activeSc?.exitChargePct)}</dd></div>
          </dl>
          <p className="border-t border-[#1C1D1F]/10 pt-2 text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
            Missing fee disclosures always display <strong>N/A</strong> — never 0.00%. Reporting currency conversion unavailable without verified historical FX.
          </p>
        </div>
      </div>

      {/* Quantitative Return & Risk Summary (Strictly Honest — N/A when unavailable) */}
      <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1D1F]/10 pb-1.5">
          <h2 className="font-serif text-xl font-bold">Computed Quantitative Metrics (Monthly, Net NAV)</h2>
          <span className="font-mono text-[10px] uppercase text-[#5A5D64]">
            Reporting: {state.preferences.defaultCurrency} · FX: {quantMetrics.fxStatus.replace(/_/g, ' ')}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono text-xs tabular-nums">
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">1Y Return</p><p className="font-bold">{quantMetrics.return1Y !== null ? `${quantMetrics.return1Y.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">3Y CAGR</p><p className="font-bold">{quantMetrics.cagr3Y !== null ? `${quantMetrics.cagr3Y.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">5Y CAGR</p><p className="font-bold">{quantMetrics.cagr5Y !== null ? `${quantMetrics.cagr5Y.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">SI CAGR</p><p className="font-bold">{quantMetrics.cagrSinceInception !== null ? `${quantMetrics.cagrSinceInception.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Ann. Vol</p><p className="font-bold">{quantMetrics.annualisedVolatilityPct !== null ? `${quantMetrics.annualisedVolatilityPct.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Max DD</p><p className="font-bold">{quantMetrics.drawdown.maxDrawdownPct !== null ? `${quantMetrics.drawdown.maxDrawdownPct.toFixed(2)}%` : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Sharpe</p><p className="font-bold">{quantMetrics.sharpeRatio !== null ? quantMetrics.sharpeRatio.toFixed(2) : 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Sortino</p><p className="font-bold">{quantMetrics.sortinoRatio !== null ? quantMetrics.sortinoRatio.toFixed(2) : 'N/A'}</p></div>
        </div>
        {(quantMetrics.fxStatus === 'unavailable_missing_fx' || quantMetrics.fxStatus === 'unavailable_stale_fx') && (
          <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-950 dark:text-amber-200 space-y-1">
            <p>
              <strong>Reporting Currency ({state.preferences.defaultCurrency}) Unavailable — N/A:</strong>{' '}
              Historical FX conversion is missing or stale. Native {quantMetrics.currency || 'local'} figures are shown strictly separately below and are <strong>never</strong> substituted into {state.preferences.defaultCurrency}.
            </p>
            {(quantMetrics.nativeCumulativeReturnPct != null || quantMetrics.nativeReturn1Y != null) && (
              <p className="font-mono text-[10.5px]">
                Native ({quantMetrics.currency}) Reference → Cum: {quantMetrics.nativeCumulativeReturnPct?.toFixed(2) ?? 'N/A'}% · 1Y: {quantMetrics.nativeReturn1Y?.toFixed(2) ?? 'N/A'}% · 3Y CAGR: {quantMetrics.nativeCagr3Y?.toFixed(2) ?? 'N/A'}% · Vol: {quantMetrics.nativeAnnualisedVolatilityPct?.toFixed(2) ?? 'N/A'}% · Max DD: {quantMetrics.nativeMaxDrawdownPct?.toFixed(2) ?? 'N/A'}%
              </p>
            )}
          </div>
        )}
        {quantMetrics.fxDiagnostics && quantMetrics.fxStatus === 'converted_historical' && (
          <div className="border border-sky-700/30 bg-sky-50/50 dark:bg-sky-950/20 px-3 py-2 text-[11px] font-mono tabular-nums space-y-1">
            <p>
              <strong>FX Conversion Diagnostics:</strong> {quantMetrics.fxDiagnostics.pairLabel} · Coverage: {quantMetrics.fxDiagnostics.coveragePct ?? 'N/A'}% · Carried-forward: {quantMetrics.fxDiagnostics.carriedForwardCount} (max age {quantMetrics.fxDiagnostics.oldestCarriedForwardAgeDays ?? 0}d)
            </p>
            {quantMetrics.fxDiagnostics.domesticTotalReturnPct !== null && (
              <p>
                Return Decomposition → Domestic: {quantMetrics.fxDiagnostics.domesticTotalReturnPct?.toFixed(2)}% + FX: {quantMetrics.fxDiagnostics.fxTotalReturnPct?.toFixed(2) ?? 'N/A'}% + Interaction: {quantMetrics.fxDiagnostics.interactionReturnPct?.toFixed(2) ?? 'N/A'}% = Reporting: {quantMetrics.fxDiagnostics.reportingTotalReturnPct?.toFixed(2) ?? 'N/A'}%
              </p>
            )}
          </div>
        )}
        {(quantMetrics.fxNote || quantMetrics.unavailableReasons.sharpeRatio) && (
          <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
            {quantMetrics.fxNote ? `${quantMetrics.fxNote} ` : ''}
            {quantMetrics.unavailableReasons.sharpeRatio ? `Sharpe: ${quantMetrics.unavailableReasons.sharpeRatio}` : ''}
          </p>
        )}
      </div>

      {/* Provenance Inspector */}
      {showSources && (
        <div className="border border-[#0F4C81] bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <h2 className="font-serif text-lg font-bold">Field-Level Provenance Inspector</h2>
          <p className="font-mono text-[10.5px] text-[#5A5D64]">
            Strategy Source: <strong>{strategy.sourceProvider}</strong> {strategy.sourceUrl ? `(${strategy.sourceUrl})` : ''}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono text-[10.5px]">
            {Object.values({ ...strategy.fieldEvidence, ...(activeSc?.fieldEvidence || {}) }).map((ev) => (
              <div key={ev.fieldKey} className="border border-[#1C1D1F]/15 p-2 space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="font-bold">{ev.fieldKey}</span>
                  <EvidenceBadge status={ev.verificationStatus} compact />
                </div>
                <p className="text-[#5A5D64] dark:text-[#A8A29E]">{ev.sourceProvider}</p>
                {ev.observationDate && <p>Obs Date: {ev.observationDate}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historical NAV Chart */}
      <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C1D1F]/10 pb-2">
          <div>
            <h2 className="font-serif text-xl font-bold">Historical NAV Series</h2>
            <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
              {navSeries
                ? `${activeSc?.shareClassName} · ${navSeries.currency} · ${navSeries.frequency} · ${filteredObservations.length} observations · ${navSeries.isPriceOnly ? 'Price-only NAV (distributions excluded — NOT labelled total return)' : 'Total-return series'}`
                : 'No verified historical NAV series loaded for this share class.'}
            </p>
          </div>
          {navSeries && (
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
              {(['6M', '1Y', '3Y', 'ALL'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`border px-2 py-1 ${range === r ? 'border-[#0F4C81] bg-[#0F4C81] text-white' : 'border-[#1C1D1F]/25'}`}
                >
                  {r}
                </button>
              ))}
              <button type="button" onClick={() => setShowNavTable((v) => !v)} className="border border-[#1C1D1F]/25 px-2 py-1">
                {showNavTable ? 'Chart' : 'Table'}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    buildNavSeriesCsv(navSeries, strategy.officialName),
                    `${strategy.officialName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_nav.csv`,
                    'text/csv;charset=utf-8;'
                  );
                }}
                className="border border-[#1C1D1F]/25 px-2 py-1"
              >
                CSV
              </button>
            </div>
          )}
        </div>

        {gaps.length > 0 && (
          <p className="border border-amber-600/50 bg-amber-50 dark:bg-amber-950/35 px-3 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
            Observation Gap Disclosure: {gaps.length} gap(s) &gt;10 calendar days detected (e.g. {gaps[0].from} → {gaps[0].to}, {gaps[0].days}d). Missing dates are NOT silently interpolated.
          </p>
        )}

        {filteredObservations.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#5A5D64]">
            No verified NAV history available. Import Template 4 (Historical NAV) or sync from AMFI.
          </div>
        ) : showNavTable ? (
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#1C1D1F]/15 text-left text-[10px] uppercase">
                  <th className="py-1 pr-3">Date</th>
                  <th className="py-1 pr-3 text-right">NAV ({navSeries?.currency})</th>
                  <th className="py-1">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {[...filteredObservations].reverse().slice(0, 120).map((o) => (
                  <tr key={o.date}>
                    <td className="py-1 pr-3">{o.date}</td>
                    <td className="py-1 pr-3 text-right font-bold">{o.nav.toFixed(4)}</td>
                    <td className="py-1 text-[#5A5D64]">{o.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredObservations} margin={{ top: 8, right: 12, left: -8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={40} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="nav" stroke="#0F4C81" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Share Class Comparison Table */}
      <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
        <h2 className="font-serif text-xl font-bold">Share Class Comparison ({shareClasses.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono tabular-nums">
            <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/20">
              <tr className="text-left text-[10px] uppercase">
                <th className="px-2 py-2">Share Class</th>
                <th className="px-2 py-2">Currency</th>
                <th className="px-2 py-2">Hedging</th>
                <th className="px-2 py-2">Plan / Dist</th>
                <th className="px-2 py-2">Ongoing Charges</th>
                <th className="px-2 py-2">Latest NAV</th>
                <th className="px-2 py-2">Hist. Obs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {shareClasses.map((sc) => (
                <tr key={sc.shareClassId} className={sc.shareClassId === activeSc?.shareClassId ? 'bg-sky-50 dark:bg-sky-950/30' : ''}>
                  <td className="px-2 py-2 font-sans">
                    <button type="button" onClick={() => setSelectedScId(sc.shareClassId)} className="text-[#0F4C81] dark:text-sky-400 font-semibold hover:underline text-left">
                      {sc.shareClassName}
                    </button>
                  </td>
                  <td className="px-2 py-2">{sc.shareClassCurrency}</td>
                  <td className="px-2 py-2 font-sans">{sc.hedgingStatus}</td>
                  <td className="px-2 py-2 font-sans">{sc.planType} · {sc.distributionPolicy}</td>
                  <td className="px-2 py-2">{formatResearchPct(sc.ongoingChargesPct)}</td>
                  <td className="px-2 py-2">{formatQuoteValue(sc.latestNav, sc.navCurrency, 2)}</td>
                  <td className="px-2 py-2">{sc.navObservationCount || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actions: Add to Collection, Link Mandate, Add Research Note */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
          <h3 className="font-mono text-[10px] font-bold uppercase">Add to Research Collection</h3>
          {state.collections.length === 0 ? (
            <p className="text-[11px] text-[#5A5D64]">Create a Research Collection first to add this strategy.</p>
          ) : (
            <>
              <select
                aria-label="Target research collection"
                value={targetColId}
                onChange={(e) => setTargetColId(e.target.value)}
                className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5"
              >
                {state.collections.map((c) => (
                  <option key={c.collectionId} value={c.collectionId}>
                    {c.name} ({c.instruments.length})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={colRationale}
                onChange={(e) => setColRationale(e.target.value)}
                placeholder="Optional inclusion rationale..."
                aria-label="Inclusion rationale"
                className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5"
              />
              {alreadyInSelectedCol && (
                <p className="text-[10.5px] text-amber-800 dark:text-amber-300">
                  Already included in <strong>{selectedCol?.name}</strong>.
                </p>
              )}
              <button
                type="button"
                disabled={!targetColId || alreadyInSelectedCol}
                onClick={() => {
                  if (!targetColId) {
                    setFeedbackTone('warn');
                    setFeedback('Select a Research Collection first.');
                    return;
                  }
                  if (alreadyInSelectedCol) {
                    setFeedbackTone('warn');
                    setFeedback('Strategy already exists in the selected collection.');
                    return;
                  }
                  onAddToCollection(targetColId, strategy.strategyId, activeSc?.shareClassId);
                  setColRationale('');
                  setFeedbackTone('ok');
                  setFeedback(`Added "${strategy.officialName}" to ${selectedCol?.name || 'collection'}.`);
                }}
                className="w-full border border-[#0F4C81] bg-[#0F4C81] py-1.5 font-mono text-[10px] font-bold uppercase text-white disabled:opacity-45"
              >
                {alreadyInSelectedCol ? 'Already in Collection' : 'Add to Collection'}
              </button>
            </>
          )}
        </div>

        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
          <h3 className="font-mono text-[10px] font-bold uppercase">Link to Investment Mandate</h3>
          <select value={targetMandateId} onChange={(e) => setTargetMandateId(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {state.mandates.map((m) => <option key={m.mandateId} value={m.mandateId}>{m.name}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!targetMandateId) return;
              onLinkMandate(targetMandateId, strategy.strategyId);
              setFeedback('Linked strategy to Investment Mandate.');
            }}
            className="w-full border border-[#1C1D1F] py-1.5 font-mono text-[10px] font-bold uppercase"
          >
            Link to Mandate
          </button>
        </div>

        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
          <h3 className="font-mono text-[10px] font-bold uppercase">Add Research Note ({linkedNotes.length})</h3>
          <textarea
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Record factual observations, caveats, or next verification step..."
            className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] p-2"
          />
          <button
            type="button"
            onClick={() => {
              if (!noteText.trim()) return;
              onAddNote(strategy.strategyId, activeSc?.shareClassId, noteText.trim());
              setNoteText('');
              setFeedback('Saved research note.');
            }}
            className="w-full border border-[#1C1D1F] py-1.5 font-mono text-[10px] font-bold uppercase"
          >
            Save Note
          </button>
        </div>
      </div>

      {linkedNotes.length > 0 && (
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
          <h3 className="font-serif text-lg font-bold">Research Notes</h3>
          <div className="space-y-2">
            {linkedNotes.map((n) => (
              <div key={n.noteId} className="border-l-2 border-[#0F4C81] pl-3 py-1 text-xs">
                <p>{n.content}</p>
                <p className="font-mono text-[9.5px] text-[#5A5D64] mt-0.5">{n.author} · {n.createdAt.split('T')[0]}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default FundDetailView;

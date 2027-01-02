import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type {
  ResearchWorkspaceState,
  ScreeningOutcomeStatus,
  ScreeningRunSnapshot,
  StrategyScreeningResult,
} from '../../types/research';
import { compareScreeningRuns } from '../../utils/research/screeningEngine';
import { buildInstitutionalResearchWorkbookBytes } from '../../utils/research/researchExports';
import { formatResearchPct } from '../../utils/researchEngine';

interface ScreeningResultsViewProps {
  state: ResearchWorkspaceState;
  activeRun: ScreeningRunSnapshot | null;
  onSelectRun: (runId: string) => void;
  onOpenFundDetail: (strategyId: string, shareClassId?: string) => void;
  onAddToShortlist: (result: StrategyScreeningResult) => void;
  onOpenScreener: () => void;
  onOpenSensitivity: () => void;
}

const OUTCOME_STYLE: Record<ScreeningOutcomeStatus, string> = {
  passed: 'border-emerald-700 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 dark:text-emerald-300',
  excluded: 'border-red-700 text-red-800 bg-red-50 dark:bg-red-950/35 dark:text-red-300',
  insufficient_data: 'border-amber-700 text-amber-800 bg-amber-50 dark:bg-amber-950/35 dark:text-amber-300',
  pending_review: 'border-sky-700 text-sky-900 bg-sky-50 dark:bg-sky-950/35 dark:text-sky-300',
};

const ScreeningResultsView: React.FC<ScreeningResultsViewProps> = ({
  state,
  activeRun,
  onSelectRun,
  onOpenFundDetail,
  onAddToShortlist,
  onOpenScreener,
  onOpenSensitivity,
}) => {
  const runs = state.screeningRuns || [];
  const run = activeRun || runs[0] || null;
  const [outcomeFilter, setOutcomeFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [inspectedStrategyId, setInspectedStrategyId] = useState<string | null>(null);
  const [compareRunId, setCompareRunId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredResults = useMemo(() => {
    if (!run) return [];
    return run.results.filter((r) => {
      if (outcomeFilter && r.outcome !== outcomeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!r.officialName.toLowerCase().includes(q) && !r.managementCompany.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [run, outcomeFilter, search]);

  const exclusionAnalysis = useMemo(() => {
    if (!run) return { firstFailure: [], allFailures: [], uniqueExcluded: 0, totalRuleFailures: 0 };
    const firstMap = new Map<string, number>();
    const allMap = new Map<string, number>();
    let totalRuleFailures = 0;
    const excludedRows = run.results.filter((r) => r.outcome === 'excluded');

    for (const r of excludedRows) {
      if (r.firstFailureRuleId) {
        const ev = r.ruleEvaluations.find((e) => e.criterionId === r.firstFailureRuleId);
        const label = ev?.label || r.firstFailureRuleId;
        firstMap.set(label, (firstMap.get(label) || 0) + 1);
      }
      for (const fid of r.failedRuleIds) {
        const ev = r.ruleEvaluations.find((e) => e.criterionId === fid);
        const label = ev?.label || fid;
        allMap.set(label, (allMap.get(label) || 0) + 1);
        totalRuleFailures++;
      }
    }
    return {
      uniqueExcluded: excludedRows.length,
      totalRuleFailures,
      firstFailure: Array.from(firstMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      allFailures: Array.from(allMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    };
  }, [run]);

  const riskReturnData = useMemo(
    () =>
      (run?.results || [])
        .filter((r) => r.metrics.annualisedVolatilityPct != null && (r.metrics.cagr3Y != null || r.metrics.return1Y != null))
        .map((r) => ({
          name: r.officialName,
          vol: Number(r.metrics.annualisedVolatilityPct!.toFixed(2)),
          ret: Number((r.metrics.cagr3Y ?? r.metrics.return1Y)!.toFixed(2)),
          outcome: r.outcome,
        })),
    [run]
  );

  const costReturnData = useMemo(
    () =>
      (run?.results || [])
        .filter((r) => r.ongoingChargesPct != null && (r.metrics.cagr3Y != null || r.metrics.return1Y != null))
        .map((r) => ({
          name: r.officialName,
          ocf: Number(r.ongoingChargesPct!.toFixed(2)),
          ret: Number((r.metrics.cagr3Y ?? r.metrics.return1Y)!.toFixed(2)),
          outcome: r.outcome,
        })),
    [run]
  );

  const comparedRun = compareRunId ? runs.find((r) => r.runId === compareRunId) : undefined;
  const runDiff = run && comparedRun ? compareScreeningRuns(comparedRun, run) : null;
  const inspected = run?.results.find((r) => r.strategyId === inspectedStrategyId);

  const handleExportXlsx = () => {
    if (!run) return;
    const bytes = buildInstitutionalResearchWorkbookBytes({ state, activeRun: run });
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finsight_screening_results_${run.asOfDate}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('Exported 17-sheet institutional Excel workbook.');
    setTimeout(() => setFeedback(null), 2600);
  };

  if (!run) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-3">
          Screening Results &amp; Funnel
        </h1>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-8 text-center space-y-3 text-xs">
          <p className="font-serif text-xl font-bold">No quantitative screening run executed yet</p>
          <p className="text-[#5A5D64]">Configure rules and execute a screen inside the Quantitative Fund Screener to inspect the dynamic funnel, exclusion breakdown, and charts.</p>
          <button type="button" onClick={onOpenScreener} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase">
            Open Quantitative Screener
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Snapshot {run.runId} · Engine v{run.engineVersion || '1.0.0'} · Methodology v{run.methodologyVersion} · As-Of {run.asOfDate} · {run.reportingCurrency}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none">
            {run.displayTitle || `${run.methodologyName} (${run.asOfDate}, ${run.reportingCurrency})`}
          </h1>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {run.isLegacyPreV25 && (
              <span className="inline-flex items-center gap-2 border border-amber-700 bg-amber-50 dark:bg-amber-950/35 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-amber-900 dark:text-amber-200">
                <span>Legacy Pre-v2.5 Snapshot — Re-Run Recommended</span>
                <button type="button" onClick={onOpenScreener} className="underline hover:no-underline">
                  Re-Run Under Current Engine
                </button>
              </span>
            )}
            {run.modifiedFromTemplate && (
              <span className="border border-sky-700 bg-sky-50 dark:bg-sky-950/35 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-sky-900 dark:text-sky-200">
                Modified From Default Template
              </span>
            )}
            {run.accessibilityBypassed && (
              <span className="border border-red-700 bg-red-50 dark:bg-red-950/35 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-red-900 dark:text-red-200">
                Warning: Mandatory UK Accessibility Rule Bypassed
              </span>
            )}
            {run.overrideMetadata?.isOverride && (
              <span className="border border-red-800 bg-red-100 dark:bg-red-950/50 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-red-950 dark:text-red-200">
                Mandatory Rule Override Active — Not Mandate Compliant
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {runs.length > 1 && (
            <select
              aria-label="Select screening run"
              value={run.runId}
              onChange={(e) => onSelectRun(e.target.value)}
              className="border border-[#1C1D1F]/35 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 font-mono text-[10px] max-w-xs"
            >
              {runs.map((r) => (
                <option key={r.runId} value={r.runId}>
                  {r.displayTitle || `${r.methodologyName} · ${r.asOfDate} · ${r.reportingCurrency}`} ({r.passedCount}P/{r.excludedCount}E)
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={onOpenSensitivity} className="border border-[#1C1D1F]/35 px-3 py-1.5 font-mono text-[10px] uppercase">
            Sensitivity
          </button>
          <button type="button" onClick={handleExportXlsx} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-1.5 font-mono text-[10px] font-bold uppercase">
            Export 17-Sheet XLSX
          </button>
        </div>
      </div>

      {run.overrideMetadata?.isOverride && (
        <div className="border-l-4 border-red-700 bg-red-50 dark:bg-red-950/35 px-4 py-2.5 text-xs text-red-950 dark:text-red-200">
          <strong>Rule Override Recorded ({run.overrideMetadata.effectiveDate}):</strong>{' '}
          {run.overrideMetadata.overriddenRuleLabels.join(', ')}. Justification: <em>{run.overrideMetadata.justification}</em>.
        </div>
      )}

      {run.results.some((r) => r.metrics.fxStatus === 'unavailable_missing_fx' || r.metrics.fxStatus === 'unavailable_stale_fx') && (
        <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200">
          <strong>Reporting Currency Conversion Unavailable ({run.reportingCurrency}):</strong> One or more strategies lack verified historical FX rates as of {run.asOfDate}. Reporting-currency returns, volatility, drawdown, and ratios are strictly displayed as <strong>N/A</strong> — native currency figures are never silently substituted into {run.reportingCurrency}.
        </div>
      )}

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Exact Outcome Reconciliation Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Universe (L1)</p>
          <p className="font-serif text-3xl font-bold tabular-nums">{run.universeCount}</p>
        </div>
        <div className="border border-emerald-700/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
          <p className="font-mono text-[9.5px] uppercase text-emerald-800 dark:text-emerald-300">Passed</p>
          <p className="font-serif text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{run.passedCount}</p>
        </div>
        <div className="border border-red-700/50 bg-red-50/40 dark:bg-red-950/20 p-3">
          <p className="font-mono text-[9.5px] uppercase text-red-800 dark:text-red-300">Excluded</p>
          <p className="font-serif text-3xl font-bold tabular-nums text-red-700 dark:text-red-400">{run.excludedCount}</p>
        </div>
        <div className="border border-amber-700/50 bg-amber-50/40 dark:bg-amber-950/20 p-3">
          <p className="font-mono text-[9.5px] uppercase text-amber-800 dark:text-amber-300">Insufficient Data</p>
          <p className="font-serif text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-400">{run.insufficientDataCount}</p>
        </div>
        <div className="border border-sky-700/50 bg-sky-50/40 dark:bg-sky-950/20 p-3">
          <p className="font-mono text-[9.5px] uppercase text-sky-900 dark:text-sky-300">Pending Review</p>
          <p className="font-serif text-3xl font-bold tabular-nums text-sky-800 dark:text-sky-400">{run.pendingReviewCount}</p>
        </div>
      </div>

      {/* Dynamic Stage-by-Stage Funnel */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-serif text-xl font-bold">Dynamic Screening Funnel</h2>
          <div className="flex flex-col sm:items-end font-mono text-[10px] uppercase text-[#5A5D64]">
            <span>
              Overall Outcome: {run.passedCount} + {run.excludedCount} + {run.insufficientDataCount} + {run.pendingReviewCount} = {run.universeCount}
            </span>
            {run.sequentialSummary && (
              <span>
                Sequential Funnel: {run.sequentialSummary.passedCount}P / {run.sequentialSummary.excludedCount}E / {run.sequentialSummary.insufficientDataCount}I / {run.sequentialSummary.pendingReviewCount}R
              </span>
            )}
          </div>
        </div>
        <div className="space-y-2">
          {run.funnel.map((st) => {
            const pct = run.universeCount > 0 ? Math.max(4, Math.round((st.remaining / run.universeCount) * 100)) : 0;
            return (
              <div key={st.stageKey} className="space-y-1">
                <div className="flex flex-wrap justify-between gap-2 font-mono text-[10.5px]">
                  <span className="font-bold uppercase">{st.label}</span>
                  <span>
                    In: {st.entering} → Pass: <strong>{st.passing}</strong> · Excl: {st.excluded} · Insuff: {st.insufficientData} · Rev: {st.pendingReview} ({st.entering === 0 || st.cumulativeRetentionPct == null ? 'N/A' : `${st.cumulativeRetentionPct}%`})
                  </span>
                </div>
                <div className="h-3 bg-[#EFECE5] dark:bg-[#232428] overflow-hidden">
                  <div className="h-full bg-[#0F4C81]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Run Comparison */}
      {runs.length >= 2 && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase">Compare Against Previous Run:</span>
            <select
              aria-label="Compare run"
              value={compareRunId}
              onChange={(e) => setCompareRunId(e.target.value)}
              className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1 max-w-sm"
            >
              <option value="">Select run to compare...</option>
              {runs.filter((r) => r.runId !== run.runId).map((r) => (
                <option key={r.runId} value={r.runId}>
                  {r.displayTitle || `${r.methodologyName} (${r.asOfDate}, ${r.reportingCurrency})`}
                </option>
              ))}
            </select>
          </div>
          {runDiff && (
            <div className="space-y-1.5">
              <p className="font-mono text-[11px]">
                Jaccard Shortlist Similarity:{' '}
                <strong>{runDiff.jaccardShortlist === null ? 'N/A (both shortlists empty)' : `${runDiff.jaccardShortlist}%`}</strong>{' '}
                · Changed outcomes: <strong>{runDiff.changedClassifications.length}</strong> · Added: {runDiff.addedStrategies.length} · Removed: {runDiff.removedStrategies.length}
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[9.5px] uppercase">
                {runDiff.currencyChanged && <span className="border border-amber-700 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">Currency Changed</span>}
                {runDiff.asOfDateChanged && <span className="border border-amber-700 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">As-Of Date Changed</span>}
                {runDiff.benchmarkChanged && <span className="border border-amber-700 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">Benchmark Changed</span>}
                {runDiff.engineChanged && <span className="border border-sky-700 px-1.5 py-0.5 text-sky-900 dark:text-sky-300">Engine Version Changed</span>}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Results Table with Bounded Scroll */}
      <section className="space-y-2">
        <div className="flex flex-wrap gap-2 text-xs">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search strategy or AMC..." className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 min-w-[220px]" />
          <select aria-label="Filter by outcome" value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value)} className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
            <option value="">All Outcomes ({run.results.length})</option>
            <option value="passed">Passed ({run.passedCount})</option>
            <option value="excluded">Excluded ({run.excludedCount})</option>
            <option value="insufficient_data">Insufficient Data ({run.insufficientDataCount})</option>
            <option value="pending_review">Pending Review ({run.pendingReviewCount})</option>
          </select>
        </div>

        <div className="relative border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] max-h-[60vh] overflow-auto">
          <table className="w-full text-xs border-collapse font-mono tabular-nums">
            <thead className="sticky top-0 z-20 bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/25 text-left text-[10px] uppercase">
              <tr>
                <th className="sticky left-0 top-0 z-30 bg-[#EFECE5] dark:bg-[#232428] px-2.5 py-2 border-r border-[#1C1D1F]/15">Strategy</th>
                <th className="px-2.5 py-2">Outcome</th>
                <th className="px-2.5 py-2">OCF</th>
                <th className="px-2.5 py-2">1Y</th>
                <th className="px-2.5 py-2">3Y CAGR</th>
                <th className="px-2.5 py-2">Vol</th>
                <th className="px-2.5 py-2">Max DD</th>
                <th className="px-2.5 py-2">Sharpe</th>
                <th className="px-2.5 py-2">Fail / Miss</th>
                <th className="px-2.5 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {filteredResults.map((r) => (
                <tr key={r.strategyId} className="hover:bg-[#F7F5F0]/70 dark:hover:bg-[#232428]/50">
                  <td className="sticky left-0 z-10 bg-white dark:bg-[#1C1D20] px-2.5 py-2 border-r border-[#1C1D1F]/10 font-sans min-w-[200px]">
                    <button type="button" onClick={() => onOpenFundDetail(r.strategyId, r.selectedShareClassId || undefined)} className="font-semibold text-[#0F4C81] dark:text-sky-400 hover:underline text-left">
                      {r.officialName}
                    </button>
                    <p className="text-[10px] text-[#5A5D64]">{r.managementCompany}</p>
                  </td>
                  <td className="px-2.5 py-2">
                    <span className={`inline-block border px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${OUTCOME_STYLE[r.outcome]}`}>
                      {r.outcome.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-2.5 py-2">{formatResearchPct(r.ongoingChargesPct)}</td>
                  <td className="px-2.5 py-2">{r.metrics.return1Y != null ? `${r.metrics.return1Y.toFixed(2)}%` : 'N/A'}</td>
                  <td className="px-2.5 py-2">{r.metrics.cagr3Y != null ? `${r.metrics.cagr3Y.toFixed(2)}%` : 'N/A'}</td>
                  <td className="px-2.5 py-2">{r.metrics.annualisedVolatilityPct != null ? `${r.metrics.annualisedVolatilityPct.toFixed(2)}%` : 'N/A'}</td>
                  <td className="px-2.5 py-2">{r.metrics.drawdown.maxDrawdownPct != null ? `${r.metrics.drawdown.maxDrawdownPct.toFixed(2)}%` : 'N/A'}</td>
                  <td className="px-2.5 py-2">{r.metrics.sharpeRatio != null ? r.metrics.sharpeRatio.toFixed(2) : 'N/A'}</td>
                  <td className="px-2.5 py-2">{r.failedRuleIds.length} / {r.missingRuleIds.length}</td>
                  <td className="px-2.5 py-2 text-right whitespace-nowrap space-x-1">
                    <button type="button" onClick={() => setInspectedStrategyId(r.strategyId)} className="border border-[#1C1D1F]/30 px-1.5 py-0.5 text-[9.5px] uppercase">
                      Explain
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddToShortlist(r);
                        setFeedback(`Added "${r.officialName}" to Research Shortlist.`);
                        setTimeout(() => setFeedback(null), 2600);
                      }}
                      className="border border-[#0F4C81] text-[#0F4C81] dark:text-sky-400 px-1.5 py-0.5 text-[9.5px] uppercase"
                    >
                      + Shortlist
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rule-by-Rule Explanation Drawer */}
      {inspected && (
        <section className="border-2 border-[#0F4C81] bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <h3 className="font-serif text-lg font-bold">Rule-by-Rule Evaluation: {inspected.officialName}</h3>
            <button type="button" onClick={() => setInspectedStrategyId(null)} className="border border-[#1C1D1F]/30 px-2 py-0.5 font-mono text-[10px] uppercase">Close</button>
          </div>
          <div className="divide-y divide-[#1C1D1F]/10 font-mono text-[11px]">
            {inspected.ruleEvaluations.map((ev) => (
              <div key={ev.criterionId} className="py-1.5 flex flex-wrap justify-between gap-2">
                <span><strong>{ev.label}</strong> ({ev.observedText} vs {ev.thresholdText})</span>
                <span className={ev.outcome === 'pass' ? 'text-emerald-700 font-bold' : ev.outcome === 'fail' ? 'text-red-700 font-bold' : 'text-amber-700 font-bold'}>
                  {ev.outcome.toUpperCase()} — <span className="font-sans font-normal text-[#5A5D64]">{ev.explanation}</span>
                </span>
              </div>
            ))}
            {(() => {
              const disabled: Array<{ criterionId: string; label: string; mandatory: boolean }> = [];
              const collectDisabled = (g: ScreeningRunSnapshot['methodologyCopy']['rootGroup']) => {
                for (const c of g.criteria) {
                  if (!c.enabled) disabled.push({ criterionId: c.criterionId, label: c.label, mandatory: c.mandatory });
                }
                for (const ng of g.nestedGroups || []) collectDisabled(ng);
              };
              collectDisabled(run.methodologyCopy.rootGroup);
              return disabled.map((d) => (
                <div key={d.criterionId} className="py-1.5 flex flex-wrap justify-between gap-2 opacity-75">
                  <span><strong>{d.label}</strong> {d.mandatory ? '(Mandatory rule)' : '(Optional rule)'}</span>
                  <span className="text-[#5A5D64] font-bold">
                    DISABLED — <span className="font-sans font-normal">Rule disabled in this snapshot and not evaluated.</span>
                  </span>
                </div>
              ));
            })()}
          </div>
        </section>
      )}

      {/* Exclusion Analysis + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-bold">Exclusion Analysis (Overlapping vs First Failure)</h2>
          <p className="font-mono text-[10.5px] text-[#5A5D64]">
            Unique Excluded Strategies: <strong>{exclusionAnalysis.uniqueExcluded}</strong> · Total Rule Failures: <strong>{exclusionAnalysis.totalRuleFailures}</strong>
          </p>
          {exclusionAnalysis.allFailures.length === 0 ? (
            <p className="py-8 text-center text-[#5A5D64]">No mandatory rule failures recorded in this run.</p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={exclusionAnalysis.allFailures} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#9A3412" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-bold">Risk vs Return Scatter (Annualised Vol vs Return)</h2>
          {riskReturnData.length === 0 ? (
            <p className="py-8 text-center text-[#5A5D64]">Requires NAV series with sufficient volatility &amp; return history.</p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
                  <XAxis type="number" dataKey="vol" name="Volatility" unit="%" tick={{ fontSize: 10 }} />
                  <YAxis type="number" dataKey="ret" name="Return" unit="%" tick={{ fontSize: 10 }} />
                  <ZAxis range={[60, 60]} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter name="Strategies" data={riskReturnData}>
                    {riskReturnData.map((pt) => (
                      <Cell key={pt.name} fill={pt.outcome === 'passed' ? '#059669' : pt.outcome === 'excluded' ? '#9A3412' : '#0F4C81'} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {costReturnData.length > 0 && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-bold">Cost (OCF %) vs Return</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
                <XAxis type="number" dataKey="ocf" name="OCF" unit="%" tick={{ fontSize: 10 }} />
                <YAxis type="number" dataKey="ret" name="Return" unit="%" tick={{ fontSize: 10 }} />
                <Tooltip />
                <Scatter data={costReturnData} fill="#0F4C81" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};

export default ScreeningResultsView;

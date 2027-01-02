import React, { useMemo, useState } from 'react';
import type {
  AuditFindingCategory,
  EvidenceClassification,
  ResearchDataQualityWarning,
  ResearchWorkspaceState,
} from '../../types/research';
import {
  EVIDENCE_LABELS,
  computeStrategyCompleteness,
} from '../../utils/researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from '../../utils/research/researchQuality';
import { EvidenceBadge } from './ResearchBadges';

interface ResearchDataQualityViewProps {
  state: ResearchWorkspaceState;
  warnings: ResearchDataQualityWarning[];
  onOpenFundDetail: (strategyId: string, shareClassId?: string) => void;
  onGoCentralDataQuality: () => void;
}

const CATEGORY_LABELS: Record<AuditFindingCategory, string> = {
  critical_error: 'Critical Error',
  warning: 'Warning',
  informational: 'Informational',
  methodological_limitation: 'Methodological Limitation',
  missing_information: 'Missing Information',
  stale_data: 'Stale Data',
  unverified_classification: 'Unverified Classification',
  conflicting_information: 'Conflicting Information',
};

const ResearchDataQualityView: React.FC<ResearchDataQualityViewProps> = ({
  state,
  warnings,
  onOpenFundDetail,
  onGoCentralDataQuality,
}) => {
  void warnings;
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('');

  const audit = useMemo(() => computeResearchAudit(state), [state]);
  const dates = useMemo(() => computeResearchDateSummary(state), [state]);

  const avgCompleteness = useMemo(() => {
    if (state.strategies.length === 0) return null;
    const total = state.strategies.reduce(
      (sum, s) => sum + computeStrategyCompleteness(s, state.shareClasses, state.documents).pct,
      0
    );
    return Math.round(total / state.strategies.length);
  }, [state.strategies, state.shareClasses, state.documents]);

  const evidenceCounts = useMemo(() => {
    const counts: Record<EvidenceClassification, number> = {
      verified_official_disclosure: 0,
      verified_provider_data: 0,
      user_entered_reviewed: 0,
      user_entered_unverified: 0,
      calculated: 0,
      estimated: 0,
      synthetic_demonstration: 0,
      missing: 0,
    };
    state.strategies.forEach((s) => { counts[s.verificationStatus]++; });
    state.shareClasses.forEach((c) => {
      counts[c.verificationStatus]++;
      if (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined) counts.missing++;
    });
    state.documents.forEach((d) => { counts[d.verificationStatus]++; });
    return counts;
  }, [state]);

  const filteredFindings = audit.findings.filter((f) => {
    if (categoryFilter && f.category !== categoryFilter) return false;
    if (severityFilter && f.severity !== severityFilter) return false;
    return true;
  });

  const { summary } = audit;

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Reconciled Single Source of Truth // Total Findings: {summary.totalFindings}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Research Data Quality</h1>
        </div>
        <button type="button" onClick={onGoCentralDataQuality} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">
          Open Central Provider Centre
        </button>
      </div>

      {/* Separated Reconciled Audit Counters: Primary Severity vs Overlapping Secondary Tags */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#0F4C81] dark:text-sky-400">
            Primary Severity Totals (Mutually Exclusive — Sum = {summary.totalFindings})
          </h2>
          <span className="font-mono text-[10px] text-[#5A5D64] tabular-nums">
            {summary.criticalErrors} Critical + {summary.warnings} Warning + {summary.informationalNotices} Info = {summary.totalFindings} Unique Findings
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="border-2 border-[#1C1D1F]/40 bg-white dark:bg-[#1C1D20] p-3">
            <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Total Unique Findings</p>
            <p className="font-serif text-3xl font-bold tabular-nums mt-1">{summary.totalFindings}</p>
          </div>
          <div className="border border-red-700/40 bg-white dark:bg-[#1C1D20] p-3">
            <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Critical Errors</p>
            <p className="font-serif text-3xl font-bold tabular-nums mt-1 text-red-700 dark:text-red-400">{summary.criticalErrors}</p>
          </div>
          <div className="border border-amber-700/40 bg-white dark:bg-[#1C1D20] p-3">
            <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Warnings</p>
            <p className="font-serif text-3xl font-bold tabular-nums mt-1 text-amber-700 dark:text-amber-400">{summary.warnings}</p>
          </div>
          <div className="border border-sky-700/40 bg-white dark:bg-[#1C1D20] p-3">
            <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Informational</p>
            <p className="font-serif text-3xl font-bold tabular-nums mt-1 text-sky-800 dark:text-sky-300">{summary.informationalNotices}</p>
          </div>
          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3">
            <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Avg Completeness</p>
            <p className="font-serif text-3xl font-bold tabular-nums mt-1">{avgCompleteness !== null ? `${avgCompleteness}%` : 'N/A'}</p>
          </div>
        </div>

        <div className="pt-1 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#5A5D64]">
              Overlapping Secondary Classification Tags (Do Not Sum Into Total)
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="border border-dashed border-[#1C1D1F]/25 bg-white/70 dark:bg-[#1C1D20]/70 p-2.5">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Missing Info</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{summary.missingInformation}</p>
            </div>
            <div className="border border-dashed border-[#1C1D1F]/25 bg-white/70 dark:bg-[#1C1D20]/70 p-2.5">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Stale Data</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{summary.staleData}</p>
            </div>
            <div className="border border-dashed border-[#1C1D1F]/25 bg-white/70 dark:bg-[#1C1D20]/70 p-2.5">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Unverified Style</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{summary.unverifiedClassifications}</p>
            </div>
            <div className="border border-dashed border-[#1C1D1F]/25 bg-white/70 dark:bg-[#1C1D20]/70 p-2.5">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Conflicts</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{summary.conflictingInformation}</p>
            </div>
            <div className="border border-dashed border-[#1C1D1F]/25 bg-white/70 dark:bg-[#1C1D20]/70 p-2.5">
              <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Method Limitations</p>
              <p className="font-serif text-2xl font-bold tabular-nums text-[#0F4C81] dark:text-sky-400">{summary.methodologicalLimitations}</p>
            </div>
          </div>
          {summary.overlappingNote && (
            <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E] italic">{summary.overlappingNote}</p>
          )}
        </div>
      </section>

      {/* Separated 9-Date Freshness Audit */}
      <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Separated Market &amp; Retrieval Dates (Never Substitutes System Date)</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 font-mono text-[11px] tabular-nums">
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Research As-Of</p><p className="font-bold">{dates.researchAsOfDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Latest NAV Date</p><p className="font-bold">{dates.latestNavDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Latest Benchmark</p><p className="font-bold">{dates.latestBenchmarkDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Latest FX Date</p><p className="font-bold">{dates.latestFxDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Last Successful Sync</p><p className="font-bold">{dates.lastSuccessfulSyncDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Doc Publication</p><p className="font-bold">{dates.latestDocumentPublicationDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Doc Reporting Period</p><p className="font-bold">{dates.latestDocumentReportingPeriod || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2"><p className="text-[9px] uppercase text-[#5A5D64]">Last Analyst Verification</p><p className="font-bold">{dates.lastAnalystVerificationDate || 'N/A'}</p></div>
          <div className="border border-[#1C1D1F]/10 p-2 col-span-2"><p className="text-[9px] uppercase text-[#5A5D64]">Data Retrieval Timestamp</p><p className="font-bold truncate">{dates.dataRetrievalTimestamp || 'N/A'}</p></div>
        </div>
      </div>

      {/* Evidence Classifications */}
      <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Evidence Classifications</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
          {(Object.keys(EVIDENCE_LABELS) as EvidenceClassification[]).map((key) => (
            <div key={key} className="border border-[#1C1D1F]/15 p-2 flex items-center justify-between gap-2">
              <EvidenceBadge status={key} compact />
              <span className="font-bold">{evidenceCounts[key]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 text-xs">
        <select aria-label="Filter by audit category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
          <option value="">All Categories</option>
          {(Object.keys(CATEGORY_LABELS) as AuditFindingCategory[]).map((k) => (
            <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>
          ))}
        </select>
        <select aria-label="Filter by severity" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
          <option value="">All Severities</option>
          <option value="error">Errors ({summary.criticalErrors})</option>
          <option value="warning">Warnings ({summary.warnings})</option>
          <option value="info">Info / Notes ({summary.informationalNotices})</option>
        </select>
      </div>

      {/* Findings List */}
      <div className="space-y-2.5">
        {filteredFindings.length === 0 ? (
          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-8 text-center text-xs text-[#5A5D64]">
            No data quality findings match the current filter.
          </div>
        ) : (
          filteredFindings.map((f) => (
            <article key={f.findingId} className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`font-mono text-[9.5px] font-bold uppercase px-1.5 py-0.5 border ${
                    f.severity === 'error'
                      ? 'border-red-700 text-red-800 bg-red-50 dark:bg-red-950/40 dark:text-red-200'
                      : f.severity === 'warning'
                        ? 'border-amber-700 text-amber-800 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-200'
                        : 'border-sky-700 text-sky-900 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-200'
                  }`}>
                    {f.severity} · {CATEGORY_LABELS[f.category]}
                  </span>
                  <span className="font-mono text-[9.5px] text-[#5A5D64]">{f.findingId}</span>
                  <h3 className="font-semibold text-sm">{f.title}</h3>
                </div>
                {f.targetStrategyId && (
                  <button
                    type="button"
                    onClick={() => onOpenFundDetail(f.targetStrategyId!, f.targetShareClassId)}
                    className="border border-[#0F4C81] text-[#0F4C81] dark:text-sky-400 px-2 py-0.5 font-mono text-[10px] uppercase hover:underline"
                  >
                    Inspect Instrument →
                  </button>
                )}
              </div>
              <p className="font-mono text-[10.5px] text-[#5A5D64]">
                Entity: <strong>{f.affectedEntity}</strong> · Field: <strong>{f.affectedField}</strong> · Status: {f.resolutionStatus}
              </p>
              <p><strong>Finding:</strong> {f.description}</p>
              <p><strong>Consequence:</strong> {f.financialConsequence}</p>
              <p><strong>Suggested Resolution:</strong> {f.suggestedResolution}</p>
            </article>
          ))
        )}
      </div>
    </div>
  );
};

export default ResearchDataQualityView;

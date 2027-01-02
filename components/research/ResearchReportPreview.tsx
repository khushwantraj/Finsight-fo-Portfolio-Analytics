import React, { useMemo, useState } from 'react';
import type { ResearchWorkspaceState, ScreeningRunSnapshot } from '../../types/research';
import { FLAGSHIP_RESEARCH_PROJECT } from '../../data/researchCandidates';
import { computeResearchReadinessSummary } from '../../utils/research/researchEvidence';
import { buildPhase3ResearchWorkbookBytes, PHASE3_WORKBOOK_SHEET_NAMES } from '../../utils/research/researchWorkbook';
import { buildInstitutionalResearchWorkbookBytes } from '../../utils/research/researchExports';

interface ResearchReportPreviewProps {
  state: ResearchWorkspaceState;
  activeRun: ScreeningRunSnapshot | null;
  asOfDate: string;
}

type ReportFormat = 'executive_brief' | 'full_comparison' | 'screening_audit' | 'ddq_pack';

const FORMAT_LABELS: Record<ReportFormat, string> = {
  executive_brief: 'Executive Brief (2p)',
  full_comparison: 'Full Comparative Report',
  screening_audit: 'Screening & Governance Audit',
  ddq_pack: 'Manager Due Diligence Pack',
};

const ResearchReportPreview: React.FC<ResearchReportPreviewProps> = ({
  state,
  activeRun,
  asOfDate,
}) => {
  const [format, setFormat] = useState<ReportFormat>('executive_brief');
  const [feedback, setFeedback] = useState<string | null>(null);

  const run = activeRun || (state.screeningRuns && state.screeningRuns[0]) || null;
  const readiness = useMemo(() => computeResearchReadinessSummary(state, asOfDate), [state, asOfDate]);
  const reportingCurrency = run?.reportingCurrency || state.preferences.defaultCurrency || 'GBP';

  const triggerDownload = (bytes: Uint8Array, filename: string, label: string) => {
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback(`Downloaded ${label}`);
    setTimeout(() => setFeedback(null), 2800);
  };

  const handleExport27 = () => {
    const bytes = buildPhase3ResearchWorkbookBytes({ state, activeRun: run, asOfDate });
    triggerDownload(bytes, `finsight_phase3_research_workbook_${asOfDate}.xlsx`, '27-sheet Phase 3 Research Workbook (.xlsx)');
  };

  const handleExport17 = () => {
    const bytes = buildInstitutionalResearchWorkbookBytes({ state, activeRun: run });
    triggerDownload(bytes, `finsight_phase2_screening_workbook_${asOfDate}.xlsx`, '17-sheet Phase 2 Screening Workbook (.xlsx)');
  };

  return (
    <div className="space-y-6">
      {/* Controls bar (hidden on print) */}
      <div className="print:hidden border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-orange-400">
            Phase 3 · Research Report Preview &amp; Native Workbooks
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
            Report &amp; 27-Sheet Workbook
          </h1>
          <p className="text-xs text-[#5A5D64] dark:text-[#A3A6AE]">
            Generates A4 print-ready institutional reports and exports native Excel workbooks with numeric % cells and formula-injection sanitization.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport17}
            className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] font-bold uppercase hover:bg-[#F7F5F0] dark:hover:bg-white/5"
          >
            Phase 2 · 17-Sheet XLSX
          </button>
          <button
            type="button"
            onClick={handleExport27}
            className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3.5 py-2 font-mono text-[10px] font-bold uppercase hover:opacity-90"
          >
            Export 27-Sheet Workbook (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="border border-[#9A3412] bg-[#9A3412] text-white px-3.5 py-2 font-mono text-[10px] font-bold uppercase hover:opacity-90"
          >
            Print / Save PDF (A4)
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className="print:hidden border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Format Tabs */}
      <div className="print:hidden flex flex-wrap gap-1 border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20">
        {(Object.keys(FORMAT_LABELS) as ReportFormat[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFormat(f)}
            className={`px-3.5 py-2 font-mono text-[10px] font-bold uppercase border-b-2 ${
              format === f
                ? 'border-[#9A3412] text-[#9A3412] dark:text-orange-400 bg-white dark:bg-[#1C1D20]'
                : 'border-transparent text-[#5A5D64]'
            }`}
          >
            {FORMAT_LABELS[f]}
          </button>
        ))}
      </div>

      {/* Printable A4 Sheet Preview */}
      <article className="bg-white text-[#1C1D1F] border border-[#1C1D1F]/25 max-w-[210mm] mx-auto p-8 sm:p-12 shadow-sm space-y-6 print:border-0 print:shadow-none print:p-0">
        <header className="border-b-2 border-[#1C1D1F] pb-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#9A3412]">
              FinSight Independent Research
            </span>
            <span className="border border-amber-700 bg-amber-50 px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-amber-900">
              DRAFT — RESEARCH IN PROGRESS
            </span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
            {FLAGSHIP_RESEARCH_PROJECT.title}
          </h2>
          <p className="text-sm text-[#5A5D64] italic">{FLAGSHIP_RESEARCH_PROJECT.subtitle}</p>
          <div className="pt-2 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[9.5px] uppercase text-[#5A5D64]">
            <span>Author: {FLAGSHIP_RESEARCH_PROJECT.author}</span>
            <span>Format: {FORMAT_LABELS[format]}</span>
            <span>As-Of: {asOfDate}</span>
            <span>Currency: {reportingCurrency}</span>
            <span>Horizon: {FLAGSHIP_RESEARCH_PROJECT.horizon}</span>
          </div>
        </header>

        <section className="space-y-2 text-xs leading-relaxed">
          <h3 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/20 pb-1">1. Primary Research Question &amp; Scope</h3>
          <p>{FLAGSHIP_RESEARCH_PROJECT.primaryQuestion}</p>
          <p className="text-[#5A5D64]">
            <strong>Reporting Currency Policy:</strong> {reportingCurrency} is strictly enforced. Native INR/USD returns are never silently relabelled in GBP when verified historical FX is missing. Missing metrics display as <em>N/A</em> and are never replaced with 0.
          </p>
        </section>

        <section className="space-y-2 text-xs">
          <h3 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/20 pb-1">2. Verified Research Readiness Snapshot</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="border border-[#1C1D1F]/20 p-3">
              <p className="font-mono text-[8.5px] uppercase text-[#5A5D64]">Unverified Leads</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{readiness.discoveredLeadsCount}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 p-3">
              <p className="font-mono text-[8.5px] uppercase text-[#5A5D64]">Verified Universe</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{readiness.totalStrategiesCount}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 p-3">
              <p className="font-mono text-[8.5px] uppercase text-[#5A5D64]">UK Accessible Proof</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{readiness.verifiedUkAccessibleCount}</p>
            </div>
            <div className="border border-[#1C1D1F]/20 p-3">
              <p className="font-mono text-[8.5px] uppercase text-[#5A5D64]">Shortlisted</p>
              <p className="font-serif text-2xl font-bold tabular-nums">{readiness.shortlistedCount}</p>
            </div>
          </div>
        </section>

        {format === 'screening_audit' && (
          <section className="space-y-2 text-xs">
            <h3 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/20 pb-1">3. Screening Snapshot Reconciliation</h3>
            {run ? (
              <div className="space-y-1">
                <p><strong>Snapshot ID:</strong> {run.runId} · Methodology v{run.methodologyVersion} · Engine v{run.engineVersion}</p>
                <p>
                  <strong>Overall Outcomes:</strong> {run.passedCount} Passed / {run.excludedCount} Excluded / {run.insufficientDataCount} Insufficient Data / {run.pendingReviewCount} Pending Review (Universe: {run.universeCount})
                </p>
                {run.sequentialSummary && (
                  <p>
                    <strong>Sequential Funnel:</strong> {run.sequentialSummary.passedCount} Passed / {run.sequentialSummary.excludedCount} Excluded / {run.sequentialSummary.insufficientDataCount} Insufficient Data / {run.sequentialSummary.pendingReviewCount} Pending Review
                  </p>
                )}
                {run.overrideMetadata?.isOverride && (
                  <p className="text-red-800 font-semibold">
                    Mandatory Rule Override Active — Not Mandate Compliant. Justification: {run.overrideMetadata.justification}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[#5A5D64]">No screening run snapshot has been executed in this session yet.</p>
            )}
          </section>
        )}

        {(format === 'full_comparison' || format === 'executive_brief') && (
          <section className="space-y-2 text-xs">
            <h3 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/20 pb-1">
              {format === 'executive_brief' ? '3. Included 27-Sheet Workbook Architecture' : '3. Comparative Analysis Status'}
            </h3>
            {state.strategies.length === 0 ? (
              <p className="text-[#5A5D64]">
                Comparative tables remain intentionally empty until primary-source verified strategies, share classes, historical NAVs, and GBP FX series are imported. No synthetic performance numbers are injected into research reports.
              </p>
            ) : (
              <table className="w-full text-left border-collapse border border-[#1C1D1F]/20">
                <thead className="bg-[#F7F5F0] font-mono text-[9px] uppercase">
                  <tr>
                    <th className="p-2 border border-[#1C1D1F]/15">Strategy</th>
                    <th className="p-2 border border-[#1C1D1F]/15">Active / Passive</th>
                    <th className="p-2 border border-[#1C1D1F]/15">Structure</th>
                    <th className="p-2 border border-[#1C1D1F]/15">UK Accessibility</th>
                  </tr>
                </thead>
                <tbody>
                  {state.strategies.map((s) => (
                    <tr key={s.strategyId}>
                      <td className="p-2 border border-[#1C1D1F]/15 font-medium">{s.officialName}</td>
                      <td className="p-2 border border-[#1C1D1F]/15">{s.activePassive}</td>
                      <td className="p-2 border border-[#1C1D1F]/15">{s.legalStructure}</td>
                      <td className="p-2 border border-[#1C1D1F]/15">{s.accessibilityStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="pt-2 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 font-mono text-[8.5px] text-[#5A5D64]">
              {PHASE3_WORKBOOK_SHEET_NAMES.map((name) => (
                <span key={name}>· {name}</span>
              ))}
            </div>
          </section>
        )}

        {format === 'ddq_pack' && (
          <section className="space-y-2 text-xs">
            <h3 className="font-serif text-xl font-bold border-b border-[#1C1D1F]/20 pb-1">3. Secondary Research Questions</h3>
            <ol className="list-decimal list-inside space-y-1">
              {FLAGSHIP_RESEARCH_PROJECT.secondaryQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </section>
        )}

        <footer className="border-t border-[#1C1D1F]/30 pt-4 text-[10px] text-[#5A5D64] leading-relaxed">
          <strong>Independence &amp; Non-Advice Disclaimer:</strong> {FLAGSHIP_RESEARCH_PROJECT.independenceDisclaimer}
        </footer>
      </article>
    </div>
  );
};

export default ResearchReportPreview;

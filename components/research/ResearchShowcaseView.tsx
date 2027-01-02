import React, { useMemo, useState } from 'react';
import type { ResearchWorkspaceState, ShowcaseProjectStatus } from '../../types/research';
import { triggerDownload } from '../../utils/researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from '../../utils/research/researchQuality';
import { buildInstitutionalResearchWorkbookBytes, buildPublicationPackage } from '../../utils/research/researchExports';

interface ResearchShowcaseViewProps {
  state: ResearchWorkspaceState;
  isDemoMode: boolean;
  onStartSandbox?: () => void;
  onCreatePrivateCopy: () => void;
  onOpenScreener: () => void;
  onOpenResults: () => void;
  onOpenUniverse: () => void;
  onOpenMethodology: () => void;
}

const ResearchShowcaseView: React.FC<ResearchShowcaseViewProps> = ({
  state,
  isDemoMode,
  onStartSandbox,
  onCreatePrivateCopy,
  onOpenScreener,
  onOpenResults,
  onOpenUniverse,
  onOpenMethodology,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const audit = useMemo(() => computeResearchAudit(state), [state]);
  const dates = useMemo(() => computeResearchDateSummary(state), [state]);
  const latestRun = (state.screeningRuns && state.screeningRuns[0]) || null;
  const mandate = state.mandates.find((m) => m.isFlagship) || state.mandates[0];

  const showcaseStatus: ShowcaseProjectStatus = useMemo(() => {
    const raw = (mandate?.status || '').toLowerCase();
    if (raw === 'published') return 'Published';
    if (raw === 'under review') return 'Under Review';
    if (raw === 'quantitative screening') return 'Quantitative Screening';
    if (raw === 'data collection') return 'Data Collection';
    if (raw === 'archived') return 'Archived';
    return 'Research in Preparation';
  }, [mandate?.status]);

  const handleDownloadPackage = () => {
    const pkg = buildPublicationPackage(state, showcaseStatus);
    triggerDownload(
      JSON.stringify(pkg, null, 2),
      `india_equity_uk_showcase_${dates.researchAsOfDate || 'draft'}.json`,
      'application/json'
    );
    setFeedback('Downloaded static read-only Publication Package (JSON).');
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleDownloadWorkbook = () => {
    const bytes = buildInstitutionalResearchWorkbookBytes({ state, activeRun: latestRun });
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finsight_showcase_workbook_${dates.researchAsOfDate || 'draft'}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('Downloaded 17-sheet institutional Excel research workbook.');
    setTimeout(() => setFeedback(null), 2600);
  };

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <header className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#0F4C81] bg-[#0F4C81] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-white">
            PUBLIC RESEARCH — READ ONLY
          </span>
          <span className="border border-[#9A3412] bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#9A3412] dark:text-[#FDBA74]">
            Status: {showcaseStatus}
          </span>
          {isDemoMode && (
            <span className="border border-[#1C1D1F]/30 px-2 py-0.5 font-mono text-[10px] uppercase">
              No Login Required
            </span>
          )}
        </div>
        <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-[1.02] tracking-tight">
          India Equity Fund Selection <em className="font-normal text-[#9A3412] dark:text-[#EA580C]">for UK Investors</em>
        </h1>
        <p className="font-serif italic text-lg sm:text-xl text-[#5A5D64] dark:text-[#A8A29E] max-w-3xl">
          An independent, auditable 10-step research study prepared by <strong className="not-italic text-[#1C1D1F] dark:text-[#F3EFE6]">Khushwant Rajpurohit</strong> — evaluating Indian equity strategies for a GBP multi-asset portfolio with zero fabricated data and strict point-in-time FX discipline.
        </p>
        <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[8.5px] uppercase text-[#5A5D64]">
          {[
            '01 Mandate',
            '02 Discovery',
            '03 Evidence',
            '04 Screening',
            '05 Comparison',
            '06 Risk & Drawdown',
            '07 Attribution',
            '08 Cost & Active/Passive',
            '09 Scoring & Sensitivity',
            '10 DDQs & Report',
          ].map((step) => (
            <span key={step} className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-1.5 py-0.5">
              {step}
            </span>
          ))}
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#5A5D64] tabular-nums">
          Author: Khushwant Rajpurohit · Reporting Currency: {mandate?.reportingCurrency || state.preferences.defaultCurrency} · Research As-Of: {dates.researchAsOfDate || 'N/A'} · Latest NAV: {dates.latestNavDate || 'N/A'} · Latest FX: {dates.latestFxDate || 'N/A'}
        </p>
        <p className="font-mono text-[9.5px] text-[#5A5D64]">
          Status is analyst-controlled — visitor sandbox activity never alters published status.
        </p>
      </header>

      {/* Mandatory Non-Endorsement & Educational Disclosure */}
      <div className="border-l-4 border-[#9A3412] bg-[#FFF7ED] dark:bg-[#EA580C]/10 p-4 text-xs text-[#7C2D12] dark:text-[#FDBA74] space-y-1">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]">Independence &amp; Educational Disclosure</p>
        <p>
          This showcase is an independent educational research project built inside FinSight. It is <strong>not investment advice</strong>, <strong>not a financial promotion</strong>, and is <strong>not affiliated with, sponsored by, or endorsed by TAM Asset Management</strong>. No personal holdings, KYC data, private notes, emails, or API credentials are exposed on this public page.
        </p>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Primary Visitor & Sandbox Actions */}
      <div className="flex flex-wrap gap-2">
        {onStartSandbox && (
          <button
            type="button"
            onClick={onStartSandbox}
            className="border border-[#0D9488] bg-[#0D9488] hover:bg-teal-800 text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase tracking-wider"
          >
            Start Research Sandbox (Isolated)
          </button>
        )}
        <button
          type="button"
          onClick={onCreatePrivateCopy}
          className="border border-[#0F4C81] bg-[#0F4C81] hover:bg-[#0B3A63] text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase tracking-wider"
        >
          Create a Private Copy
        </button>
        <button type="button" onClick={onOpenScreener} className="border border-[#1C1D1F] dark:border-[#F3EFE6]/80 px-3.5 py-2 font-mono text-[10.5px] font-bold uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
          Open Sandbox Screener
        </button>
        <button type="button" onClick={onOpenResults} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3.5 py-2 font-mono text-[10.5px] uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
          Inspect Results &amp; Funnel
        </button>
        <button type="button" onClick={handleDownloadPackage} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3.5 py-2 font-mono text-[10.5px] uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
          Download Publication JSON
        </button>
        <button type="button" onClick={handleDownloadWorkbook} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3.5 py-2 font-mono text-[10.5px] uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
          Export 17-Sheet XLSX
        </button>
      </div>

      {/* Live Reconciled Study Metrics */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button type="button" onClick={onOpenUniverse} className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3 text-left hover:border-[#0F4C81] dark:hover:border-sky-400">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Strategies (L1)</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1">{state.strategies.length}</p>
        </button>
        <button type="button" onClick={onOpenUniverse} className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3 text-left hover:border-[#0F4C81] dark:hover:border-sky-400">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Share Classes (L2)</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1">{state.shareClasses.length}</p>
        </button>
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Passed Screen</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1 text-emerald-700 dark:text-emerald-400">
            {latestRun ? latestRun.passedCount : '—'}
          </p>
        </div>
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Insufficient Data</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1 text-amber-700 dark:text-amber-400">
            {latestRun ? latestRun.insufficientDataCount : '—'}
          </p>
        </div>
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Audit Findings</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1">{audit.summary.totalFindings}</p>
        </div>
        <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Shortlisted</p>
          <p className="font-serif text-3xl font-bold tabular-nums mt-1">
            {(state.shortlists || []).reduce((acc, s) => acc + s.items.length, 0)}
          </p>
        </div>
      </section>

      {/* Flagship Research Question & Mandate Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-5 space-y-2.5 text-xs">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#0F4C81] dark:text-sky-400">
            01 // Investment Mandate &amp; Question
          </p>
          <h2 className="font-serif text-2xl font-bold">{mandate?.name || 'India Equity Fund Selection for UK Investors'}</h2>
          <p className="text-sm leading-relaxed text-[#5A5D64] dark:text-[#A8A29E]">
            {mandate?.researchQuestion ||
              'Which Indian equity fund strategies demonstrate verifiable data coverage, disciplined costs, and resilient risk-adjusted characteristics suitable for further qualitative research in a UK GBP multi-asset context?'}
          </p>
          <dl className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1C1D1F]/10 dark:border-[#F3EFE6]/15 font-mono text-[10.5px]">
            <div><dt className="text-[#5A5D64] dark:text-[#A8A29E] uppercase">Horizon</dt><dd className="font-bold">{mandate?.investmentHorizon || 'Long-term (5+ yrs)'}</dd></div>
            <div><dt className="text-[#5A5D64] dark:text-[#A8A29E] uppercase">Reporting CCY</dt><dd className="font-bold">{mandate?.reportingCurrency || 'GBP'}</dd></div>
            <div><dt className="text-[#5A5D64] dark:text-[#A8A29E] uppercase">Target Market</dt><dd className="font-bold">{mandate?.investmentGeography || 'India'}</dd></div>
            <div><dt className="text-[#5A5D64] dark:text-[#A8A29E] uppercase">Accessibility Rule</dt><dd className="font-bold">Evidence Required</dd></div>
          </dl>
        </section>

        <section className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-5 space-y-2.5 text-xs">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#0F4C81] dark:text-sky-400">
            02 // Key Integrity Rules &amp; Limitations
          </p>
          <ul className="space-y-1.5 list-disc pl-4 text-[#5A5D64] dark:text-[#A8A29E] leading-relaxed">
            <li>Zero fabricated fund returns, NAVs, ISINs, ongoing charges, AUMs, or shortlists.</li>
            <li>UK investor accessibility is never inferred solely from UCITS labels, domicile, or GBP share class currency.</li>
            <li>Missing risk-free rates yield <strong>N/A</strong> for Sharpe, Treynor, M², and Jensen&rsquo;s Alpha (never silently assumed 0%).</li>
            <li>Net NAV returns already reflect ongoing charges; OCF is never deducted twice.</li>
            <li>Active/Passive classification is never assumed Active from AMFI scheme names alone.</li>
          </ul>
          <button type="button" onClick={onOpenMethodology} className="mt-2 border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3 py-1.5 font-mono text-[10px] uppercase hover:bg-[#EFECE5] dark:hover:bg-[#232428]">
            Read Full Financial Methodology →
          </button>
        </section>
      </div>

      {/* Live Universe Preview Table */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold">Tracked Strategy Universe ({state.strategies.length})</h2>
          <button type="button" onClick={onOpenUniverse} className="font-mono text-[10px] uppercase text-[#0F4C81] dark:text-sky-400 hover:underline">
            Explore Full Security Master →
          </button>
        </div>
        {state.strategies.length === 0 ? (
          <p className="py-6 text-center text-[#5A5D64]">
            No strategies have been loaded into this showcase snapshot yet. Load real Indian mutual funds via AMFI Live Search or import official datasets in a private copy to run quantitative screens.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/20 font-mono text-[10px] uppercase">
                <tr className="text-left">
                  <th className="px-2 py-2">Strategy</th>
                  <th className="px-2 py-2">AMC</th>
                  <th className="px-2 py-2">Category</th>
                  <th className="px-2 py-2">Style</th>
                  <th className="px-2 py-2">Accessibility</th>
                  <th className="px-2 py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10">
                {state.strategies.slice(0, 12).map((s) => (
                  <tr key={s.strategyId}>
                    <td className="px-2 py-2 font-semibold">{s.officialName}</td>
                    <td className="px-2 py-2">{s.managementCompany}</td>
                    <td className="px-2 py-2">{s.category}</td>
                    <td className="px-2 py-2 font-mono text-[10px] uppercase">{s.activePassive}</td>
                    <td className="px-2 py-2 font-mono text-[10px] uppercase">{s.accessibilityStatus.replace(/_/g, ' ')}</td>
                    <td className="px-2 py-2 text-[#5A5D64]">{s.sourceProvider}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default ResearchShowcaseView;

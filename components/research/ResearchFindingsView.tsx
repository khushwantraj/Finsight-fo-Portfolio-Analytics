import React, { useMemo, useState } from 'react';
import type {
  AnalystDisposition,
  AnalystFindingRecord,
  DueDiligenceQuestion,
  ResearchWorkspaceState,
  StrategyFinancialMetrics,
} from '../../types/research';
import { computeStrategyMetrics } from '../../utils/research/financialMetrics';
import { generateDueDiligenceQuestions, validateAiCommentaryNumbers } from '../../utils/research/investmentInsights';

interface ResearchFindingsViewProps {
  state: ResearchWorkspaceState;
  asOfDate: string;
  isReadOnly?: boolean;
  onSaveFinding: (record: AnalystFindingRecord) => void;
  onUpdateDdqStatus: (questionId: string, status: DueDiligenceQuestion['answerStatus'], analystNote?: string) => void;
}

const DISPOSITION_OPTIONS: Array<{ value: AnalystDisposition; label: string }> = [
  { value: 'progress_to_qualitative', label: 'Progress to Qualitative DD' },
  { value: 'additional_evidence_required', label: 'Additional Evidence Required' },
  { value: 'accessibility_verification_required', label: 'Accessibility Verification Required' },
  { value: 'retain_for_monitoring', label: 'Retain for Monitoring' },
  { value: 'lower_priority', label: 'Lower Research Priority' },
  { value: 'excluded_from_mandate', label: 'Excluded from Mandate' },
];

const ResearchFindingsView: React.FC<ResearchFindingsViewProps> = ({
  state,
  asOfDate,
  isReadOnly = false,
  onSaveFinding,
  onUpdateDdqStatus,
}) => {
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>(state.strategies[0]?.strategyId || '');
  const [draftComment, setDraftComment] = useState('');
  const [guardCheck, setGuardCheck] = useState<{ passed: boolean; flaggedNumbers: string[]; message: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const metricsMap = useMemo(() => {
    const map = new Map<string, StrategyFinancialMetrics>();
    const bench = state.benchmarks?.[0];
    const reportingCurrency = state.preferences.defaultCurrency || 'GBP';
    for (const s of state.strategies) {
      const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
      const nav = sc ? state.navSeries?.[sc.shareClassId] : undefined;
      map.set(
        s.strategyId,
        computeStrategyMetrics({
          strategy: s,
          shareClass: sc,
          navSeries: nav,
          benchmark: bench,
          fxRates: state.historicalFx || [],
          reportingCurrency,
          asOfDate,
          riskFreeRatePct: state.riskFreeRatePct ?? null,
          frequency: 'monthly',
        })
      );
    }
    return map;
  }, [state, asOfDate]);

  const ddqs = useMemo(() => {
    const generated = generateDueDiligenceQuestions(state, metricsMap);
    const existingById = new Map((state.dueDiligenceQuestions || []).map((q) => [q.questionId, q]));
    return generated.map((g) => existingById.get(g.questionId) || g);
  }, [state, metricsMap]);

  const activeStrategy = state.strategies.find((s) => s.strategyId === selectedStrategyId) || state.strategies[0];
  const existingFinding = activeStrategy
    ? state.analystFindings?.[activeStrategy.strategyId]
    : undefined;

  const [disposition, setDisposition] = useState<AnalystDisposition>(
    existingFinding?.disposition || 'additional_evidence_required'
  );
  const [preliminaryView, setPreliminaryView] = useState(existingFinding?.preliminaryView || '');
  const [strengths, setStrengths] = useState(existingFinding?.quantitativeStrengths || '');
  const [weaknesses, setWeaknesses] = useState(existingFinding?.quantitativeWeaknesses || '');
  const [uncertainties, setUncertainties] = useState(existingFinding?.keyUncertainties || '');
  const [missingDocs, setMissingDocs] = useState(existingFinding?.missingDocuments || '');
  const [rationale, setRationale] = useState(existingFinding?.researchRationale || '');

  const handleSelectStrategy = (id: string) => {
    setSelectedStrategyId(id);
    const f = state.analystFindings?.[id];
    setDisposition(f?.disposition || 'additional_evidence_required');
    setPreliminaryView(f?.preliminaryView || '');
    setStrengths(f?.quantitativeStrengths || '');
    setWeaknesses(f?.quantitativeWeaknesses || '');
    setUncertainties(f?.keyUncertainties || '');
    setMissingDocs(f?.missingDocuments || '');
    setRationale(f?.researchRationale || '');
    setGuardCheck(null);
  };

  const handleRunNumericGuard = () => {
    const activeMetrics = activeStrategy ? metricsMap.get(activeStrategy.strategyId) : undefined;
    const groundedValues: number[] = [];
    if (activeMetrics) {
      [
        activeMetrics.return1Y,
        activeMetrics.cagr3Y,
        activeMetrics.cagr5Y,
        activeMetrics.annualisedVolatilityPct,
        activeMetrics.sharpeRatio,
        activeMetrics.drawdown.maxDrawdownPct,
        activeMetrics.beta,
        activeMetrics.jensensAlphaPct,
      ].forEach((v) => {
        if (v !== null && Number.isFinite(v)) groundedValues.push(Number(v.toFixed(2)), Number(v.toFixed(1)));
      });
    }
    const result = validateAiCommentaryNumbers(draftComment || preliminaryView, groundedValues);
    setGuardCheck({
      passed: result.isGrounded,
      flaggedNumbers: result.unsupportedNumbers,
      message: result.isGrounded
        ? 'All numeric claims match the verified calculation context.'
        : `Flagged ${result.unsupportedNumbers.length} unverified numeric claim(s): ${result.unsupportedNumbers.join(', ')}. Verify against source metrics before publishing.`,
    });
  };

  const handleSave = () => {
    if (!activeStrategy || isReadOnly) return;
    const record: AnalystFindingRecord = {
      strategyId: activeStrategy.strategyId,
      disposition,
      researchRationale: rationale,
      quantitativeStrengths: strengths,
      quantitativeWeaknesses: weaknesses,
      costConsiderations: existingFinding?.costConsiderations || '',
      marketExposure: existingFinding?.marketExposure || '',
      downsideConsiderations: existingFinding?.downsideConsiderations || '',
      benchmarkRelativeFindings: existingFinding?.benchmarkRelativeFindings || '',
      concentrationNotes: existingFinding?.concentrationNotes || '',
      currencyConsiderations: existingFinding?.currencyConsiderations || '',
      keyUncertainties: uncertainties,
      missingDocuments: missingDocs,
      preliminaryView,
      requiredQualitativeInvestigation: existingFinding?.requiredQualitativeInvestigation || '',
      approvedByAnalyst: true,
      updatedAt: new Date().toISOString(),
    };
    onSaveFinding(record);
    setFeedback(`Saved analyst finding for ${activeStrategy.officialName}.`);
    setTimeout(() => setFeedback(null), 2600);
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-orange-400">
          Phase 3 · Analyst Judgement &amp; Preliminary Due Diligence
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
          Research Findings &amp; DDQ Log
        </h1>
        <p className="text-xs text-[#5A5D64] dark:text-[#A3A6AE] mt-1 max-w-3xl">
          Records structured human analyst judgement alongside auto-generated Due Diligence Questions triggered strictly by observed metrics and evidence gaps. No manager responses are fabricated.
        </p>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Analyst Finding Editor */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl font-bold">Strategy Preliminary Finding</h2>
          {state.strategies.length > 0 && (
            <select
              aria-label="Select strategy for analyst finding"
              value={activeStrategy?.strategyId || ''}
              onChange={(e) => handleSelectStrategy(e.target.value)}
              className="border border-[#1C1D1F]/30 bg-transparent px-2.5 py-1.5"
            >
              {state.strategies.map((s) => (
                <option key={s.strategyId} value={s.strategyId}>
                  {s.officialName}
                </option>
              ))}
            </select>
          )}
        </div>

        {!activeStrategy ? (
          <div className="border border-dashed border-[#1C1D1F]/25 p-6 text-center text-[#5A5D64]">
            No strategies have been imported into this workspace yet. Import verified strategies in the Data Import Hub to author analyst findings.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Preliminary Disposition</span>
              <select
                value={disposition}
                disabled={isReadOnly}
                onChange={(e) => setDisposition(e.target.value as AnalystDisposition)}
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] px-2.5 py-2"
              >
                {DISPOSITION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Missing Documents</span>
              <input
                type="text"
                value={missingDocs}
                disabled={isReadOnly}
                onChange={(e) => setMissingDocs(e.target.value)}
                placeholder="e.g. Latest KIID, FCA Register confirmation, full holdings CSV"
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] px-2.5 py-2"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Preliminary Research View</span>
              <textarea
                rows={2}
                value={preliminaryView}
                disabled={isReadOnly}
                onChange={(e) => setPreliminaryView(e.target.value)}
                placeholder="Document your balanced preliminary conclusion — separate fact from hypothesis."
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Quantitative Strengths</span>
              <textarea
                rows={2}
                value={strengths}
                disabled={isReadOnly}
                onChange={(e) => setStrengths(e.target.value)}
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Quantitative Weaknesses &amp; Risks</span>
              <textarea
                rows={2}
                value={weaknesses}
                disabled={isReadOnly}
                onChange={(e) => setWeaknesses(e.target.value)}
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Key Uncertainties</span>
              <textarea
                rows={2}
                value={uncertainties}
                disabled={isReadOnly}
                onChange={(e) => setUncertainties(e.target.value)}
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[9.5px] uppercase text-[#5A5D64] block">Research Rationale</span>
              <textarea
                rows={2}
                value={rationale}
                disabled={isReadOnly}
                onChange={(e) => setRationale(e.target.value)}
                className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
              />
            </label>
            {!isReadOnly && (
              <div className="md:col-span-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="border border-[#0F4C81] bg-[#0F4C81] text-white px-4 py-2 font-mono text-[10px] font-bold uppercase"
                >
                  Save Analyst Finding
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI / Draft Commentary Numeric Grounding Guard */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold">Commentary Numeric Verification Guard</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Checks draft narrative commentary (including AI-assisted drafts) against verified calculated metrics to block ungrounded numeric claims.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunNumericGuard}
            className="border border-[#9A3412] text-[#9A3412] dark:text-orange-400 dark:border-orange-400 px-3 py-1.5 font-mono text-[10px] font-bold uppercase hover:bg-orange-50 dark:hover:bg-orange-950/30"
          >
            Verify Numbers
          </button>
        </div>
        <textarea
          rows={2}
          value={draftComment}
          onChange={(e) => setDraftComment(e.target.value)}
          placeholder="Paste draft research commentary containing percentages or ratios (e.g. 'Strategy returned 14.2% with -22.5% drawdown') to validate numeric grounding..."
          className="w-full border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] p-2.5"
        />
        {guardCheck && (
          <div
            role="status"
            className={`border px-3 py-2 text-xs ${
              guardCheck.passed
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200'
                : 'border-red-700 bg-red-50 text-red-900 dark:bg-red-950/35 dark:text-red-200'
            }`}
          >
            {guardCheck.message}
          </div>
        )}
      </section>

      {/* Auto-generated Due Diligence Questions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold">Due Diligence Questions ({ddqs.length})</h2>
          <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">
            Triggered strictly by observed metrics &amp; gaps
          </span>
        </div>
        <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
          <table className="w-full text-left text-xs border-collapse min-w-[740px]">
            <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
              <tr>
                <th className="p-2.5">Category</th>
                <th className="p-2.5">Priority</th>
                <th className="p-2.5">Question &amp; Triggering Evidence</th>
                <th className="p-2.5">Required Document</th>
                <th className="p-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
              {ddqs.map((q) => (
                <tr key={q.questionId}>
                  <td className="p-2.5 font-mono text-[9.5px] uppercase text-[#5A5D64]">{q.category}</td>
                  <td className="p-2.5 font-mono text-[9.5px] font-bold uppercase">{q.priority}</td>
                  <td className="p-2.5 max-w-md">
                    <p className="font-medium">{q.question}</p>
                    <p className="text-[10.5px] text-[#5A5D64] dark:text-[#A3A6AE] mt-0.5">Trigger: {q.triggeringEvidence}</p>
                  </td>
                  <td className="p-2.5 text-[#5A5D64] dark:text-[#A3A6AE]">{q.requiredDocument}</td>
                  <td className="p-2.5">
                    {isReadOnly ? (
                      <span className="font-mono text-[9.5px] uppercase">{q.answerStatus}</span>
                    ) : (
                      <select
                        aria-label={`DDQ status for ${q.questionId}`}
                        value={q.answerStatus}
                        onChange={(e) => onUpdateDdqStatus(q.questionId, e.target.value as DueDiligenceQuestion['answerStatus'])}
                        className="border border-[#1C1D1F]/30 bg-white dark:bg-[#141416] px-2 py-1 font-mono text-[9.5px] uppercase"
                      >
                        <option value="Open">Open</option>
                        <option value="Requested">Requested</option>
                        <option value="Partially Answered">Partially Answered</option>
                        <option value="Answered">Answered</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
              {ddqs.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-[#5A5D64]">
                    No strategy-specific DDQs triggered yet. Once strategies are imported, missing evidence, OCF gaps, or large drawdowns automatically generate prioritized questions here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default ResearchFindingsView;

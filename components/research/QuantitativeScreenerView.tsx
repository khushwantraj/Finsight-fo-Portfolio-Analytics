import React, { useMemo, useState } from 'react';
import type {
  FunnelStageKey,
  MissingDataPolicy,
  ResearchCurrency,
  ResearchWorkspaceState,
  ReturnFrequency,
  ScreeningCriterion,
  ScreeningLogicGroup,
  ScreeningMethodology,
  ScreeningMetricId,
  ScreeningOperator,
  ScreeningRunSnapshot,
} from '../../types/research';
import { RESEARCH_CURRENCIES, generateResearchId } from '../../utils/researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from '../../utils/research/researchQuality';
import {
  METRIC_META,
  createScreeningTemplates,
  runQuantitativeScreen,
} from '../../utils/research/screeningEngine';

interface QuantitativeScreenerViewProps {
  state: ResearchWorkspaceState;
  activeRun: ScreeningRunSnapshot | null;
  onSaveMethodology: (m: ScreeningMethodology) => void;
  onExecuteRun: (run: ScreeningRunSnapshot) => void;
  onOpenResults: () => void;
  onOpenSensitivity: () => void;
  onOpenDataQuality: () => void;
}

const OPERATORS: Array<{ id: ScreeningOperator; label: string }> = [
  { id: 'gte', label: '≥' },
  { id: 'gt', label: '>' },
  { id: 'lte', label: '≤' },
  { id: 'lt', label: '<' },
  { id: 'eq', label: '=' },
  { id: 'neq', label: '≠' },
  { id: 'between', label: 'Between' },
  { id: 'outside', label: 'Outside' },
  { id: 'is_available', label: 'Is available' },
  { id: 'is_missing', label: 'Is missing' },
  { id: 'is_verified', label: 'Is verified' },
  { id: 'is_not_verified', label: 'Not verified' },
  { id: 'in_categories', label: 'In categories' },
  { id: 'not_in_categories', label: 'Not in categories' },
  { id: 'above_peer_median', label: 'Above peer median' },
  { id: 'below_peer_median', label: 'Below peer median' },
  { id: 'top_percentile', label: 'Top X%' },
  { id: 'bottom_percentile', label: 'Bottom X%' },
  { id: 'above_benchmark', label: 'Above benchmark' },
  { id: 'below_benchmark', label: 'Below benchmark' },
];

const METRIC_IDS = Object.keys(METRIC_META) as ScreeningMetricId[];

const QuantitativeScreenerView: React.FC<QuantitativeScreenerViewProps> = ({
  state,
  activeRun,
  onSaveMethodology,
  onExecuteRun,
  onOpenResults,
  onOpenSensitivity,
  onOpenDataQuality,
}) => {
  const templates = useMemo(() => createScreeningTemplates(), []);
  const allMethodologies = useMemo(() => {
    const saved = state.methodologies || [];
    return saved.length > 0 ? [...saved, ...templates.filter((t) => !saved.some((s) => s.methodologyId === t.methodologyId))] : templates;
  }, [state.methodologies, templates]);

  const initialMethod =
    allMethodologies.find((m) => m.methodologyId === state.activeMethodologyId) || allMethodologies[0];

  const [draft, setDraft] = useState<ScreeningMethodology>(() => JSON.parse(JSON.stringify(initialMethod)));
  const [asOfDate, setAsOfDate] = useState(() => {
    const dates = computeResearchDateSummary(state);
    return dates.latestNavDate || new Date().toISOString().slice(0, 10);
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const audit = useMemo(() => computeResearchAudit(state), [state]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2800);
  };

  const updateGroup = (
    group: ScreeningLogicGroup,
    targetGroupId: string,
    updater: (g: ScreeningLogicGroup) => ScreeningLogicGroup
  ): ScreeningLogicGroup => {
    if (group.groupId === targetGroupId) return updater(group);
    return {
      ...group,
      nestedGroups: (group.nestedGroups || []).map((ng) => updateGroup(ng, targetGroupId, updater)),
    };
  };

  const handleLoadTemplate = (id: string) => {
    const found = allMethodologies.find((m) => m.methodologyId === id);
    if (!found) return;
    setDraft(JSON.parse(JSON.stringify(found)));
    notify(`Loaded methodology: "${found.name}".`);
  };

  const handleRun = (saveSnapshotNote?: string) => {
    try {
      const run = runQuantitativeScreen({
        state,
        methodology: draft,
        asOfDate,
        note: saveSnapshotNote,
        requireOverrideJustification: true,
      });
      onExecuteRun(run);
      notify(
        `Executed screen: ${run.passedCount} passed · ${run.excludedCount} excluded · ${run.insufficientDataCount} insufficient · ${run.pendingReviewCount} pending (${run.universeCount} total).`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to execute screen. Check mandatory rule overrides.');
    }
  };

  const handleSave = () => {
    const saved: ScreeningMethodology = {
      ...draft,
      isTemplate: false,
      version: draft.isTemplate ? 1 : draft.version + 1,
      methodologyId: draft.isTemplate ? generateResearchId('meth') : draft.methodologyId,
      updatedAt: new Date().toISOString(),
    };
    onSaveMethodology(saved);
    setDraft(saved);
    notify(`Saved methodology "${saved.name}" v${saved.version}.`);
  };

  const renderGroup = (group: ScreeningLogicGroup, depth = 0) => (
    <div
      key={group.groupId}
      className={`border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 p-3 space-y-2.5 ${
        depth === 0 ? 'bg-white dark:bg-[#1C1D20]' : 'bg-[#F7F5F0] dark:bg-[#141416] ml-3 sm:ml-6'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">
            {depth === 0 ? 'Root Logic Group' : 'Nested Logic Group'}
          </span>
          <select
            aria-label="Group boolean logic"
            value={group.logic}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                rootGroup: updateGroup(prev.rootGroup, group.groupId, (g) => ({
                  ...g,
                  logic: e.target.value as 'AND' | 'OR',
                })),
              }))
            }
            className="border border-[#0F4C81] bg-white dark:bg-[#1C1D20] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0F4C81] dark:text-sky-400"
          >
            <option value="AND">ALL rules (AND)</option>
            <option value="OR">ANY rule (OR)</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5 font-mono text-[9.5px] uppercase">
          <button
            type="button"
            onClick={() => {
              const newCrit: ScreeningCriterion = {
                criterionId: generateResearchId('c'),
                label: 'New Rule',
                metric: 'ongoingChargesPct',
                operator: 'lte',
                value: 1.5,
                stage: 'cost',
                mandatory: true,
                enabled: true,
                missingPolicy: 'insufficient_data',
                rationale: 'Analyst criterion',
                isAnalystAssumption: true,
              };
              setDraft((prev) => ({
                ...prev,
                rootGroup: updateGroup(prev.rootGroup, group.groupId, (g) => ({
                  ...g,
                  criteria: [...g.criteria, newCrit],
                })),
              }));
            }}
            className="border border-[#0F4C81] text-[#0F4C81] dark:text-sky-400 px-2 py-1"
          >
            + Add Rule
          </button>
          <button
            type="button"
            onClick={() => {
              const ng: ScreeningLogicGroup = {
                groupId: generateResearchId('grp'),
                logic: group.logic === 'AND' ? 'OR' : 'AND',
                criteria: [],
                nestedGroups: [],
              };
              setDraft((prev) => ({
                ...prev,
                rootGroup: updateGroup(prev.rootGroup, group.groupId, (g) => ({
                  ...g,
                  nestedGroups: [...(g.nestedGroups || []), ng],
                })),
              }));
            }}
            className="border border-[#1C1D1F]/35 px-2 py-1"
          >
            + Nested Group
          </button>
        </div>
      </div>

      {group.criteria.length === 0 ? (
        <p className="text-[11px] text-[#5A5D64]">No criteria in this group yet. Click <strong>+ Add Rule</strong>.</p>
      ) : (
        <div className="space-y-2">
          {group.criteria.map((c) => {
            const meta = METRIC_META[c.metric];
            const needsNoVal = ['is_available', 'is_missing', 'is_verified', 'is_not_verified', 'above_peer_median', 'below_peer_median', 'above_benchmark', 'below_benchmark'].includes(c.operator);
            const needsUpper = c.operator === 'between' || c.operator === 'outside';
            const needsCats = c.operator === 'in_categories' || c.operator === 'not_in_categories';

            const patchCrit = (patch: Partial<ScreeningCriterion>) => {
              setDraft((prev) => ({
                ...prev,
                rootGroup: updateGroup(prev.rootGroup, group.groupId, (g) => ({
                  ...g,
                  criteria: g.criteria.map((item) => (item.criterionId === c.criterionId ? { ...item, ...patch } : item)),
                })),
              }));
            };

            return (
              <div
                key={c.criterionId}
                className={`border p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs ${
                  c.enabled ? 'border-[#1C1D1F]/20 bg-[#F7F5F0]/60 dark:bg-[#141416]' : 'border-dashed border-[#1C1D1F]/20 opacity-60'
                }`}
              >
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={c.enabled}
                    aria-label={`Enable rule ${c.label}`}
                    onChange={(e) => patchCrit({ enabled: e.target.checked })}
                  />
                  <input
                    value={c.label}
                    onChange={(e) => patchCrit({ label: e.target.value })}
                    aria-label="Rule label"
                    className="w-full border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px]"
                  />
                </div>
                <select
                  aria-label="Metric"
                  value={c.metric}
                  onChange={(e) => {
                    const mId = e.target.value as ScreeningMetricId;
                    patchCrit({ metric: mId, stage: METRIC_META[mId].stage });
                  }}
                  className="md:col-span-2 border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px]"
                >
                  {METRIC_IDS.map((mId) => (
                    <option key={mId} value={mId}>{METRIC_META[mId].label}</option>
                  ))}
                </select>
                <select
                  aria-label="Operator"
                  value={c.operator}
                  onChange={(e) => patchCrit({ operator: e.target.value as ScreeningOperator })}
                  className="md:col-span-2 border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px]"
                >
                  {OPERATORS.map((op) => <option key={op.id} value={op.id}>{op.label}</option>)}
                </select>
                <div className="md:col-span-2 flex gap-1">
                  {needsCats ? (
                    <input
                      value={(c.categories || []).join(', ')}
                      onChange={(e) => patchCrit({ categories: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
                      placeholder="Cat1, Cat2"
                      className="w-full border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px]"
                    />
                  ) : !needsNoVal ? (
                    <>
                      <input
                        type={meta.kind === 'number' || c.operator === 'top_percentile' || c.operator === 'bottom_percentile' ? 'number' : 'text'}
                        step="0.05"
                        value={c.value ?? ''}
                        onChange={(e) =>
                          patchCrit({
                            value: meta.kind === 'number' || c.operator === 'top_percentile' || c.operator === 'bottom_percentile'
                              ? e.target.value === '' ? undefined : Number(e.target.value)
                              : e.target.value,
                          })
                        }
                        placeholder="Threshold"
                        className="w-full border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px] font-mono"
                      />
                      {needsUpper && (
                        <input
                          type="number"
                          step="0.05"
                          value={c.upperValue ?? ''}
                          onChange={(e) => patchCrit({ upperValue: e.target.value === '' ? undefined : Number(e.target.value) })}
                          placeholder="Max"
                          className="w-full border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[11px] font-mono"
                        />
                      )}
                    </>
                  ) : (
                    <span className="font-mono text-[10px] text-[#5A5D64]">—</span>
                  )}
                </div>
                <select
                  aria-label="Missing data policy"
                  value={c.missingPolicy}
                  onChange={(e) => patchCrit({ missingPolicy: e.target.value as MissingDataPolicy })}
                  className="md:col-span-2 border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] px-1.5 py-1 text-[10.5px]"
                >
                  <option value="insufficient_data">Missing → Insufficient</option>
                  <option value="exclude">Missing → Exclude</option>
                  <option value="pending_review">Missing → Review</option>
                  <option value="ignore_pass">Missing → Ignore</option>
                </select>
                <div className="md:col-span-1 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    title="Remove rule"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        rootGroup: updateGroup(prev.rootGroup, group.groupId, (g) => ({
                          ...g,
                          criteria: g.criteria.filter((item) => item.criterionId !== c.criterionId),
                        })),
                      }))
                    }
                    className="border border-red-700/40 text-red-700 px-1.5 py-0.5 font-mono text-[10px]"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(group.nestedGroups || []).map((ng) => renderGroup(ng, depth + 1))}
    </div>
  );

  // Reconciled KPI counts (fallback to 0 / universe count before first run)
  const kpis = [
    { label: 'Total Strategies', value: activeRun?.universeCount ?? state.strategies.length, onClick: () => handleRun() },
    { label: 'Share Classes', value: activeRun?.shareClassCount ?? state.shareClasses.length, onClick: () => handleRun() },
    { label: 'Passed Screen', value: activeRun?.passedCount ?? 0, onClick: onOpenResults, cls: 'text-emerald-700 dark:text-emerald-400' },
    { label: 'Excluded', value: activeRun?.excludedCount ?? 0, onClick: onOpenResults, cls: 'text-red-700 dark:text-red-400' },
    { label: 'Insufficient Data', value: activeRun?.insufficientDataCount ?? 0, onClick: onOpenResults, cls: 'text-amber-700 dark:text-amber-400' },
    { label: 'Pending Review', value: activeRun?.pendingReviewCount ?? 0, onClick: onOpenResults },
    { label: 'Pass Rate', value: activeRun?.passRatePct != null ? `${activeRun.passRatePct}%` : 'N/A', onClick: onOpenResults },
    { label: 'Avg Completeness', value: activeRun?.avgCompletenessPct != null ? `${activeRun.avgCompletenessPct}%` : 'N/A', onClick: onOpenDataQuality },
    { label: 'Benchmark Coverage', value: activeRun?.benchmarkCoverageCount ?? 0, onClick: onOpenResults },
    { label: 'FX Coverage', value: activeRun?.fxCoverageCount ?? 0, onClick: onOpenResults },
    { label: 'Saved Runs', value: (state.screeningRuns || []).length, onClick: onOpenResults },
    { label: 'Audit Findings', value: audit.summary.totalFindings, onClick: onOpenDataQuality, cls: audit.summary.totalFindings > 0 ? 'text-[#9A3412] dark:text-[#EA580C]' : '' },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Phase 2.5 // Point-in-Time &amp; Strategy-Level Deduplicated Screening Engine
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Quantitative Fund Screener</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleSave} className="border border-[#1C1D1F] px-3 py-2 font-mono text-[10px] font-bold uppercase">
            Save Methodology
          </button>
          <button type="button" onClick={() => handleRun()} className="border border-[#0F4C81] bg-[#0F4C81] hover:bg-[#0B3A63] text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase">
            Run Quantitative Screen
          </button>
          <button type="button" onClick={onOpenSensitivity} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">
            Sensitivity Analysis
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* 12 Reconciled KPI Summary Cards */}
      <section aria-label="Screener KPI summary" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {kpis.map((k) => (
          <button key={k.label} type="button" onClick={k.onClick} className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-2.5 text-left hover:border-[#0F4C81]">
            <p className="font-mono text-[9px] uppercase text-[#5A5D64] leading-tight">{k.label}</p>
            <p className={`font-serif text-2xl font-bold tabular-nums mt-1 ${k.cls || ''}`}>{k.value}</p>
          </button>
        ))}
      </section>

      {/* Run Parameters & 7 Editable Templates */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <label className="space-y-1 lg:col-span-2">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Template / Saved Methodology (7 built-in)</span>
            <select value={draft.methodologyId} onChange={(e) => handleLoadTemplate(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              {allMethodologies.map((m) => (
                <option key={m.methodologyId} value={m.methodologyId}>
                  {m.name} {m.isTemplate ? '(Template)' : `(v${m.version})`}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">As-Of Date</span>
            <input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Reporting CCY</span>
            <select value={draft.reportingCurrency} onChange={(e) => setDraft({ ...draft, reportingCurrency: e.target.value as ResearchCurrency })} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Frequency</span>
            <select value={draft.frequency} onChange={(e) => setDraft({ ...draft, frequency: e.target.value as ReturnFrequency })} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="daily">Daily (252)</option>
              <option value="weekly">Weekly (52)</option>
              <option value="monthly">Monthly (12)</option>
              <option value="quarterly">Quarterly (4)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Risk-Free Rate (%)</span>
            <input
              type="number"
              step="0.05"
              value={draft.riskFreeRatePct ?? ''}
              onChange={(e) => setDraft({ ...draft, riskFreeRatePct: e.target.value === '' ? null : Number(e.target.value) })}
              placeholder="Blank = N/A"
              className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Methodology Name</span>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Benchmark (Registered)</span>
            <select value={draft.benchmarkId || ''} onChange={(e) => setDraft({ ...draft, benchmarkId: e.target.value || undefined })} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">None selected (benchmark metrics = N/A)</option>
              {(state.benchmarks || []).map((b) => (
                <option key={b.benchmarkId} value={b.benchmarkId}>{b.name} {b.isProxy ? '[Proxy]' : ''}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Phase 2.5 Governance Alerts: FX Availability & Mandatory Rule Override */}
      {(() => {
        const ukAccessDisabled = draft.rootGroup.criteria.some(
          (c) => c.metric === 'accessibilityStatus' && c.mandatory && !c.enabled
        );
        const needsFx = draft.reportingCurrency !== 'INR' && state.strategies.length > 0;
        const hasFx = (state.historicalFx || []).some(
          (r) =>
            (r.base === draft.reportingCurrency && r.quote === 'INR') ||
            (r.base === 'INR' && r.quote === draft.reportingCurrency)
        );
        return (
          <>
            {needsFx && !hasFx && (
              <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200">
                <strong>Historical FX Missing ({draft.reportingCurrency}/INR):</strong> No verified historical FX observations exist for {draft.reportingCurrency} vs INR. All reporting-currency return, risk, and ratio metrics will evaluate as <strong>N/A</strong> (never substituted with native INR figures).
              </div>
            )}
            {ukAccessDisabled && (
              <div className="border-l-4 border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-950 dark:text-red-200 space-y-2">
                <p>
                  <strong>Mandatory UK Accessibility Rule Disabled — Modified From Template:</strong> Disabling the investor eligibility check allows unverified or restricted funds to advance through quantitative screening.
                </p>
                <input
                  value={draft.mandatoryOverrideJustification || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      modifiedFromTemplate: true,
                      mandatoryOverrideJustification: e.target.value,
                    })
                  }
                  placeholder="Optional analyst justification for bypassing UK accessibility check..."
                  className="w-full border border-red-700/40 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 text-xs text-[#1C1D1F] dark:text-[#F3EFE6]"
                />
              </div>
            )}
          </>
        );
      })()}

      {/* Visual Nested AND/OR Screening Methodology Builder */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-bold">Visual Screening Methodology Builder</h2>
          <span className="font-mono text-[10px] uppercase text-[#5A5D64]">
            Engine v2.5.0 · Point-in-time evaluation · Missing metrics never coerced to zero
          </span>
        </div>
        {renderGroup(draft.rootGroup)}
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => handleRun('Immutable frozen screening snapshot')} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase">
          Execute &amp; Freeze Snapshot
        </button>
        <button
          type="button"
          onClick={() => {
            const dup = { ...JSON.parse(JSON.stringify(draft)), methodologyId: generateResearchId('meth'), name: `${draft.name} (Copy)`, isTemplate: false, version: 1 };
            setDraft(dup);
            onSaveMethodology(dup);
            notify('Duplicated methodology.');
          }}
          className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase"
        >
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(JSON.parse(JSON.stringify(templates[0])));
            notify('Reset to UK–India flagship template.');
          }}
          className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase"
        >
          Reset to Default Template
        </button>
        {activeRun && (
          <button type="button" onClick={onOpenResults} className="border border-emerald-700 text-emerald-800 dark:text-emerald-300 px-3 py-2 font-mono text-[10px] font-bold uppercase">
            View Latest Run Results ({activeRun.passedCount} Passed) →
          </button>
        )}
      </div>

      {/* Note about stage mapping */}
      <p className="text-[11px] text-[#5A5D64]">
        Funnel stages are auto-assigned by metric type ({(['eligibility', 'history_coverage', 'cost', 'performance', 'risk'] as FunnelStageKey[]).join(' → ')}). Each strategy is evaluated once using its representative share class (preferring Direct Growth) to eliminate double-counting.
      </p>
    </div>
  );
};

export default QuantitativeScreenerView;

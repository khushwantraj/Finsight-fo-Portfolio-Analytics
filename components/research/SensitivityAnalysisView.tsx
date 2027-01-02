import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ResearchWorkspaceState,
  ScreeningCriterion,
  ScreeningRunSnapshot,
} from '../../types/research';
import {
  runSingleVarSensitivity,
  runTwoVarSensitivity,
} from '../../utils/research/screeningEngine';

interface SensitivityAnalysisViewProps {
  state: ResearchWorkspaceState;
  activeRun: ScreeningRunSnapshot | null;
  onOpenScreener: () => void;
}

function listNumericCriteria(run: ScreeningRunSnapshot): ScreeningCriterion[] {
  const out: ScreeningCriterion[] = [];
  const walk = (g: ScreeningRunSnapshot['methodologyCopy']['rootGroup']) => {
    for (const c of g.criteria) {
      if (typeof c.value === 'number' && ['gt', 'gte', 'lt', 'lte'].includes(c.operator)) {
        out.push(c);
      }
    }
    for (const ng of g.nestedGroups || []) walk(ng);
  };
  walk(run.methodologyCopy.rootGroup);
  return out;
}

const SensitivityAnalysisView: React.FC<SensitivityAnalysisViewProps> = ({
  state,
  activeRun,
  onOpenScreener,
}) => {
  const run = activeRun || (state.screeningRuns && state.screeningRuns[0]) || null;
  const numericCriteria = useMemo(() => (run ? listNumericCriteria(run) : []), [run]);

  const [primaryId, setPrimaryId] = useState(numericCriteria[0]?.criterionId || '');
  const [secondaryId, setSecondaryId] = useState(numericCriteria[1]?.criterionId || numericCriteria[0]?.criterionId || '');

  const primaryCrit = numericCriteria.find((c) => c.criterionId === primaryId) || numericCriteria[0];
  const secondaryCrit = numericCriteria.find((c) => c.criterionId === secondaryId) || numericCriteria[1] || numericCriteria[0];

  const makeSteps = (baseVal: number) => {
    const multipliers = [0.6, 0.8, 1.0, 1.2, 1.4];
    return Array.from(new Set(multipliers.map((m) => Math.round(baseVal * m * 100) / 100))).sort((a, b) => a - b);
  };

  const singleVar = useMemo(() => {
    if (!run || !primaryCrit || typeof primaryCrit.value !== 'number') return [];
    return runSingleVarSensitivity({
      state,
      baseMethodology: run.methodologyCopy,
      baseRun: run,
      criterionId: primaryCrit.criterionId,
      thresholds: makeSteps(primaryCrit.value),
    });
  }, [run, state, primaryCrit]);

  const twoVar = useMemo(() => {
    if (!run || !primaryCrit || !secondaryCrit || typeof primaryCrit.value !== 'number' || typeof secondaryCrit.value !== 'number') return [];
    if (primaryCrit.criterionId === secondaryCrit.criterionId) return [];
    return runTwoVarSensitivity({
      state,
      baseMethodology: run.methodologyCopy,
      asOfDate: run.asOfDate,
      rowCriterionId: primaryCrit.criterionId,
      rowThresholds: makeSteps(primaryCrit.value),
      colCriterionId: secondaryCrit.criterionId,
      colThresholds: makeSteps(secondaryCrit.value),
    });
  }, [run, state, primaryCrit, secondaryCrit]);

  if (!run || numericCriteria.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-3">
          Screening Sensitivity Analysis
        </h1>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-8 text-center space-y-3 text-xs">
          <p className="font-serif text-xl font-bold">Run a screen with at least one numeric rule first</p>
          <p className="text-[#5A5D64]">Sensitivity sweeps evaluate how changing numeric thresholds (e.g. OCF, history, drawdown) alters the qualifying count and Jaccard shortlist stability.</p>
          <button type="button" onClick={onOpenScreener} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-4 py-2 font-mono text-[10.5px] font-bold uppercase">
            Open Quantitative Screener
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
          Shortlist Robustness &amp; Jaccard Stability // Run {run.runId}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Sensitivity Analysis</h1>
      </header>

      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Primary Numeric Threshold</span>
          <select value={primaryCrit?.criterionId || ''} onChange={(e) => setPrimaryId(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {numericCriteria.map((c) => (
              <option key={c.criterionId} value={c.criterionId}>{c.label} (base: {c.value})</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Secondary Threshold (for Heatmap)</span>
          <select value={secondaryCrit?.criterionId || ''} onChange={(e) => setSecondaryId(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {numericCriteria.map((c) => (
              <option key={c.criterionId} value={c.criterionId}>{c.label} (base: {c.value})</option>
            ))}
          </select>
        </label>
      </section>

      {/* Single-Variable Sweep */}
      <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl font-bold">Single-Variable Sweep: {primaryCrit?.label}</h2>
          <span className="font-mono text-[10px] uppercase text-[#5A5D64]">
            Engine v{run.engineVersion || '2.5.0'} · Base Qualifying: {run.passedCount}
          </span>
        </div>
        {singleVar.some((p) => p.jaccardSimilarity === null) && (
          <div className="border border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-[11px] text-amber-950 dark:text-amber-200">
            <strong>Empty-Set Stability Notice (N/A):</strong> When both the baseline run and the swept threshold yield <strong>0 qualifying strategies</strong>, Jaccard shortlist similarity is mathematically undefined (<code>0/0</code>) and reported as <strong>N/A</strong> — never 100%.
          </div>
        )}
        {singleVar.length > 0 && singleVar.every((p) => p.isNonBinding) && (
          <div className="border border-sky-700/50 bg-sky-50 dark:bg-sky-950/30 px-3 py-2 text-[11px] text-sky-950 dark:text-sky-200">
            <strong>Non-Binding Criterion:</strong> Varying this threshold did not change the qualifying count across the tested range (other mandatory rules or missing data dominate the screen).
          </div>
        )}
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={singleVar} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
              <CartesianGrid strokeDasharray="2 2" stroke="rgba(100,116,139,0.2)" />
              <XAxis dataKey="threshold" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="qualifyingCount" name="Qualifying Strategies" stroke="#0F4C81" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono tabular-nums">
            <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/20 text-left text-[10px] uppercase">
              <tr>
                <th className="px-2 py-1.5">Threshold</th>
                <th className="px-2 py-1.5">Qualifying</th>
                <th className="px-2 py-1.5">Newly Included</th>
                <th className="px-2 py-1.5">Newly Excluded</th>
                <th className="px-2 py-1.5">Jaccard Stability</th>
                <th className="px-2 py-1.5 font-sans">Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1D1F]/10">
              {singleVar.map((p) => (
                <tr key={p.threshold}>
                  <td className="px-2 py-1.5 font-bold">{p.threshold}</td>
                  <td className="px-2 py-1.5">{p.qualifyingCount}</td>
                  <td className="px-2 py-1.5 text-emerald-700 dark:text-emerald-400">+{p.newlyIncludedIds.length}</td>
                  <td className="px-2 py-1.5 text-red-700 dark:text-red-400">−{p.newlyExcludedIds.length}</td>
                  <td className="px-2 py-1.5 font-bold">
                    {p.jaccardSimilarity === null ? (
                      <span className="text-amber-700 dark:text-amber-300" title="Both sets empty — mathematically undefined (0/0)">N/A</span>
                    ) : (
                      `${p.jaccardSimilarity.toFixed(1)}%`
                    )}
                  </td>
                  <td className="px-2 py-1.5 font-sans text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
                    {p.stabilityNote || (p.isNonBinding ? 'Non-binding across tested step' : 'Active binding threshold')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Variable Heatmap Matrix */}
      {primaryCrit && secondaryCrit && primaryCrit.criterionId === secondaryCrit.criterionId ? (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 text-xs text-[#5A5D64]">
          <strong className="text-[#1C1D1F] dark:text-[#F3EFE6]">Two-Variable Matrix Hidden:</strong> Select a different Secondary Threshold above to compare two independent criteria across a heatmap matrix.
        </section>
      ) : twoVar.length > 0 && (
        <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs overflow-x-auto">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-xl font-bold">
              Two-Variable Matrix: {primaryCrit?.label} (rows) × {secondaryCrit?.label} (cols)
            </h2>
            <span className="font-mono text-[10px] uppercase text-[#5A5D64]">
              Universe: {run.universeCount > 0 ? run.universeCount : '0 (N/A retention)'}
            </span>
          </div>
          <table className="w-full text-xs font-mono tabular-nums border-collapse">
            <thead>
              <tr className="bg-[#EFECE5] dark:bg-[#232428]">
                <th className="border border-[#1C1D1F]/15 px-2 py-1.5 text-left">Row \ Col</th>
                {twoVar[0].cells.map((cell) => (
                  <th key={cell.colVal} className="border border-[#1C1D1F]/15 px-2 py-1.5 text-center">{cell.colVal}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {twoVar.map((row) => (
                <tr key={row.rowVal}>
                  <td className="border border-[#1C1D1F]/15 px-2 py-1.5 font-bold bg-[#EFECE5]/50 dark:bg-[#232428]/50">{row.rowVal}</td>
                  {row.cells.map((cell) => {
                    const intensity = run.universeCount > 0 ? cell.qualifyingCount / run.universeCount : 0;
                    return (
                      <td
                        key={cell.colVal}
                        className="border border-[#1C1D1F]/15 px-2 py-2 text-center font-bold"
                        style={{ backgroundColor: `rgba(15, 76, 129, ${Math.min(0.65, 0.08 + intensity * 0.57)})` }}
                      >
                        {cell.qualifyingCount}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
};

export default SensitivityAnalysisView;

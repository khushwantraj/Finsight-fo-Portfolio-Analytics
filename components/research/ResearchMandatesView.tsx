import React, { useState } from 'react';
import type {
  InvestmentMandate,
  MandateStatus,
  ResearchCurrency,
  ResearchWorkspaceState,
} from '../../types/research';
import { RESEARCH_CURRENCIES, generateResearchId } from '../../utils/researchEngine';

interface ResearchMandatesViewProps {
  state: ResearchWorkspaceState;
  onCreateMandate: (m: InvestmentMandate) => void;
  onUpdateMandate: (m: InvestmentMandate, changeSummary: string) => void;
  onOpenFundDetail: (strategyId: string) => void;
}

const ResearchMandatesView: React.FC<ResearchMandatesViewProps> = ({
  state,
  onCreateMandate,
  onUpdateMandate,
  onOpenFundDetail,
}) => {
  const [selectedId, setSelectedId] = useState<string>(state.mandates[0]?.mandateId || '');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  // Create/Edit form state
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [question, setQuestion] = useState('');
  const [currency, setCurrency] = useState<ResearchCurrency>('GBP');
  const [horizon, setHorizon] = useState('Five years or longer');
  const [status, setStatus] = useState<MandateStatus>('Active');
  const [geography, setGeography] = useState('India');
  const [targetAssetClass, setTargetAssetClass] = useState('Equity');
  const [restrictions, setRestrictions] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const active = state.mandates.find((m) => m.mandateId === selectedId) || state.mandates[0];

  const startCreate = () => {
    setName('');
    setObjective('');
    setQuestion('');
    setCurrency(state.preferences.defaultCurrency);
    setHorizon('Five years or longer');
    setStatus('Draft');
    setGeography('');
    setTargetAssetClass('Equity');
    setRestrictions('');
    setCreating(true);
    setEditing(false);
  };

  const startEdit = (m: InvestmentMandate) => {
    setName(m.name);
    setObjective(m.researchObjective);
    setQuestion(m.researchQuestion);
    setCurrency(m.reportingCurrency);
    setHorizon(m.investmentHorizon);
    setStatus(m.status);
    setGeography(m.investmentGeography);
    setTargetAssetClass(m.targetAssetClass);
    setRestrictions(m.restrictions || '');
    setChangeSummary('');
    setEditing(true);
    setCreating(false);
  };

  const handleSaveCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !objective.trim()) return;
    const nowIso = new Date().toISOString();
    const base: Omit<InvestmentMandate, 'versions'> = {
      mandateId: generateResearchId('mnd'),
      name: name.trim(),
      researchObjective: objective.trim(),
      researchQuestion: question.trim() || 'Evaluate eligible funds against mandate criteria.',
      analystName: 'Independent Research Analyst',
      createdAt: nowIso,
      referenceDate: nowIso.split('T')[0],
      status,
      investmentHorizon: horizon,
      targetInvestorType: 'Defined mandate investor (non-KYC)',
      reportingCurrency: currency,
      investmentGeography: geography || 'Global',
      targetAssetClass,
      targetCategory: geography ? `${geography} ${targetAssetClass}` : targetAssetClass,
      investmentStyle: 'Active and passive strategies',
      objectiveType: 'Long-term capital appreciation',
      riskTolerance: 'Documented per mandate',
      restrictions: restrictions.trim() || undefined,
      permittedStructures: ['Mutual Fund', 'ETF', 'UCITS Fund'],
      requiredDocumentation: ['Official fund factsheet', 'Verified NAV series'],
      linkedStrategyIds: [],
      researchConsiderations: ['Verified fund identity', 'Transparent fees', 'Documented currency exposure'],
      updatedAt: nowIso,
    };
    const full: InvestmentMandate = {
      ...base,
      versions: [{ version: 1, createdAt: nowIso, changeSummary: 'Initial mandate created.', snapshot: base }],
    };
    onCreateMandate(full);
    setSelectedId(full.mandateId);
    setCreating(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !name.trim()) return;
    const nowIso = new Date().toISOString();
    const updated: InvestmentMandate = {
      ...active,
      name: name.trim(),
      researchObjective: objective.trim(),
      researchQuestion: question.trim(),
      reportingCurrency: currency,
      investmentHorizon: horizon,
      status,
      investmentGeography: geography,
      targetAssetClass,
      restrictions: restrictions.trim() || undefined,
      updatedAt: nowIso,
    };
    onUpdateMandate(updated, changeSummary.trim() || 'Updated mandate assumptions.');
    setEditing(false);
  };

  const handleDuplicate = (m: InvestmentMandate) => {
    const nowIso = new Date().toISOString();
    const rest = { ...m } as Omit<InvestmentMandate, 'versions'> & { versions?: unknown };
    delete rest.versions;
    const copy: InvestmentMandate = {
      ...rest,
      mandateId: generateResearchId('mnd'),
      name: `${m.name} (Copy)`,
      isFlagship: false,
      status: 'Draft',
      createdAt: nowIso,
      updatedAt: nowIso,
      versions: [{ version: 1, createdAt: nowIso, changeSummary: `Duplicated from ${m.name}`, snapshot: { ...rest, name: `${m.name} (Copy)`, isFlagship: false, status: 'Draft' } }],
    };
    onCreateMandate(copy);
    setSelectedId(copy.mandateId);
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Investment Assignments (Separate from Personal KYC)
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Investment Mandates</h1>
        </div>
        <button type="button" onClick={startCreate} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">
          + Create Mandate
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5">
        <aside className="space-y-2">
          {state.mandates.map((m) => (
            <button
              key={m.mandateId}
              type="button"
              onClick={() => {
                setSelectedId(m.mandateId);
                setCreating(false);
                setEditing(false);
              }}
              className={`w-full text-left border p-3 transition-colors ${
                active?.mandateId === m.mandateId && !creating
                  ? 'border-[#0F4C81] bg-white dark:bg-[#1C1D20] dark:border-sky-400'
                  : 'border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-[#EFECE5]/50 dark:bg-[#1C1D20]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">
                <span>{m.status}</span>
                <span>{m.reportingCurrency} · v{m.versions.length}</span>
              </div>
              <p className="font-serif text-lg font-bold leading-snug mt-1">{m.name}</p>
              {m.isFlagship && (
                <p className="font-mono text-[9px] uppercase text-[#9A3412] dark:text-[#EA580C] mt-1">Flagship Research Project</p>
              )}
            </button>
          ))}
        </aside>

        <div className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-5 space-y-4">
          {creating || editing ? (
            <form onSubmit={creating ? handleSaveCreate : handleSaveEdit} className="space-y-3 text-xs">
              <h2 className="font-serif text-2xl font-bold">{creating ? 'New Investment Mandate' : 'Edit Mandate (Creates New Version)'}</h2>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase">Mandate Name *</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2" />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase">Research Objective *</span>
                <textarea rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} required className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] p-2" />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase">Research Question</span>
                <textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] p-2" />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase">Reporting Currency</span>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value as ResearchCurrency)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-2">
                    {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase">Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as MandateStatus)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-2">
                    {(['Draft', 'Active', 'Under Review', 'Completed', 'Archived'] as MandateStatus[]).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase">Horizon</span>
                  <input value={horizon} onChange={(e) => setHorizon(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-2" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase">Restrictions &amp; Accessibility Rules</span>
                <textarea rows={2} value={restrictions} onChange={(e) => setRestrictions(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] p-2" />
              </label>
              {editing && (
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase">Change Summary (recorded in version history)</span>
                  <input value={changeSummary} onChange={(e) => setChangeSummary(e.target.value)} placeholder="Describe why assumptions changed..." className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2" />
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setCreating(false); setEditing(false); }} className="border border-[#1C1D1F]/35 px-4 py-2 font-mono text-[10px] uppercase">Cancel</button>
                <button type="submit" className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Save Mandate</button>
              </div>
            </form>
          ) : active ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C1D1F]/15 pb-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0F4C81] dark:text-sky-400">
                    {active.status} · Reporting Currency: {active.reportingCurrency} · Version {active.versions.length}
                  </span>
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold mt-1">{active.name}</h2>
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                  <button type="button" onClick={() => startEdit(active)} className="border border-[#1C1D1F]/35 px-2.5 py-1">Edit</button>
                  <button type="button" onClick={() => handleDuplicate(active)} className="border border-[#1C1D1F]/35 px-2.5 py-1">Duplicate</button>
                  <button type="button" onClick={() => onUpdateMandate({ ...active, status: 'Archived', updatedAt: new Date().toISOString() }, 'Archived mandate.')} className="border border-[#9A3412]/50 text-[#9A3412] px-2.5 py-1">Archive</button>
                  <button type="button" onClick={() => setShowVersions((v) => !v)} className="border border-[#1C1D1F]/35 px-2.5 py-1">
                    {showVersions ? 'Hide History' : `Versions (${active.versions.length})`}
                  </button>
                </div>
              </div>

              {active.disclaimer && (
                <div className="border border-[#9A3412]/50 bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-3 py-2 text-xs text-[#7C2D12] dark:text-[#FDBA74]">
                  {active.disclaimer}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-mono text-[10px] uppercase text-[#5A5D64]">Research Objective</p>
                  <p className="mt-0.5 leading-relaxed">{active.researchObjective}</p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-[#5A5D64]">Research Question</p>
                  <p className="mt-0.5 italic leading-relaxed">{active.researchQuestion}</p>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-[#1C1D1F]/10 pt-3">
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Horizon</dt><dd className="font-medium">{active.investmentHorizon}</dd></div>
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Geography</dt><dd className="font-medium">{active.investmentGeography}</dd></div>
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Target Asset Class</dt><dd className="font-medium">{active.targetAssetClass}</dd></div>
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Benchmark</dt><dd className="font-medium">{active.targetBenchmark || 'N/A'}</dd></div>
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Research Target</dt><dd className="font-medium">{active.targetStrategyRange || 'N/A'}</dd></div>
                  <div><dt className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Reporting Currency</dt><dd className="font-mono font-bold">{active.reportingCurrency} (separate from Personal)</dd></div>
                </dl>
                {active.restrictions && (
                  <div className="border-t border-[#1C1D1F]/10 pt-3">
                    <p className="font-mono text-[10px] uppercase text-[#5A5D64]">Accessibility &amp; Restrictions</p>
                    <p className="mt-0.5">{active.restrictions}</p>
                  </div>
                )}
                <div className="border-t border-[#1C1D1F]/10 pt-3">
                  <p className="font-mono text-[10px] uppercase text-[#5A5D64] mb-1.5">Linked Strategies ({active.linkedStrategyIds.length})</p>
                  {active.linkedStrategyIds.length === 0 ? (
                    <p className="text-[#5A5D64]">No verified strategies linked yet. Open any fund inside Fund Universe and click &ldquo;Link to Mandate&rdquo;.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {active.linkedStrategyIds.map((sid) => {
                        const s = state.strategies.find((st) => st.strategyId === sid);
                        return (
                          <button key={sid} type="button" onClick={() => onOpenFundDetail(sid)} className="border border-[#0F4C81]/40 px-2 py-1 text-[#0F4C81] dark:text-sky-400 hover:underline">
                            {s?.officialName || sid}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {showVersions && (
                <div className="border-t border-[#1C1D1F]/20 pt-3 space-y-2 text-xs">
                  <p className="font-mono text-[10px] font-bold uppercase">Immutable Mandate Version History</p>
                  {[...active.versions].reverse().map((v) => (
                    <div key={v.version} className="border border-[#1C1D1F]/15 p-2.5">
                      <p className="font-mono font-bold">v{v.version} · {v.createdAt.slice(0, 16).replace('T', ' ')} · {v.snapshot.reportingCurrency} · {v.snapshot.status}</p>
                      <p className="text-[#5A5D64] mt-0.5">{v.changeSummary}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default ResearchMandatesView;

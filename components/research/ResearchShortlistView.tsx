import React, { useState } from 'react';
import type {
  AnalystOverride,
  ResearchShortlist,
  ResearchShortlistItem,
  ResearchWorkspaceState,
} from '../../types/research';
import { buildSafeCsv, generateResearchId, triggerDownload } from '../../utils/researchEngine';

interface ResearchShortlistViewProps {
  state: ResearchWorkspaceState;
  onSaveShortlist: (shortlist: ResearchShortlist) => void;
  onOpenFundDetail: (strategyId: string, shareClassId?: string) => void;
}

const ResearchShortlistView: React.FC<ResearchShortlistViewProps> = ({
  state,
  onSaveShortlist,
  onOpenFundDetail,
}) => {
  const shortlists = state.shortlists || [];
  const [selectedId, setSelectedId] = useState(shortlists[0]?.shortlistId || '');
  const [newName, setNewName] = useState('');
  const [overrideTargetId, setOverrideTargetId] = useState<string | null>(null);
  const [overrideDecision, setOverrideDecision] = useState<AnalystOverride['overrideDecision']>('include_shortlist');
  const [overrideJustification, setOverrideJustification] = useState('');
  const [overrideEvidence, setOverrideEvidence] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const active = shortlists.find((s) => s.shortlistId === selectedId) || shortlists[0];
  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const nowIso = new Date().toISOString();
    const sl: ResearchShortlist = {
      shortlistId: generateResearchId('sl'),
      name: newName.trim(),
      asOfDate: nowIso.slice(0, 10),
      items: [],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveShortlist(sl);
    setSelectedId(sl.shortlistId);
    setNewName('');
    notify(`Created shortlist "${sl.name}".`);
  };

  const handleApplyOverride = (item: ResearchShortlistItem) => {
    if (!active || !overrideJustification.trim()) {
      notify('Justification is required to record an Analyst Override.');
      return;
    }
    const ov: AnalystOverride = {
      overrideId: generateResearchId('ov'),
      strategyId: item.strategyId,
      originalOutcome: item.originalOutcome,
      failedOrMissingRuleIds: [],
      overrideDecision,
      justification: overrideJustification.trim(),
      supportingEvidence: overrideEvidence.trim() || 'Analyst documented note',
      analyst: 'Khushwant Rajpurohit',
      createdAt: new Date().toISOString(),
    };
    onSaveShortlist({
      ...active,
      items: active.items.map((i) => (i.strategyId === item.strategyId ? { ...i, override: ov } : i)),
      updatedAt: new Date().toISOString(),
    });
    setOverrideTargetId(null);
    setOverrideJustification('');
    setOverrideEvidence('');
    notify('Analyst Override recorded (original quantitative outcome preserved untouched).');
  };

  const handleSnapshot = () => {
    if (!active) return;
    const nowIso = new Date().toISOString();
    onSaveShortlist({
      ...active,
      snapshots: [
        {
          snapshotId: generateResearchId('slsnap'),
          label: `Shortlist Freeze ${nowIso.slice(0, 10)}`,
          createdAt: nowIso,
          frozenItems: JSON.parse(JSON.stringify(active.items)),
        },
        ...active.snapshots,
      ],
      updatedAt: nowIso,
    });
    notify('Created immutable shortlist snapshot.');
  };

  const handleExportCsv = () => {
    if (!active) return;
    const csv = buildSafeCsv(
      ['Shortlist', 'StrategyID', 'OriginalOutcome', 'OverrideDecision', 'OverrideJustification', 'InclusionRationale', 'OutstandingQuestions'],
      active.items.map((i) => [
        active.name,
        i.strategyId,
        i.originalOutcome,
        i.override?.overrideDecision || 'None',
        i.override?.justification || '',
        i.inclusionRationale,
        i.outstandingQuestions,
      ])
    );
    triggerDownload(csv, `${active.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_shortlist.csv`, 'text/csv;charset=utf-8;');
    notify('Exported Research Shortlist CSV.');
  };

  return (
    <div className="space-y-6">
      <header className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
          Phase 2 Candidate Register // Overrides Preserve Original Quantitative Outcome
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Research Shortlist</h1>
      </header>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 text-xs">
        <aside className="space-y-3">
          <form onSubmit={handleCreate} className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3 space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase">New Shortlist</p>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Shortlist name..." className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <button type="submit" className="w-full border border-[#0F4C81] bg-[#0F4C81] text-white py-1.5 font-mono text-[10px] font-bold uppercase">Create Shortlist</button>
          </form>

          <div className="space-y-2">
            {shortlists.length === 0 ? (
              <p className="text-[#5A5D64] p-2">No shortlists yet. Create one or click <strong>+ Shortlist</strong> from Screening Results.</p>
            ) : (
              shortlists.map((sl) => (
                <button
                  key={sl.shortlistId}
                  type="button"
                  onClick={() => setSelectedId(sl.shortlistId)}
                  className={`w-full text-left border p-3 ${
                    active?.shortlistId === sl.shortlistId ? 'border-[#0F4C81] bg-white dark:bg-[#1C1D20]' : 'border-[#1C1D1F]/20 bg-[#EFECE5]/50 dark:bg-[#1C1D20]/60'
                  }`}
                >
                  <p className="font-mono text-[9.5px] uppercase text-[#5A5D64]">{sl.items.length} items · {sl.snapshots.length} snaps</p>
                  <p className="font-serif text-lg font-bold mt-0.5">{sl.name}</p>
                </button>
              ))
            )}
          </div>
        </aside>

        {active && (
          <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1C1D1F]/15 pb-3">
              <div>
                <h2 className="font-serif text-2xl font-bold">{active.name}</h2>
                <p className="font-mono text-[10px] uppercase text-[#5A5D64]">As-Of: {active.asOfDate} · Snapshots: {active.snapshots.length}</p>
              </div>
              <div className="flex gap-2 font-mono text-[10px] uppercase">
                <button type="button" onClick={handleSnapshot} className="border border-[#1C1D1F] px-2.5 py-1">Freeze Snapshot</button>
                <button type="button" onClick={handleExportCsv} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-2.5 py-1">Export CSV</button>
              </div>
            </div>

            {active.items.length === 0 ? (
              <p className="py-8 text-center text-[#5A5D64]">No candidates added yet. Use <strong>+ Shortlist</strong> from Screening Results.</p>
            ) : (
              <div className="space-y-3">
                {active.items.map((item) => {
                  const strat = state.strategies.find((s) => s.strategyId === item.strategyId);
                  return (
                    <article key={item.strategyId} className="border border-[#1C1D1F]/15 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <button type="button" onClick={() => onOpenFundDetail(item.strategyId, item.shareClassId)} className="font-serif text-lg font-bold text-[#0F4C81] dark:text-sky-400 hover:underline text-left">
                            {strat?.officialName || item.strategyId}
                          </button>
                          <p className="font-mono text-[10px] text-[#5A5D64]">
                            Original Quantitative Outcome: <strong className="uppercase">{item.originalOutcome.replace(/_/g, ' ')}</strong>
                            {item.override && (
                              <span className="ml-2 border border-amber-700 bg-amber-50 dark:bg-amber-950/35 px-1.5 py-0.5 text-amber-800 dark:text-amber-300 uppercase">
                                Override: {item.override.overrideDecision.replace(/_/g, ' ')}
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex gap-1.5 font-mono text-[9.5px] uppercase">
                          <button type="button" onClick={() => setOverrideTargetId(item.strategyId)} className="border border-[#9A3412]/60 text-[#9A3412] px-2 py-1">
                            Analyst Override
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveShortlist({
                                ...active,
                                items: active.items.filter((x) => x.strategyId !== item.strategyId),
                                updatedAt: new Date().toISOString(),
                              })
                            }
                            className="border border-red-700/40 text-red-700 px-2 py-1"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <p><strong>Inclusion Rationale:</strong> {item.inclusionRationale || 'Pending qualitative note'}</p>
                      {item.override && (
                        <p className="text-[11px] text-amber-800 dark:text-amber-300">
                          <strong>Override Justification:</strong> {item.override.justification} ({item.override.supportingEvidence}) — {item.override.analyst}
                        </p>
                      )}
                      {overrideTargetId === item.strategyId && (
                        <div className="border-t border-[#1C1D1F]/10 pt-2 space-y-2">
                          <select value={overrideDecision} onChange={(e) => setOverrideDecision(e.target.value as AnalystOverride['overrideDecision'])} className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1">
                            <option value="include_shortlist">Include in Shortlist</option>
                            <option value="exclude_shortlist">Exclude from Shortlist</option>
                            <option value="request_review">Request Further Review</option>
                          </select>
                          <input value={overrideJustification} onChange={(e) => setOverrideJustification(e.target.value)} placeholder="Mandatory written justification..." className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1" />
                          <input value={overrideEvidence} onChange={(e) => setOverrideEvidence(e.target.value)} placeholder="Supporting evidence reference..." className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1" />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => handleApplyOverride(item)} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-1 font-mono text-[10px] font-bold uppercase">Save Override</button>
                            <button type="button" onClick={() => setOverrideTargetId(null)} className="border border-[#1C1D1F]/30 px-3 py-1 font-mono text-[10px] uppercase">Cancel</button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ResearchShortlistView;

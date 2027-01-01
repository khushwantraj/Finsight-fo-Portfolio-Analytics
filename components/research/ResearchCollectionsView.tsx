import React, { useState } from 'react';
import type { ResearchCollection, ResearchWorkspaceState } from '../../types/research';
import {
  buildSafeCsv,
  createResearchSnapshot,
  formatResearchPct,
  generateResearchId,
  triggerDownload,
} from '../../utils/researchEngine';

interface ResearchCollectionsViewProps {
  state: ResearchWorkspaceState;
  onSaveCollection: (col: ResearchCollection) => void;
  onOpenFundDetail: (strategyId: string, shareClassId?: string) => void;
}

const ResearchCollectionsView: React.FC<ResearchCollectionsViewProps> = ({
  state,
  onSaveCollection,
  onOpenFundDetail,
}) => {
  const [selectedId, setSelectedId] = useState(state.collections[0]?.collectionId || '');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [snapLabel, setSnapLabel] = useState('');
  const [snapNote, setSnapNote] = useState('');
  const [addStrategyId, setAddStrategyId] = useState(state.strategies[0]?.strategyId || '');
  const [addReason, setAddReason] = useState('');
  const [activeSnapId, setActiveSnapId] = useState<string | null>(null);
  const [compareSnapId, setCompareSnapId] = useState<string | null>(null);
  const [targetTransferColId, setTargetTransferColId] = useState('');
  const [renameText, setRenameText] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const active = state.collections.find((c) => c.collectionId === selectedId) || state.collections[0];

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const nowIso = new Date().toISOString();
    const col: ResearchCollection = {
      collectionId: generateResearchId('col'),
      name: newName.trim(),
      description: newDesc.trim() || 'Independent investment research collection.',
      purpose: 'Organise candidate funds without purchasing them.',
      status: 'Active',
      instruments: [],
      history: [{ timestamp: nowIso, action: 'created', detail: `Collection "${newName.trim()}" created.` }],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveCollection(col);
    setSelectedId(col.collectionId);
    setNewName('');
    setNewDesc('');
    notify('Created research collection.');
  };

  const handleAddInstrument = () => {
    if (!active || !addStrategyId) return;
    if (active.instruments.some((i) => i.strategyId === addStrategyId)) {
      notify('Strategy already exists in this collection.');
      return;
    }
    const sc = state.shareClasses.find((c) => c.strategyId === addStrategyId);
    const nowIso = new Date().toISOString();
    onSaveCollection({
      ...active,
      instruments: [
        ...active.instruments,
        {
          strategyId: addStrategyId,
          shareClassId: sc?.shareClassId,
          addedAt: nowIso,
          inclusionReason: addReason.trim() || undefined,
          status: 'Included',
        },
      ],
      history: [
        { timestamp: nowIso, action: 'added_fund', detail: `Added ${addStrategyId}` },
        ...active.history,
      ],
      updatedAt: nowIso,
    });
    setAddReason('');
    notify('Added strategy to collection.');
  };

  const handleRemoveFromCollection = (strategyId: string) => {
    if (!active) return;
    const nowIso = new Date().toISOString();
    onSaveCollection({
      ...active,
      instruments: active.instruments.filter((i) => i.strategyId !== strategyId),
      history: [
        { timestamp: nowIso, action: 'removed_fund', detail: `Removed ${strategyId} (Security Master record preserved).` },
        ...active.history,
      ],
      updatedAt: nowIso,
    });
    notify('Removed from collection — underlying Security Master record preserved.');
  };

  const handleTransferInstrument = (strategyId: string, mode: 'copy' | 'move') => {
    if (!active || !targetTransferColId || targetTransferColId === active.collectionId) {
      notify('Choose a different destination collection first.');
      return;
    }
    const dest = state.collections.find((c) => c.collectionId === targetTransferColId);
    const ref = active.instruments.find((i) => i.strategyId === strategyId);
    if (!dest || !ref) return;
    const nowIso = new Date().toISOString();
    if (!dest.instruments.some((i) => i.strategyId === strategyId)) {
      onSaveCollection({
        ...dest,
        instruments: [...dest.instruments, { ...ref, addedAt: nowIso }],
        history: [{ timestamp: nowIso, action: mode === 'move' ? 'moved_in' : 'copied_in', detail: `${strategyId} from ${active.name}` }, ...dest.history],
        updatedAt: nowIso,
      });
    }
    if (mode === 'move') {
      onSaveCollection({
        ...active,
        instruments: active.instruments.filter((i) => i.strategyId !== strategyId),
        history: [{ timestamp: nowIso, action: 'moved_out', detail: `Moved ${strategyId} to ${dest.name}` }, ...active.history],
        updatedAt: nowIso,
      });
    }
    notify(`${mode === 'move' ? 'Moved' : 'Copied'} strategy to "${dest.name}".`);
  };

  const handleCreateSnapshot = () => {
    if (!active) return;
    const snap = createResearchSnapshot({
      collection: active,
      state,
      label: snapLabel.trim() || `${active.name} Snapshot`,
      note: snapNote,
    });
    const nowIso = new Date().toISOString();
    onSaveCollection({
      ...active,
      snapshots: [snap, ...active.snapshots],
      history: [{ timestamp: nowIso, action: 'snapshot', detail: `Created immutable snapshot "${snap.label}".` }, ...active.history],
      updatedAt: nowIso,
    });
    setSnapLabel('');
    setSnapNote('');
    setActiveSnapId(snap.snapshotId);
    notify('Immutable historical snapshot created.');
  };

  const handleExportCsv = () => {
    if (!active) return;
    const csv = buildSafeCsv(
      ['Collection', 'StrategyID', 'FundName', 'AMC', 'Status', 'InclusionReason', 'ExclusionReason'],
      active.instruments.map((ref) => {
        const s = state.strategies.find((st) => st.strategyId === ref.strategyId);
        return [active.name, ref.strategyId, s?.officialName || 'N/A', s?.managementCompany || 'N/A', ref.status, ref.inclusionReason || '', ref.exclusionReason || ''];
      })
    );
    triggerDownload(csv, `${active.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`, 'text/csv;charset=utf-8;');
    notify('Exported collection CSV.');
  };

  const inspectedSnap = active?.snapshots.find((s) => s.snapshotId === activeSnapId);
  const comparedSnap = active?.snapshots.find((s) => s.snapshotId === compareSnapId);
  const snapDiff =
    inspectedSnap && comparedSnap
      ? {
          added: inspectedSnap.frozenInstruments.filter(
            (x) => !comparedSnap.frozenInstruments.some((y) => y.strategyId === x.strategyId)
          ),
          removed: comparedSnap.frozenInstruments.filter(
            (x) => !inspectedSnap.frozenInstruments.some((y) => y.strategyId === x.strategyId)
          ),
        }
      : null;

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
          Organise Research Without Purchasing // Immutable Snapshots
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Research Collections</h1>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5">
        <aside className="space-y-3">
          <form onSubmit={handleCreateCollection} className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3 space-y-2 text-xs">
            <p className="font-mono text-[10px] font-bold uppercase">New Collection</p>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Collection name..." className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Purpose / description..." className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
            <button type="submit" className="w-full border border-[#0F4C81] bg-[#0F4C81] py-1.5 font-mono text-[10px] font-bold uppercase text-white">Create Collection</button>
          </form>

          <div className="space-y-2">
            {state.collections.map((c) => (
              <button
                key={c.collectionId}
                type="button"
                onClick={() => {
                  setSelectedId(c.collectionId);
                  setActiveSnapId(null);
                  setRenameText(c.name);
                }}
                className={`w-full text-left border p-3 ${
                  active?.collectionId === c.collectionId
                    ? 'border-[#0F4C81] bg-white dark:bg-[#1C1D20] dark:border-sky-400'
                    : 'border-[#1C1D1F]/20 bg-[#EFECE5]/50 dark:bg-[#1C1D20]/60'
                }`}
              >
                <div className="flex justify-between font-mono text-[9.5px] uppercase text-[#5A5D64]">
                  <span>{c.status}</span>
                  <span>{c.instruments.length} funds · {c.snapshots.length} snaps</span>
                </div>
                <p className="font-serif text-lg font-bold leading-snug mt-0.5">{c.name}</p>
              </button>
            ))}
          </div>
        </aside>

        {active && (
          <div className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C1D1F]/15 pb-3">
              <div>
                <h2 className="font-serif text-2xl font-bold">{active.name}</h2>
                <p className="text-[#5A5D64] mt-0.5">{active.description}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                <button type="button" onClick={handleExportCsv} className="border border-[#1C1D1F]/30 px-2.5 py-1">Export CSV</button>
                <button
                  type="button"
                  onClick={() => {
                    const nowIso = new Date().toISOString();
                    const copy: ResearchCollection = {
                      ...active,
                      collectionId: generateResearchId('col'),
                      name: `${active.name} (Copy)`,
                      createdAt: nowIso,
                      updatedAt: nowIso,
                    };
                    onSaveCollection(copy);
                    setSelectedId(copy.collectionId);
                    notify('Duplicated collection.');
                  }}
                  className="border border-[#1C1D1F]/30 px-2.5 py-1"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveCollection({ ...active, status: 'Archived', updatedAt: new Date().toISOString() });
                    notify('Archived collection.');
                  }}
                  className="border border-[#9A3412]/50 text-[#9A3412] px-2.5 py-1"
                >
                  Archive
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <input value={renameText} onChange={(e) => setRenameText(e.target.value)} placeholder="Rename collection..." className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1" />
              <button
                type="button"
                onClick={() => {
                  if (!renameText.trim()) return;
                  onSaveCollection({ ...active, name: renameText.trim(), updatedAt: new Date().toISOString() });
                  notify('Renamed collection.');
                }}
                className="border border-[#1C1D1F]/35 px-2.5 py-1 font-mono text-[10px] uppercase"
              >
                Rename
              </button>
            </div>

            {/* Add Fund */}
            <div className="border border-[#1C1D1F]/15 bg-[#F7F5F0] dark:bg-[#141416] p-3 flex flex-wrap gap-2 items-center">
              <select value={addStrategyId} onChange={(e) => setAddStrategyId(e.target.value)} className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2 py-1.5 min-w-[200px]">
                <option value="">Select strategy to add...</option>
                {state.strategies.map((s) => <option key={s.strategyId} value={s.strategyId}>{s.officialName}</option>)}
              </select>
              <input value={addReason} onChange={(e) => setAddReason(e.target.value)} placeholder="Inclusion rationale..." className="flex-1 min-w-[160px] border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2 py-1.5" />
              <button type="button" disabled={!addStrategyId} onClick={handleAddInstrument} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-white disabled:opacity-40">
                Add Fund
              </button>
            </div>

            {/* Collection Notes & Transfer Target */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex gap-2 items-center">
                <input
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder={active.analystNotes || 'Add collection analyst notes...'}
                  className="flex-1 border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!notesDraft.trim()) return;
                    onSaveCollection({ ...active, analystNotes: notesDraft.trim(), updatedAt: new Date().toISOString() });
                    setNotesDraft('');
                    notify('Saved collection notes.');
                  }}
                  className="border border-[#1C1D1F]/35 px-2.5 py-1 font-mono text-[10px] uppercase"
                >
                  Save Note
                </button>
              </div>
              {state.collections.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[9.5px] uppercase text-[#5A5D64]">Transfer To:</span>
                  <select
                    aria-label="Destination collection for copy or move"
                    value={targetTransferColId}
                    onChange={(e) => setTargetTransferColId(e.target.value)}
                    className="flex-1 border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1"
                  >
                    <option value="">Select destination...</option>
                    {state.collections
                      .filter((c) => c.collectionId !== active.collectionId)
                      .map((c) => <option key={c.collectionId} value={c.collectionId}>{c.name}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* Instruments list */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#EFECE5] dark:bg-[#232428] border-b border-[#1C1D1F]/15">
                  <tr className="text-left font-mono text-[10px] uppercase">
                    <th className="px-2 py-2">Fund</th>
                    <th className="px-2 py-2">AMC</th>
                    <th className="px-2 py-2">Rationale</th>
                    <th className="px-2 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1D1F]/10">
                  {active.instruments.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-[#5A5D64]">No funds in this collection yet.</td></tr>
                  ) : (
                    active.instruments.map((ref) => {
                      const s = state.strategies.find((st) => st.strategyId === ref.strategyId);
                      return (
                        <tr key={ref.strategyId}>
                          <td className="px-2 py-2">
                            <button type="button" onClick={() => onOpenFundDetail(ref.strategyId, ref.shareClassId)} className="font-semibold text-[#0F4C81] dark:text-sky-400 hover:underline text-left">
                              {s?.officialName || ref.strategyId}
                            </button>
                          </td>
                          <td className="px-2 py-2">{s?.managementCompany || 'N/A'}</td>
                          <td className="px-2 py-2 text-[#5A5D64]">{ref.inclusionReason || '—'}</td>
                          <td className="px-2 py-2 text-right whitespace-nowrap space-x-1">
                            {targetTransferColId && (
                              <>
                                <button type="button" onClick={() => handleTransferInstrument(ref.strategyId, 'copy')} className="border border-[#0F4C81]/50 text-[#0F4C81] px-1.5 py-0.5 font-mono text-[9.5px] uppercase">Copy</button>
                                <button type="button" onClick={() => handleTransferInstrument(ref.strategyId, 'move')} className="border border-[#1C1D1F]/40 px-1.5 py-0.5 font-mono text-[9.5px] uppercase">Move</button>
                              </>
                            )}
                            <button type="button" onClick={() => handleRemoveFromCollection(ref.strategyId)} className="border border-red-700/50 text-red-800 dark:text-red-300 px-2 py-0.5 font-mono text-[9.5px] uppercase">
                              Remove
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Immutable Snapshots */}
            <div className="border-t border-[#1C1D1F]/20 pt-4 space-y-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                Immutable Historical Snapshots ({active.snapshots.length})
              </p>
              <div className="flex flex-wrap gap-2">
                <input value={snapLabel} onChange={(e) => setSnapLabel(e.target.value)} placeholder="Snapshot label (e.g. Q4 2026 Review)" className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
                <input value={snapNote} onChange={(e) => setSnapNote(e.target.value)} placeholder="Optional note..." className="flex-1 min-w-[160px] border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
                <button type="button" onClick={handleCreateSnapshot} className="border border-[#1C1D1F] bg-[#1C1D1F] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-white dark:bg-[#F3EFE6] dark:text-[#141416]">
                  Freeze Snapshot
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {active.snapshots.map((sn) => (
                  <button
                    key={sn.snapshotId}
                    type="button"
                    onClick={() => setActiveSnapId(sn.snapshotId)}
                    className={`border px-2.5 py-1 font-mono text-[10px] ${
                      activeSnapId === sn.snapshotId ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/35' : 'border-[#1C1D1F]/25'
                    }`}
                  >
                    {sn.label} ({sn.frozenInstruments.length} funds · {sn.createdAt.split('T')[0]})
                  </button>
                ))}
              </div>
              {active.snapshots.length >= 2 && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                  <span className="uppercase text-[#5A5D64]">Compare Active Snapshot Against:</span>
                  <select
                    aria-label="Compare snapshot"
                    value={compareSnapId || ''}
                    onChange={(e) => setCompareSnapId(e.target.value || null)}
                    className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1"
                  >
                    <option value="">None</option>
                    {active.snapshots
                      .filter((sn) => sn.snapshotId !== activeSnapId)
                      .map((sn) => <option key={sn.snapshotId} value={sn.snapshotId}>{sn.label}</option>)}
                  </select>
                </div>
              )}
              {inspectedSnap && (
                <div className="border border-[#0F4C81] bg-[#F7F5F0] dark:bg-[#141416] p-3 space-y-2">
                  <p className="font-mono text-[10px] font-bold uppercase text-[#0F4C81] dark:text-sky-400">
                    Frozen Snapshot: {inspectedSnap.label} · {inspectedSnap.createdAt.slice(0, 19).replace('T', ' ')} · Currency: {inspectedSnap.reportingCurrency}
                  </p>
                  {snapDiff && (
                    <p className="text-[11px] font-mono">
                      Diff vs <strong>{comparedSnap?.label}</strong>: +{snapDiff.added.length} added, −{snapDiff.removed.length} removed.
                    </p>
                  )}
                  <table className="w-full text-[11px] font-mono tabular-nums">
                    <thead><tr className="border-b border-[#1C1D1F]/15 text-left text-[9.5px] uppercase"><th className="py-1">Fund</th><th className="py-1">NAV</th><th className="py-1">OCF/TER</th><th className="py-1">Source</th></tr></thead>
                    <tbody>
                      {inspectedSnap.frozenInstruments.map((fi) => (
                        <tr key={fi.strategyId}>
                          <td className="py-1 font-sans">{fi.officialName}</td>
                          <td className="py-1">{fi.latestNav ?? 'N/A'}</td>
                          <td className="py-1">{formatResearchPct(fi.ongoingChargesPct)}</td>
                          <td className="py-1 font-sans">{fi.sourceProvider}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ResearchCollectionsView;

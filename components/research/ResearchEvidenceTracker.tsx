import React, { useMemo, useState } from 'react';
import type {
  EvidenceChecklistStatus,
  ResearchCandidateLead,
  ResearchWorkspaceState,
} from '../../types/research';
import {
  FLAGSHIP_RESEARCH_PROJECT,
  RESEARCH_SOURCE_HIERARCHY,
} from '../../data/researchCandidates';
import {
  buildStrategyEvidenceChecklist,
  computeResearchReadinessSummary,
  downloadPhase3TemplateCsv,
  downloadPhase3TemplateXlsx,
  PHASE3_IMPORT_TEMPLATES,
} from '../../utils/research/researchEvidence';

interface ResearchEvidenceTrackerProps {
  state: ResearchWorkspaceState;
  asOfDate: string;
  isReadOnly?: boolean;
  onUpdateLeadStatus: (leadId: string, status: ResearchCandidateLead['verificationStatus'], notes?: string) => void;
  onUpdateEvidenceOverride: (strategyId: string, itemKey: string, status: EvidenceChecklistStatus, sourceUrl?: string) => void;
  onOpenDataHub: () => void;
}

const LEAD_STATUS_STYLE: Record<ResearchCandidateLead['verificationStatus'], string> = {
  unverified_lead: 'border-amber-700 bg-amber-50 text-amber-900 dark:bg-amber-950/35 dark:text-amber-200',
  under_verification: 'border-sky-700 bg-sky-50 text-sky-900 dark:bg-sky-950/35 dark:text-sky-200',
  verified_added: 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200',
  rejected_ineligible: 'border-red-700 bg-red-50 text-red-900 dark:bg-red-950/35 dark:text-red-200',
};

const EVIDENCE_BADGE: Record<EvidenceChecklistStatus, string> = {
  verified: 'border-emerald-700 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 dark:text-emerald-300',
  available: 'border-sky-700 text-sky-800 bg-sky-50 dark:bg-sky-950/35 dark:text-sky-300',
  under_review: 'border-indigo-700 text-indigo-800 bg-indigo-50 dark:bg-indigo-950/35 dark:text-indigo-300',
  missing: 'border-red-700 text-red-800 bg-red-50 dark:bg-red-950/35 dark:text-red-300',
  stale: 'border-amber-700 text-amber-800 bg-amber-50 dark:bg-amber-950/35 dark:text-amber-300',
  conflicting: 'border-rose-800 text-rose-900 bg-rose-100 dark:bg-rose-950/45 dark:text-rose-200',
  not_applicable: 'border-[#1C1D1F]/25 text-[#5A5D64] bg-[#F7F5F0] dark:bg-white/5 dark:text-[#A3A6AE]',
};

const ResearchEvidenceTracker: React.FC<ResearchEvidenceTrackerProps> = ({
  state,
  asOfDate,
  isReadOnly = false,
  onUpdateLeadStatus,
  onUpdateEvidenceOverride,
  onOpenDataHub,
}) => {
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>(state.strategies[0]?.strategyId || '');
  const [activeTab, setActiveTab] = useState<'discovery' | 'checklist' | 'templates'>('discovery');
  const [feedback, setFeedback] = useState<string | null>(null);

  const readiness = useMemo(() => computeResearchReadinessSummary(state, asOfDate), [state, asOfDate]);
  const leads = state.discoveryLeads || [];
  const activeStrategy = state.strategies.find((s) => s.strategyId === selectedStrategyId) || state.strategies[0];

  const checklist = useMemo(() => {
    if (!activeStrategy) return [];
    return buildStrategyEvidenceChecklist({ strategy: activeStrategy, state, asOfDate }).items;
  }, [activeStrategy, state, asOfDate]);

  const checklistCounts = useMemo(() => {
    const required = checklist.filter((i) => i.requiredForReadiness);
    const verifiedReq = required.filter((i) => i.status === 'verified' || i.status === 'available').length;
    const missing = checklist.filter((i) => i.status === 'missing').length;
    const stale = checklist.filter((i) => i.status === 'stale').length;
    const conflicting = checklist.filter((i) => i.status === 'conflicting').length;
    return {
      total: checklist.length,
      requiredTotal: required.length,
      verifiedReq,
      readinessPct: required.length > 0 ? Math.round((verifiedReq / required.length) * 100) : 0,
      missing,
      stale,
      conflicting,
    };
  }, [checklist]);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-orange-400">
            Phase 3 · Research Evidence &amp; Readiness · As-Of {asOfDate}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
            Evidence Tracker &amp; Discovery Queue
          </h1>
          <p className="text-xs text-[#5A5D64] dark:text-[#A3A6AE]">
            <strong>{FLAGSHIP_RESEARCH_PROJECT.title}</strong> — Tracks primary document verification separately from investment quality. No candidate lead is pre-verified, and missing evidence is never substituted with assumptions.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDataHub}
          className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3.5 py-2 font-mono text-[10px] font-bold uppercase hover:opacity-90"
        >
          Open Data Import Hub
        </button>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Honest Zero-Fabrication Research Readiness Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Discovery Leads</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.discoveredLeadsCount}</p>
          <p className="font-mono text-[8.5px] text-amber-800 dark:text-amber-300">Unverified queue</p>
        </div>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Strategies Loaded</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.totalStrategiesCount}</p>
          <p className="font-mono text-[8.5px] text-[#5A5D64]">{readiness.verifiedStrategiesCount} verified</p>
        </div>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">5Y+ History</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.withSufficientHistoryCount}</p>
          <p className="font-mono text-[8.5px] text-[#5A5D64]">PIT as-of {asOfDate}</p>
        </div>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">UK Accessible</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.verifiedUkAccessibleCount}</p>
          <p className="font-mono text-[8.5px] text-[#5A5D64]">Primary proof</p>
        </div>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Verified OCF</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.withVerifiedFeesCount}</p>
          <p className="font-mono text-[8.5px] text-[#5A5D64]">Never assumes 0%</p>
        </div>
        <div className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-3">
          <p className="font-mono text-[9px] uppercase text-[#5A5D64]">Holdings PIT</p>
          <p className="font-serif text-2xl font-bold tabular-nums">{readiness.withHoldingsCount}</p>
          <p className="font-mono text-[8.5px] text-[#5A5D64]">Pub &le; as-of</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-[#1C1D1F]/25 dark:border-[#F3EFE6]/20 gap-1">
        {(
          [
            ['discovery', `1. Discovery Queue (${leads.length})`],
            ['checklist', '2. 33-Item Evidence Checklist'],
            ['templates', '3. Phase 3 Import Templates & Hierarchy'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2 font-mono text-[10.5px] font-bold uppercase tracking-wider border-b-2 transition-colors ${
              activeTab === id
                ? 'border-[#9A3412] text-[#9A3412] dark:text-orange-400 bg-white dark:bg-[#1C1D20]'
                : 'border-transparent text-[#5A5D64] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Flagship Discovery Queue */}
      {activeTab === 'discovery' && (
        <section className="space-y-3">
          <div className="border-l-4 border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200">
            <strong>Zero-Fabrication Notice:</strong> These 10 candidate strategies are unverified preliminary research leads only. No NAVs, ISINs, OCFs, AUMs, or UK regulatory approvals are pre-filled. Each lead must be verified against official manager, regulator, and fund administrator documents before inclusion in the screened universe.
          </div>
          <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
            <table className="w-full text-left text-xs border-collapse min-w-[760px]">
              <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                <tr>
                  <th className="p-2.5">Candidate Lead</th>
                  <th className="p-2.5">Expected Provider</th>
                  <th className="p-2.5">Expected Structure</th>
                  <th className="p-2.5">Scope / Mandate Note</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
                {leads.map((lead) => (
                  <tr key={lead.leadId} className="hover:bg-[#F7F5F0]/60 dark:hover:bg-white/[0.02]">
                    <td className="p-2.5 align-top">
                      <p className="font-semibold">{lead.candidateName}</p>
                      <p className="font-mono text-[9px] text-[#5A5D64]">{lead.leadId}</p>
                      {lead.isBroadRegionalMandate && (
                        <span className="mt-1 inline-block border border-amber-700 bg-amber-100 dark:bg-amber-950/40 px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase text-amber-900 dark:text-amber-200">
                          Broad Regional Mandate Flag
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 align-top text-[#5A5D64] dark:text-[#A3A6AE]">{lead.expectedProvider}</td>
                    <td className="p-2.5 align-top">{lead.expectedStructure}</td>
                    <td className="p-2.5 align-top max-w-xs">
                      <p>{lead.expectedFocus}</p>
                      {lead.mandateFitNote && (
                        <p className="text-[10.5px] text-[#5A5D64] dark:text-[#A3A6AE] mt-0.5">{lead.mandateFitNote}</p>
                      )}
                    </td>
                    <td className="p-2.5 align-top">
                      {isReadOnly ? (
                        <span className={`inline-block border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${LEAD_STATUS_STYLE[lead.verificationStatus]}`}>
                          {lead.verificationStatus.replace(/_/g, ' ')}
                        </span>
                      ) : (
                        <select
                          aria-label={`Verification status for ${lead.candidateName}`}
                          value={lead.verificationStatus}
                          onChange={(e) => {
                            onUpdateLeadStatus(lead.leadId, e.target.value as ResearchCandidateLead['verificationStatus']);
                            showNotice(`Updated ${lead.candidateName} status.`);
                          }}
                          className={`border px-2 py-1 font-mono text-[9.5px] font-bold uppercase ${LEAD_STATUS_STYLE[lead.verificationStatus]}`}
                        >
                          <option value="unverified_lead">Unverified Lead</option>
                          <option value="under_verification">Under Verification</option>
                          <option value="verified_added">Verified &amp; Added</option>
                          <option value="rejected_ineligible">Rejected / Ineligible</option>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#5A5D64]">
                      No preliminary discovery leads currently loaded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: 33-Item Research Evidence Checklist */}
      {activeTab === 'checklist' && (
        <section className="space-y-4">
          {state.strategies.length === 0 ? (
            <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-8 text-center space-y-2 text-xs">
              <p className="font-serif text-xl font-bold">No verified strategies imported yet</p>
              <p className="text-[#5A5D64]">
                The 33-item institutional checklist evaluates each strategy once imported via the Data Import Hub. Research Readiness is always kept separate from investment quality.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase text-[#5A5D64]">Strategy:</span>
                  <select
                    aria-label="Select strategy for evidence checklist"
                    value={activeStrategy?.strategyId || ''}
                    onChange={(e) => setSelectedStrategyId(e.target.value)}
                    className="border border-[#1C1D1F]/30 bg-transparent px-2.5 py-1 font-medium"
                  >
                    {state.strategies.map((s) => (
                      <option key={s.strategyId} value={s.strategyId}>
                        {s.officialName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-3 font-mono text-[10px] uppercase tabular-nums">
                  <span>Readiness: <strong>{checklistCounts.readinessPct}%</strong> ({checklistCounts.verifiedReq}/{checklistCounts.requiredTotal} req.)</span>
                  <span className="text-red-700 dark:text-red-400">Missing: {checklistCounts.missing}</span>
                  <span className="text-amber-700 dark:text-amber-400">Stale: {checklistCounts.stale}</span>
                  <span className="text-rose-800 dark:text-rose-300">Conflicting: {checklistCounts.conflicting}</span>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20]">
                <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                  <thead className="bg-[#F7F5F0] dark:bg-[#141416] border-b border-[#1C1D1F]/20 font-mono text-[9.5px] uppercase text-[#5A5D64]">
                    <tr>
                      <th className="p-2.5">Group</th>
                      <th className="p-2.5">Evidence Requirement</th>
                      <th className="p-2.5">Priority</th>
                      <th className="p-2.5">Detail / Provenance</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
                    {checklist.map((item) => (
                      <tr key={item.key}>
                        <td className="p-2.5 font-mono text-[9.5px] uppercase text-[#5A5D64]">{item.group}</td>
                        <td className="p-2.5 font-medium">{item.label}</td>
                        <td className="p-2.5 font-mono text-[9.5px] uppercase">
                          {item.requiredForReadiness ? 'Required' : 'Optional'}
                        </td>
                        <td className="p-2.5 text-[#5A5D64] dark:text-[#A3A6AE]">{item.detail || 'Awaiting document verification'}</td>
                        <td className="p-2.5">
                          {isReadOnly || !activeStrategy ? (
                            <span className={`inline-block border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${EVIDENCE_BADGE[item.status]}`}>
                              {item.status.replace(/_/g, ' ')}
                            </span>
                          ) : (
                            <select
                              aria-label={`Evidence status for ${item.label}`}
                              value={item.status}
                              onChange={(e) => {
                                onUpdateEvidenceOverride(
                                  activeStrategy.strategyId,
                                  item.key,
                                  e.target.value as EvidenceChecklistStatus,
                                  item.sourceUrl
                                );
                                showNotice(`Updated evidence item: ${item.label}`);
                              }}
                              className={`border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${EVIDENCE_BADGE[item.status]}`}
                            >
                              <option value="missing">Missing</option>
                              <option value="under_review">Under Review</option>
                              <option value="available">Available</option>
                              <option value="verified">Verified</option>
                              <option value="stale">Stale</option>
                              <option value="conflicting">Conflicting</option>
                              <option value="not_applicable">N/A</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Tab 3: Templates & Source Hierarchy */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
            <h2 className="font-serif text-xl font-bold">Phase 3 Data Import Templates</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Download standardised CSV or XLSX templates to import verified primary data without manual schema errors. Automated PDF text extraction requires analyst verification before being treated as authoritative.
            </p>
            <div className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
              {PHASE3_IMPORT_TEMPLATES.map((tpl) => (
                <div key={tpl.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{tpl.label}</p>
                    <p className="font-mono text-[9px] text-[#5A5D64]">{tpl.headers.length} columns · {tpl.headers.slice(0, 4).join(', ')}...</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        downloadPhase3TemplateCsv(tpl.id);
                        showNotice(`Downloaded ${tpl.id}.csv`);
                      }}
                      className="border border-[#1C1D1F]/35 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase hover:bg-[#F7F5F0] dark:hover:bg-white/5"
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadPhase3TemplateXlsx(tpl.id);
                        showNotice(`Downloaded ${tpl.id}.xlsx`);
                      }}
                      className="border border-[#0F4C81] text-[#0F4C81] dark:text-sky-300 dark:border-sky-500 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase hover:bg-sky-50 dark:hover:bg-sky-950/30"
                    >
                      XLSX
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
            <h2 className="font-serif text-xl font-bold">Research Source Hierarchy (1–10)</h2>
            <p className="text-[#5A5D64] dark:text-[#A3A6AE]">
              Higher-ranked primary sources supersede lower-ranked aggregators whenever conflicting figures occur.
            </p>
            <ol className="divide-y divide-[#1C1D1F]/10 dark:divide-white/10">
              {RESEARCH_SOURCE_HIERARCHY.map((item) => (
                <li key={item.rank} className="py-2 flex gap-3">
                  <span className="font-mono text-[10px] font-bold text-[#9A3412] dark:text-orange-400 w-5 shrink-0 tabular-nums">
                    {String(item.rank).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="font-semibold">{item.source}</p>
                    <p className="text-[10.5px] text-[#5A5D64] dark:text-[#A3A6AE]">{item.notes}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
};

export default ResearchEvidenceTracker;

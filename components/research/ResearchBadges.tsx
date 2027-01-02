import React from 'react';
import type {
  AccessibilityStatus,
  EvidenceClassification,
  ResearchPersistenceStatus,
} from '../../types/research';
import { ACCESSIBILITY_LABELS, EVIDENCE_LABELS } from '../../utils/researchEngine';

const EVIDENCE_STYLES: Record<EvidenceClassification, string> = {
  verified_official_disclosure: 'border-emerald-700/60 bg-emerald-50 text-emerald-900 dark:border-emerald-400/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  verified_provider_data: 'border-sky-700/60 bg-sky-50 text-sky-900 dark:border-sky-400/50 dark:bg-sky-950/40 dark:text-sky-200',
  user_entered_reviewed: 'border-teal-700/60 bg-teal-50 text-teal-900 dark:border-teal-400/50 dark:bg-teal-950/40 dark:text-teal-200',
  user_entered_unverified: 'border-amber-700/60 bg-amber-50 text-amber-900 dark:border-amber-400/50 dark:bg-amber-950/40 dark:text-amber-200',
  calculated: 'border-slate-600/60 bg-slate-100 text-slate-800 dark:border-slate-400/40 dark:bg-slate-800 dark:text-slate-200',
  estimated: 'border-orange-700/60 bg-orange-50 text-orange-900 dark:border-orange-400/50 dark:bg-orange-950/40 dark:text-orange-200',
  synthetic_demonstration: 'border-purple-700/60 bg-purple-50 text-purple-900 dark:border-purple-400/50 dark:bg-purple-950/40 dark:text-purple-200',
  missing: 'border-red-700/60 bg-red-50 text-red-900 dark:border-red-400/50 dark:bg-red-950/40 dark:text-red-200',
};

const EVIDENCE_SHORT: Record<EvidenceClassification, string> = {
  verified_official_disclosure: 'OFFICIAL',
  verified_provider_data: 'PROVIDER',
  user_entered_reviewed: 'REVIEWED',
  user_entered_unverified: 'UNVERIFIED',
  calculated: 'CALC',
  estimated: 'EST',
  synthetic_demonstration: 'SYNTH DEMO',
  missing: 'MISSING',
};

export const EvidenceBadge: React.FC<{ status: EvidenceClassification; compact?: boolean }> = ({
  status,
  compact = false,
}) => (
  <span
    title={EVIDENCE_LABELS[status]}
    className={`inline-flex items-center gap-1 rounded-none border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${EVIDENCE_STYLES[status]}`}
  >
    {compact ? EVIDENCE_SHORT[status] : EVIDENCE_LABELS[status]}
  </span>
);

const ACCESS_STYLES: Record<AccessibilityStatus, string> = {
  verified_accessible: 'border-emerald-700/60 bg-emerald-50 text-emerald-900 dark:border-emerald-400/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  documented_accessible: 'border-emerald-700/60 bg-emerald-50 text-emerald-900 dark:border-emerald-400/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  conditional_accessibility: 'border-sky-700/60 bg-sky-50 text-sky-900 dark:border-sky-400/50 dark:bg-sky-950/40 dark:text-sky-200',
  requires_verification: 'border-amber-700/60 bg-amber-50 text-amber-900 dark:border-amber-400/50 dark:bg-amber-950/40 dark:text-amber-200',
  conflicting_evidence: 'border-orange-700/60 bg-orange-50 text-orange-900 dark:border-orange-400/50 dark:bg-orange-950/40 dark:text-orange-200',
  verified_restricted: 'border-red-700/60 bg-red-50 text-red-900 dark:border-red-400/50 dark:bg-red-950/40 dark:text-red-200',
  ineligible: 'border-red-700/60 bg-red-50 text-red-900 dark:border-red-400/50 dark:bg-red-950/40 dark:text-red-200',
  insufficient_information: 'border-slate-500/60 bg-slate-100 text-slate-800 dark:border-slate-400/40 dark:bg-slate-800 dark:text-slate-200',
  unknown: 'border-slate-500/60 bg-slate-100 text-slate-800 dark:border-slate-400/40 dark:bg-slate-800 dark:text-slate-200',
};

export const AccessibilityBadge: React.FC<{ status: AccessibilityStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-none border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${ACCESS_STYLES[status]}`}
  >
    {ACCESSIBILITY_LABELS[status]}
  </span>
);

const PERSISTENCE_META: Record<ResearchPersistenceStatus, { label: string; style: string }> = {
  saved_local: {
    label: 'Saved locally',
    style: 'border-[#0F4C81]/50 bg-sky-50 text-[#0F4C81] dark:border-sky-400/50 dark:bg-sky-950/40 dark:text-sky-200',
  },
  saved_cloud: {
    label: 'Saved to cloud',
    style: 'border-emerald-700/50 bg-emerald-50 text-emerald-900 dark:border-emerald-400/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
  pending_sync: {
    label: 'Pending synchronization',
    style: 'border-amber-700/50 bg-amber-50 text-amber-900 dark:border-amber-400/50 dark:bg-amber-950/40 dark:text-amber-200',
  },
  sync_error: {
    label: 'Synchronization failed',
    style: 'border-red-700/60 bg-red-50 text-red-900 dark:border-red-400/50 dark:bg-red-950/40 dark:text-red-200',
  },
  read_only_demo: {
    label: 'Read-only demonstration',
    style: 'border-[#9A3412]/70 bg-[#FFF7ED] text-[#9A3412] dark:border-[#EA580C]/60 dark:bg-[#EA580C]/15 dark:text-[#FDBA74]',
  },
};

export const PersistenceBadge: React.FC<{
  status: ResearchPersistenceStatus;
  backend?: string;
}> = ({ status, backend }) => {
  const meta = PERSISTENCE_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-none border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${meta.style}`}
    >
      {meta.label}
      {status === 'saved_local' && backend ? ` (${backend === 'indexeddb' ? 'IndexedDB' : 'LocalStorage'})` : ''}
    </span>
  );
};

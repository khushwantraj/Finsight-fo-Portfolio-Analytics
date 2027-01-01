import React, { useMemo, useState } from 'react';
import type {
  DocumentCategory,
  EvidenceClassification,
  ResearchDocument,
  ResearchWorkspaceState,
} from '../../types/research';
import { generateResearchId } from '../../utils/researchEngine';
import { EvidenceBadge } from './ResearchBadges';

interface ResearchDocumentsViewProps {
  state: ResearchWorkspaceState;
  onSaveDocument: (doc: ResearchDocument) => void;
}

const DOC_CATEGORIES: DocumentCategory[] = [
  'Monthly Factsheet',
  'Annual Report',
  'Key Information Document (KID/KIID)',
  'Prospectus',
  'Manager Commentary',
  'Portfolio Holdings Disclosure',
  'Sustainability Report',
  'Investment Research Report',
  'Analyst Note',
];

const ResearchDocumentsView: React.FC<ResearchDocumentsViewProps> = ({
  state,
  onSaveDocument,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Monthly Factsheet');
  const [officialSource, setOfficialSource] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [linkedStrategyId, setLinkedStrategyId] = useState('');
  const [publicationDate, setPublicationDate] = useState('');
  const [reportingPeriod, setReportingPeriod] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number | undefined>(undefined);
  const [analystNotes, setAnalystNotes] = useState('');

  // Manual field extraction state
  const [extractDocId, setExtractDocId] = useState<string | null>(null);
  const [exField, setExField] = useState('ongoingChargesPct');
  const [exValue, setExValue] = useState('');
  const [exUnit, setExUnit] = useState('%');
  const [exPage, setExPage] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.documents.filter((d) => {
      if (catFilter && d.category !== catFilter) return false;
      if (q && !`${d.title} ${d.officialSource} ${d.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.documents, search, catFilter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !officialSource.trim()) return;
    const nowIso = new Date().toISOString();
    const doc: ResearchDocument = {
      documentId: generateResearchId('doc'),
      title: title.trim(),
      category,
      linkedStrategyId: linkedStrategyId || undefined,
      officialSource: officialSource.trim(),
      sourceUrl: sourceUrl.trim() || undefined,
      fileName: fileName || undefined,
      fileSizeBytes: fileSize,
      publicationDate: publicationDate || undefined,
      reportingPeriod: reportingPeriod || undefined,
      retrievalDate: nowIso.split('T')[0],
      verificationStatus: sourceUrl.trim() ? 'verified_official_disclosure' : 'user_entered_unverified',
      version: '1.0',
      analystNotes: analystNotes.trim() || undefined,
      extractedEvidence: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveDocument(doc);
    setTitle('');
    setOfficialSource('');
    setSourceUrl('');
    setFileName('');
    setFileSize(undefined);
    setAnalystNotes('');
    setShowAdd(false);
  };

  const handleExtractEvidence = (doc: ResearchDocument) => {
    if (!exValue.trim()) return;
    const ev = {
      id: generateResearchId('ev'),
      fieldName: exField,
      originalValue: exValue.trim(),
      unit: exUnit.trim() || undefined,
      pageNumber: exPage.trim() || undefined,
      observationDate: doc.publicationDate || doc.retrievalDate,
      verificationStatus: 'user_entered_reviewed' as EvidenceClassification,
      extractedAt: new Date().toISOString(),
    };
    onSaveDocument({
      ...doc,
      extractedEvidence: [ev, ...doc.extractedEvidence],
      updatedAt: new Date().toISOString(),
    });
    setExValue('');
    setExPage('');
    setExtractDocId(null);
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
            Evidence Registry // Manual Field Extraction
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Research Documents</h1>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">
          {showAdd ? 'Close Form' : '+ Link Document / PDF Metadata'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="border border-[#1C1D1F]/25 bg-white dark:bg-[#1C1D20] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <span className="font-mono text-[10px] uppercase">Document Title *</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Official Source / Publisher *</span>
            <input value={officialSource} onChange={(e) => setOfficialSource(e.target.value)} required className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Authorised Public URL</span>
            <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Link Strategy (optional)</span>
            <select value={linkedStrategyId} onChange={(e) => setLinkedStrategyId(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
              <option value="">None / General Reference</option>
              {state.strategies.map((s) => <option key={s.strategyId} value={s.strategyId}>{s.officialName}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Publication Date</span>
            <input type="text" placeholder="YYYY-MM-DD" value={publicationDate} onChange={(e) => setPublicationDate(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Reporting Period</span>
            <input placeholder="e.g. Nov 2026" value={reportingPeriod} onChange={(e) => setReportingPeriod(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-[10px] uppercase">Attach Permitted PDF Metadata</span>
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setFileName(f.name);
                  setFileSize(f.size);
                }
              }}
              className="w-full text-[11px]"
            />
          </label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-3">
            <span className="font-mono text-[10px] uppercase">Analyst Notes</span>
            <textarea rows={2} value={analystNotes} onChange={(e) => setAnalystNotes(e.target.value)} className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] p-2" />
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button type="submit" className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Save Document Record</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-3 py-1.5 text-xs" />
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="border border-[#1C1D1F]/30 bg-white dark:bg-[#1C1D20] px-2 py-1.5 text-xs">
          <option value="">All Categories</option>
          {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-8 text-center text-xs text-[#5A5D64]">
            No research documents linked yet. Link official AMC factsheets, KID/KIIDs, or regulatory portals above.
          </div>
        ) : (
          filtered.map((doc) => (
            <div key={doc.documentId} className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <EvidenceBadge status={doc.verificationStatus} compact />
                    <span className="border border-[#1C1D1F]/25 px-1.5 py-0.5 font-mono text-[9.5px] uppercase">{doc.category}</span>
                    {doc.isSuperseded && <span className="border border-amber-700 text-amber-800 px-1.5 py-0.5 font-mono text-[9.5px] uppercase">Superseded</span>}
                  </div>
                  <h3 className="font-serif text-xl font-bold">{doc.title}</h3>
                  <p className="font-mono text-[10.5px] text-[#5A5D64]">
                    {doc.officialSource} · Pub: {doc.publicationDate || 'N/A'} · Retrieved: {doc.retrievalDate} · v{doc.version}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                  {doc.sourceUrl && (
                    <a href={doc.sourceUrl} target="_blank" rel="noreferrer" className="border border-[#0F4C81] text-[#0F4C81] dark:text-sky-400 px-2 py-1 hover:underline">
                      Open Source ↗
                    </a>
                  )}
                  <button type="button" onClick={() => setExtractDocId(extractDocId === doc.documentId ? null : doc.documentId)} className="border border-[#1C1D1F]/30 px-2 py-1">
                    Extract Field
                  </button>
                  {!doc.isSuperseded && (
                    <button type="button" onClick={() => onSaveDocument({ ...doc, isSuperseded: true, updatedAt: new Date().toISOString() })} className="border border-amber-700/50 text-amber-800 px-2 py-1">
                      Mark Superseded
                    </button>
                  )}
                </div>
              </div>
              {doc.analystNotes && <p className="text-[#5A5D64] dark:text-[#A8A29E]">{doc.analystNotes}</p>}
              {doc.extractedEvidence.length > 0 && (
                <div className="border-t border-[#1C1D1F]/10 pt-2 space-y-1 font-mono text-[10.5px]">
                  <p className="uppercase text-[#5A5D64] text-[9.5px]">Extracted Field Evidence:</p>
                  {doc.extractedEvidence.map((ev) => (
                    <p key={ev.id}>
                      <strong>{ev.fieldName}</strong>: {ev.originalValue}{ev.unit || ''} (p. {ev.pageNumber || '—'}, {ev.observationDate || '—'})
                    </p>
                  ))}
                </div>
              )}
              {extractDocId === doc.documentId && (
                <div className="border-t border-[#1C1D1F]/15 pt-2 flex flex-wrap gap-2 items-center">
                  <input value={exField} onChange={(e) => setExField(e.target.value)} placeholder="Field name" className="border border-[#1C1D1F]/30 px-2 py-1" />
                  <input value={exValue} onChange={(e) => setExValue(e.target.value)} placeholder="Original value" className="border border-[#1C1D1F]/30 px-2 py-1" />
                  <input value={exUnit} onChange={(e) => setExUnit(e.target.value)} placeholder="Unit" className="w-16 border border-[#1C1D1F]/30 px-2 py-1" />
                  <input value={exPage} onChange={(e) => setExPage(e.target.value)} placeholder="Page #" className="w-20 border border-[#1C1D1F]/30 px-2 py-1" />
                  <button type="button" onClick={() => handleExtractEvidence(doc)} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-1 font-mono text-[10px] font-bold uppercase text-white">
                    Record Evidence
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ResearchDocumentsView;

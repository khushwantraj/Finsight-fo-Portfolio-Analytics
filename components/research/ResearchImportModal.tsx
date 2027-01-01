import React, { useState } from 'react';
import type {
  FundShareClass,
  FundStrategy,
  ImportBatch,
  ImportDatasetType,
  ResearchCurrency,
  ResearchWorkspaceState,
} from '../../types/research';
import {
  IMPORT_TEMPLATES,
  buildTemplateCsv,
  buildTemplateXlsxBytes,
  generateResearchId,
  getImportTemplate,
  parseDelimitedTextRows,
  parseJsonResearchRows,
  parseResearchXlsxArrayBuffer,
  triggerDownload,
  validateImportRows,
  type ImportValidationResult,
} from '../../utils/researchEngine';

interface ResearchImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: ResearchWorkspaceState;
  onCommitImport: (params: {
    datasetType: ImportDatasetType;
    fileName: string;
    format: ImportBatch['format'];
    mappedRows: Array<Record<string, string>>;
    duplicatePolicy: 'skip' | 'update';
    validation: ImportValidationResult;
  }) => ImportBatch;
  onRollbackBatch: (batchId: string) => void;
}

const ResearchImportModal: React.FC<ResearchImportModalProps> = ({
  isOpen,
  onClose,
  state,
  onCommitImport,
  onRollbackBatch,
}) => {
  const [step, setStep] = useState<number>(1);
  const [datasetType, setDatasetType] = useState<ImportDatasetType>('strategy_master');
  const [fileName, setFileName] = useState('manual-paste.csv');
  const [format, setFormat] = useState<ImportBatch['format']>('CSV');
  const [pasteText, setPasteText] = useState('');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, string>>>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'update'>('skip');
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [committedBatch, setCommittedBatch] = useState<ImportBatch | null>(null);

  if (!isOpen) return null;
  const tpl = getImportTemplate(datasetType);

  const resetToStep1 = () => {
    setStep(1);
    setRawHeaders([]);
    setRawRows([]);
    setColumnMap({});
    setValidation(null);
    setParseError(null);
    setCommittedBatch(null);
  };

  const applyParsedData = (headers: string[], rows: Array<Record<string, string>>, srcName: string, fmt: ImportBatch['format']) => {
    setRawHeaders(headers);
    setRawRows(rows);
    setFileName(srcName);
    setFormat(fmt);
    const autoMap: Record<string, string> = {};
    tpl.columns.forEach((col) => {
      const exact = headers.find((h) => h.toLowerCase() === col.toLowerCase());
      if (exact) autoMap[col] = exact;
    });
    setColumnMap(autoMap);
    setStep(3);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setParseError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const res = parseResearchXlsxArrayBuffer(buf);
        if (res.rows.length === 0) {
          setParseError('The Excel workbook contains no data rows in the first sheet.');
          return;
        }
        applyParsedData(res.headers, res.rows, file.name, 'XLSX');
      } else if (lower.endsWith('.json')) {
        const txt = await file.text();
        const res = parseJsonResearchRows(txt);
        applyParsedData(res.headers, res.rows, file.name, 'JSON');
      } else if (lower.endsWith('.tsv')) {
        const txt = await file.text();
        const res = parseDelimitedTextRows(txt, '\t');
        applyParsedData(res.headers, res.rows, file.name, 'TSV');
      } else {
        const txt = await file.text();
        const res = parseDelimitedTextRows(txt, ',');
        applyParsedData(res.headers, res.rows, file.name, 'CSV');
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse uploaded file.');
    }
  };

  const handleParsePaste = () => {
    setParseError(null);
    if (!pasteText.trim()) {
      setParseError('Paste CSV, TSV, or JSON rows before continuing.');
      return;
    }
    try {
      if (pasteText.trim().startsWith('[') || pasteText.trim().startsWith('{')) {
        const res = parseJsonResearchRows(pasteText);
        applyParsedData(res.headers, res.rows, 'pasted-data.json', 'JSON');
      } else {
        const fmt = pasteText.includes('\t') ? 'TSV' : 'CSV';
        const res = parseDelimitedTextRows(pasteText, fmt === 'TSV' ? '\t' : ',');
        applyParsedData(res.headers, res.rows, `spreadsheet-paste.${fmt.toLowerCase()}`, 'Paste');
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse pasted data.');
    }
  };

  const getMappedRows = (): Array<Record<string, string>> =>
    rawRows.map((row) => {
      const out: Record<string, string> = {};
      tpl.columns.forEach((col) => {
        const srcCol = columnMap[col];
        out[col] = srcCol ? (row[srcCol] ?? '') : (row[col] ?? '');
      });
      return out;
    });

  const handleRunValidation = () => {
    const mapped = getMappedRows();
    const res = validateImportRows({
      datasetType,
      rows: mapped,
      existingState: state,
    });
    setValidation(res);
    setStep(5);
  };

  const handleCommit = () => {
    if (!validation) return;
    const mapped = getMappedRows();
    const batch = onCommitImport({
      datasetType,
      fileName,
      format,
      mappedRows: mapped,
      duplicatePolicy,
      validation,
    });
    setCommittedBatch(batch);
    setStep(10);
  };

  const downloadXlsxTemplate = () => {
    const bytes = buildTemplateXlsxBytes(datasetType);
    const arrayBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerDownload(
      arrayBuf,
      `finsight_${datasetType}_template.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  };

  const downloadCsvTemplate = () => {
    triggerDownload(
      buildTemplateCsv(datasetType),
      `finsight_${datasetType}_template.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Research Data Import Wizard"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-none border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-[#F7F5F0] dark:bg-[#141416] text-[#1C1D1F] dark:text-[#F3EFE6] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-5 py-3.5 bg-white dark:bg-[#1C1D20]">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#0F4C81] dark:text-sky-400">
              Research Data Import Centre · Native XLSX / CSV / TSV / JSON
            </p>
            <h2 className="font-serif text-2xl font-bold leading-tight">
              Step {step} of 11 — {step === 1 ? 'Select Dataset & Template' : step === 2 ? 'Upload or Paste Source' : step === 3 ? 'Preview Original Data' : step === 4 ? 'Map Source Columns' : step === 5 ? 'Type & Financial Validation' : step === 6 ? 'Duplicate Resolution' : step === 7 ? 'Review Errors & Warnings' : step === 8 ? 'Review Proposed Changes' : step === 9 ? 'Confirm Import' : step === 10 ? 'Import Summary' : 'Rollback'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2.5 py-1 font-mono text-[10px] uppercase">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {parseError && (
            <div className="border border-red-700/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-red-900 dark:text-red-200">
              {parseError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[#5A5D64] dark:text-[#A8A29E]">
                Choose one of 12 validated financial dataset templates. Download genuine native Excel (<code>.xlsx</code>) or formula-safe <code>.csv</code> templates.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {IMPORT_TEMPLATES.map((t) => (
                  <button
                    key={t.type}
                    type="button"
                    onClick={() => setDatasetType(t.type)}
                    className={`p-3 text-left border transition-colors ${
                      datasetType === t.type
                        ? 'border-[#0F4C81] bg-sky-50 dark:border-sky-400 dark:bg-sky-950/35'
                        : 'border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20]'
                    }`}
                  >
                    <p className="font-mono text-[11px] font-bold">{t.label}</p>
                    <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E] mt-1">{t.description}</p>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-4">
                <button type="button" onClick={downloadXlsxTemplate} className="border border-[#1C1D1F] dark:border-[#F3EFE6] px-3 py-2 font-mono text-[10px] font-bold uppercase hover:bg-[#1C1D1F] hover:text-white">
                  Download .XLSX Template
                </button>
                <button type="button" onClick={downloadCsvTemplate} className="border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/40 px-3 py-2 font-mono text-[10px] uppercase">
                  Download .CSV Template
                </button>
                <button type="button" onClick={() => setStep(2)} className="ml-auto border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">
                  Next: Upload File →
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="border border-dashed border-[#1C1D1F]/40 dark:border-[#F3EFE6]/40 bg-white dark:bg-[#1C1D20] p-6 text-center space-y-3">
                <p className="font-mono text-[11px] font-bold uppercase">
                  Upload .XLSX, .CSV, .TSV, or .JSON ({tpl.label})
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.json"
                  onChange={(e) => void handleFileChange(e)}
                  className="text-xs mx-auto block"
                />
                <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
                  Required columns: <code>{tpl.requiredColumns.join(', ')}</code>
                </p>
              </div>
              <div className="space-y-2">
                <label htmlFor="paste-import" className="font-mono text-[10px] font-bold uppercase">
                  Or Paste Spreadsheet Rows (CSV / TSV / JSON)
                </label>
                <textarea
                  id="paste-import"
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={`${tpl.columns.slice(0, 6).join(',')}\n...`}
                  className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] p-2.5 font-mono text-[11px]"
                />
                <div className="flex justify-between">
                  <button type="button" onClick={() => setStep(1)} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">← Back</button>
                  <button type="button" onClick={handleParsePaste} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Parse Pasted Data →</button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="font-mono text-[10px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">
                File: {fileName} ({format}) · {rawRows.length} row(s) detected · {rawHeaders.length} column(s)
              </p>
              <div className="overflow-x-auto border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20]">
                <table className="w-full text-[11px] font-mono">
                  <thead className="bg-[#EFECE5] dark:bg-[#232428]">
                    <tr>{rawHeaders.map((h) => <th key={h} className="px-2 py-1.5 text-left border-b border-[#1C1D1F]/15 whitespace-nowrap">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C1D1F]/10">
                    {rawRows.slice(0, 8).map((r, i) => (
                      <tr key={i}>{rawHeaders.map((h) => <td key={h} className="px-2 py-1 whitespace-nowrap">{r[h]}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => setStep(2)} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">← Back</button>
                <button type="button" onClick={() => setStep(4)} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Map Columns →</button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <p className="text-[#5A5D64] dark:text-[#A8A29E]">Map source columns to FinSight target schema fields. Required fields are marked *.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {tpl.columns.map((col) => (
                  <label key={col} className="flex items-center justify-between gap-2 border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                    <span className="font-mono text-[10px] font-bold">
                      {col}{tpl.requiredColumns.includes(col) ? ' *' : ''}
                    </span>
                    <select
                      value={columnMap[col] || ''}
                      onChange={(e) => setColumnMap((prev) => ({ ...prev, [col]: e.target.value }))}
                      className="border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1 text-[11px]"
                    >
                      <option value="">(Skip / Blank)</option>
                      {rawHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => setStep(3)} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">← Back</button>
                <button type="button" onClick={handleRunValidation} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Validate Rows →</button>
              </div>
            </div>
          )}

          {step >= 5 && step <= 9 && validation && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
                <div className="border border-emerald-700/50 bg-emerald-50 dark:bg-emerald-950/35 p-2.5">
                  <p className="text-[9.5px] uppercase">Valid Rows</p>
                  <p className="text-lg font-bold">{validation.validRows.length}</p>
                </div>
                <div className="border border-red-700/50 bg-red-50 dark:bg-red-950/35 p-2.5">
                  <p className="text-[9.5px] uppercase">Errors (Blocked)</p>
                  <p className="text-lg font-bold">{validation.errors.length}</p>
                </div>
                <div className="border border-amber-700/50 bg-amber-50 dark:bg-amber-950/35 p-2.5">
                  <p className="text-[9.5px] uppercase">Warnings</p>
                  <p className="text-lg font-bold">{validation.warnings.length}</p>
                </div>
                <div className="border border-sky-700/50 bg-sky-50 dark:bg-sky-950/35 p-2.5">
                  <p className="text-[9.5px] uppercase">Duplicates</p>
                  <p className="text-lg font-bold">{validation.duplicateRows.length}</p>
                </div>
              </div>

              {validation.duplicateRows.length > 0 && (
                <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] p-3 space-y-2">
                  <p className="font-mono text-[10px] font-bold uppercase">Step 6 — Duplicate Resolution Policy</p>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1.5">
                      <input type="radio" checked={duplicatePolicy === 'skip'} onChange={() => setDuplicatePolicy('skip')} />
                      Skip duplicate rows (preserve verified records)
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="radio" checked={duplicatePolicy === 'update'} onChange={() => setDuplicatePolicy('update')} />
                      Update non-empty fields only (never erase verified data)
                    </label>
                  </div>
                </div>
              )}

              {(validation.errors.length > 0 || validation.warnings.length > 0) && (
                <div className="max-h-48 overflow-y-auto border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20] divide-y divide-[#1C1D1F]/10">
                  {validation.errors.map((err, i) => (
                    <div key={`e-${i}`} className="px-3 py-1.5 text-[11px] text-red-800 dark:text-red-300 font-mono">
                      ERROR Row {err.rowIndex} [{err.field}]: {err.message}
                    </div>
                  ))}
                  {validation.warnings.map((w, i) => (
                    <div key={`w-${i}`} className="px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300 font-mono">
                      WARN Row {w.rowIndex} [{w.field}]: {w.message}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setStep(4)} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">← Fix Mapping</button>
                <button
                  type="button"
                  disabled={validation.validRows.length === 0}
                  onClick={handleCommit}
                  className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white disabled:opacity-40"
                >
                  Confirm &amp; Import {validation.validRows.length} Valid Row(s)
                </button>
              </div>
            </div>
          )}

          {step === 10 && committedBatch && (
            <div className="space-y-4">
              <div className="border-2 border-emerald-700 bg-emerald-50 dark:bg-emerald-950/35 p-4 space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase text-emerald-900 dark:text-emerald-200">
                  Import Summary — Batch {committedBatch.batchId}
                </p>
                <p className="text-sm font-semibold">{committedBatch.summary}</p>
                <p className="font-mono text-[11px] tabular-nums">
                  Processed: {committedBatch.rowsProcessed} · Added: {committedBatch.rowsAdded} · Updated: {committedBatch.rowsUpdated} · Skipped: {committedBatch.rowsSkipped} · Errors: {committedBatch.errorsCount}
                </p>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={resetToStep1} className="border border-[#1C1D1F]/35 px-3 py-2 font-mono text-[10px] uppercase">Import Another Dataset</button>
                <button type="button" onClick={onClose} className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white">Done</button>
              </div>
            </div>
          )}

          {/* Step 11 — Rollback History */}
          {state.importBatches.length > 0 && (
            <div className="border-t border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 pt-4 space-y-2">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E]">
                Step 11 — Recent Import Batches &amp; Safe Rollback
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {state.importBatches.slice(0, 6).map((b) => (
                  <div key={b.batchId} className="flex flex-wrap items-center justify-between gap-2 border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-white dark:bg-[#1C1D20] px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold truncate">{b.fileName} ({b.format})</p>
                      <p className="text-[10px] text-[#5A5D64] dark:text-[#A8A29E]">{b.summary}</p>
                    </div>
                    {b.rolledBack ? (
                      <span className="font-mono text-[10px] uppercase text-amber-700 dark:text-amber-300">Rolled Back</span>
                    ) : b.canRollback ? (
                      <button
                        type="button"
                        onClick={() => onRollbackBatch(b.batchId)}
                        className="border border-red-700/60 px-2 py-1 font-mono text-[10px] uppercase text-red-800 dark:text-red-300 hover:bg-red-700 hover:text-white"
                      >
                        Rollback Batch
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export function applyImportBatchToState(
  prev: ResearchWorkspaceState,
  params: {
    datasetType: ImportDatasetType;
    fileName: string;
    format: ImportBatch['format'];
    mappedRows: Array<Record<string, string>>;
    duplicatePolicy: 'skip' | 'update';
    validation: ImportValidationResult;
  }
): { nextState: ResearchWorkspaceState; batch: ImportBatch } {
  const nowIso = new Date().toISOString();
  const nextStrategies: FundStrategy[] = [...prev.strategies];
  const nextShareClasses: FundShareClass[] = [...prev.shareClasses];
  const nextListings = [...prev.listings];
  const nextDocs = [...prev.documents];
  const nextNavSeries = { ...prev.navSeries };
  const nextFx = [...prev.historicalFx];

  const addedStrategyIds: string[] = [];
  const addedShareClassIds: string[] = [];
  const addedListingIds: string[] = [];
  const addedDocumentIds: string[] = [];
  let rowsAdded = 0;
  let rowsUpdated = 0;
  let rowsSkipped = params.validation.errors.length;

  const validSet = new Set(params.validation.validRows);

  for (const row of params.mappedRows) {
    if (!validSet.has(row)) continue;

    if (params.datasetType === 'strategy_master') {
      const idx = nextStrategies.findIndex(
        (s) =>
          (row.strategyId && s.strategyId === row.strategyId) ||
          (s.officialName.toLowerCase() === row.officialName.toLowerCase() &&
            s.managementCompany.toLowerCase() === row.managementCompany.toLowerCase())
      );
      if (idx >= 0) {
        if (params.duplicatePolicy === 'skip') {
          rowsSkipped++;
          continue;
        }
        const cur = nextStrategies[idx];
        nextStrategies[idx] = {
          ...cur,
          benchmark: row.benchmark || cur.benchmark,
          domicile: row.domicile || cur.domicile,
          totalAum: row.totalAum ? Number(row.totalAum) : cur.totalAum,
          aumCurrency: (row.aumCurrency?.toUpperCase() as FundStrategy['aumCurrency']) || cur.aumCurrency,
          sourceUrl: row.sourceUrl || cur.sourceUrl,
          updatedAt: nowIso,
        };
        rowsUpdated++;
      } else {
        const id = row.strategyId?.trim() || generateResearchId('strat');
        addedStrategyIds.push(id);
        nextStrategies.push({
          strategyId: id,
          officialName: row.officialName.trim(),
          managementCompany: row.managementCompany.trim(),
          assetClass: (row.assetClass as FundStrategy['assetClass']) || 'Equity',
          category: (row.category as FundStrategy['category']) || 'Flexi Cap Equity',
          activePassive: (row.activePassive as FundStrategy['activePassive']) || 'Unknown',
          legalStructure: (row.legalStructure as FundStrategy['legalStructure']) || 'Mutual Fund',
          domicile: row.domicile || undefined,
          inceptionDate: row.inceptionDate || undefined,
          fundStatus: (row.fundStatus as FundStrategy['fundStatus']) || 'Active',
          benchmark: row.benchmark || undefined,
          totalAum: row.totalAum ? Number(row.totalAum) : null,
          aumCurrency: (row.aumCurrency?.toUpperCase() as FundStrategy['aumCurrency']) || undefined,
          researchStatus: 'Discovered',
          verificationStatus: row.sourceUrl ? 'user_entered_reviewed' : 'user_entered_unverified',
          accessibilityStatus: 'insufficient_information',
          sourceProvider: row.sourceProvider || params.fileName,
          sourceUrl: row.sourceUrl || undefined,
          fieldEvidence: {},
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        rowsAdded++;
      }
    } else if (params.datasetType === 'share_class_master') {
      const parent =
        nextStrategies.find((s) => s.strategyId === row.strategyId) ||
        nextStrategies.find((s) => s.officialName.toLowerCase() === (row.strategyName || '').toLowerCase());
      if (!parent) {
        rowsSkipped++;
        continue;
      }
      const existingIdx = nextShareClasses.findIndex(
        (c) => row.isin && c.isin?.toUpperCase() === row.isin.trim().toUpperCase()
      );
      if (existingIdx >= 0 && params.duplicatePolicy === 'skip') {
        rowsSkipped++;
        continue;
      }
      const id = generateResearchId('sc');
      addedShareClassIds.push(id);
      nextShareClasses.push({
        shareClassId: id,
        strategyId: parent.strategyId,
        shareClassName: row.shareClassName.trim(),
        isin: row.isin?.trim().toUpperCase() || undefined,
        sedol: row.sedol?.trim().toUpperCase() || undefined,
        amfiSchemeCode: row.amfiSchemeCode?.trim() || undefined,
        baseCurrency: (row.baseCurrency.toUpperCase() as FundShareClass['baseCurrency']),
        shareClassCurrency: ((row.shareClassCurrency || row.baseCurrency).toUpperCase() as FundShareClass['shareClassCurrency']),
        hedgingStatus: (row.hedgingStatus as FundShareClass['hedgingStatus']) || 'Unknown',
        distributionPolicy: (row.distributionPolicy as FundShareClass['distributionPolicy']) || 'Unknown',
        planType: (row.planType as FundShareClass['planType']) || 'Unknown',
        ongoingChargesPct: row.ongoingChargesPct ? Number(row.ongoingChargesPct) : null,
        latestNav: row.latestNav ? Number(row.latestNav) : null,
        navDate: row.navDate || undefined,
        verificationStatus: 'user_entered_unverified',
        sourceProvider: row.sourceProvider || params.fileName,
        navObservationCount: row.latestNav ? 1 : 0,
        fieldEvidence: {},
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      rowsAdded++;
    } else if (params.datasetType === 'exchange_listings') {
      const sc =
        nextShareClasses.find((c) => c.shareClassId === row.shareClassId) ||
        nextShareClasses.find((c) => row.isin && c.isin?.toUpperCase() === row.isin.trim().toUpperCase());
      if (!sc) {
        rowsSkipped++;
        continue;
      }
      const id = generateResearchId('lst');
      addedListingIds.push(id);
      nextListings.push({
        listingId: id,
        shareClassId: sc.shareClassId,
        exchange: row.exchange.trim().toUpperCase(),
        ticker: row.ticker.trim().toUpperCase(),
        tradingCurrency: row.tradingCurrency.toUpperCase() as FundShareClass['baseCurrency'],
        quoteUnit: (row.quoteUnit === 'GBX' ? 'GBX' : row.quoteUnit.toUpperCase()) as FundShareClass['baseCurrency'],
        tradingStatus: 'Active',
        marketPrice: row.marketPrice ? Number(row.marketPrice) : null,
        marketPriceDate: row.marketPriceDate || undefined,
        sourceProvider: row.sourceProvider || params.fileName,
        verificationStatus: 'user_entered_unverified',
        fieldEvidence: {},
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      rowsAdded++;
    } else if (params.datasetType === 'historical_nav') {
      const sc =
        nextShareClasses.find((c) => c.shareClassId === row.shareClassId) ||
        nextShareClasses.find((c) => row.isin && c.isin?.toUpperCase() === row.isin.trim().toUpperCase()) ||
        nextShareClasses.find((c) => row.amfiSchemeCode && c.amfiSchemeCode === row.amfiSchemeCode.trim());
      if (!sc) {
        rowsSkipped++;
        continue;
      }
      const existingSeries = nextNavSeries[sc.shareClassId] || {
        shareClassId: sc.shareClassId,
        symbolOrCode: sc.amfiSchemeCode ? `AMFI:${sc.amfiSchemeCode}` : sc.isin || sc.shareClassId,
        source: row.sourceProvider || params.fileName,
        currency: (row.currency === 'GBX' ? 'GBX' : row.currency.toUpperCase()) as FundShareClass['baseCurrency'],
        frequency: 'Daily' as const,
        isPriceOnly: row.isPriceOnly !== 'false',
        retrievedAt: nowIso,
        observations: [],
      };
      const obsMap = new Map(existingSeries.observations.map((o) => [o.date, o]));
      if (obsMap.has(row.date) && params.duplicatePolicy === 'skip') {
        rowsSkipped++;
        continue;
      }
      obsMap.set(row.date, {
        date: row.date,
        nav: Number(row.nav),
        currency: (row.currency === 'GBX' ? 'GBX' : row.currency.toUpperCase()) as FundShareClass['baseCurrency'],
        source: row.sourceProvider || params.fileName,
        retrievedAt: nowIso,
        isPriceOnly: row.isPriceOnly !== 'false',
      });
      const sorted = Array.from(obsMap.values()).sort((a, b) => a.date.localeCompare(b.date));
      nextNavSeries[sc.shareClassId] = { ...existingSeries, observations: sorted };
      const scIdx = nextShareClasses.findIndex((c) => c.shareClassId === sc.shareClassId);
      if (scIdx >= 0) {
        nextShareClasses[scIdx] = {
          ...nextShareClasses[scIdx],
          latestNav: sorted[sorted.length - 1].nav,
          navDate: sorted[sorted.length - 1].date,
          navObservationCount: sorted.length,
          navStartDate: sorted[0].date,
          navEndDate: sorted[sorted.length - 1].date,
          updatedAt: nowIso,
        };
      }
      rowsAdded++;
    } else if (params.datasetType === 'fund_expenses') {
      const idx = nextShareClasses.findIndex(
        (c) =>
          (row.shareClassId && c.shareClassId === row.shareClassId) ||
          (row.isin && c.isin?.toUpperCase() === row.isin.trim().toUpperCase()) ||
          (row.amfiSchemeCode && c.amfiSchemeCode === row.amfiSchemeCode.trim())
      );
      if (idx < 0) {
        rowsSkipped++;
        continue;
      }
      const cur = nextShareClasses[idx];
      nextShareClasses[idx] = {
        ...cur,
        ongoingChargesPct: row.ongoingChargesPct ? Number(row.ongoingChargesPct) : cur.ongoingChargesPct,
        terPct: row.terPct ? Number(row.terPct) : cur.terPct,
        amcFeePct: row.amcFeePct ? Number(row.amcFeePct) : cur.amcFeePct,
        transactionCostsPct: row.transactionCostsPct ? Number(row.transactionCostsPct) : cur.transactionCostsPct,
        performanceFeePct: row.performanceFeePct ? Number(row.performanceFeePct) : cur.performanceFeePct,
        exitLoadText: row.exitLoadText || cur.exitLoadText,
        updatedAt: nowIso,
      };
      rowsUpdated++;
    } else if (params.datasetType === 'fund_aum') {
      const idx = nextStrategies.findIndex(
        (s) =>
          (row.strategyId && s.strategyId === row.strategyId) ||
          (row.officialName && s.officialName.toLowerCase() === row.officialName.toLowerCase())
      );
      if (idx < 0) {
        rowsSkipped++;
        continue;
      }
      nextStrategies[idx] = {
        ...nextStrategies[idx],
        totalAum: Number(row.totalAum),
        aumCurrency: row.aumCurrency.toUpperCase() as FundStrategy['aumCurrency'],
        aumObservationDate: row.aumObservationDate,
        updatedAt: nowIso,
      };
      rowsUpdated++;
    } else if (params.datasetType === 'benchmark_info') {
      const idx = nextStrategies.findIndex(
        (s) =>
          (row.strategyId && s.strategyId === row.strategyId) ||
          (row.officialName && s.officialName.toLowerCase() === row.officialName.toLowerCase())
      );
      if (idx < 0) {
        rowsSkipped++;
        continue;
      }
      nextStrategies[idx] = {
        ...nextStrategies[idx],
        benchmark: row.benchmark,
        benchmarkType: row.benchmarkType || nextStrategies[idx].benchmarkType,
        alternativeBenchmark: row.alternativeBenchmark || nextStrategies[idx].alternativeBenchmark,
        updatedAt: nowIso,
      };
      rowsUpdated++;
    } else if (params.datasetType === 'fund_manager_info') {
      const idx = nextStrategies.findIndex(
        (s) =>
          (row.strategyId && s.strategyId === row.strategyId) ||
          (row.officialName && s.officialName.toLowerCase() === row.officialName.toLowerCase())
      );
      if (idx < 0) {
        rowsSkipped++;
        continue;
      }
      nextStrategies[idx] = {
        ...nextStrategies[idx],
        investmentManager: row.investmentManager,
        investmentTeam: row.investmentTeam || nextStrategies[idx].investmentTeam,
        managerTenure: row.managerTenure || nextStrategies[idx].managerTenure,
        updatedAt: nowIso,
      };
      rowsUpdated++;
    } else if (params.datasetType === 'document_registry') {
      const docId = generateResearchId('doc');
      addedDocumentIds.push(docId);
      nextDocs.push({
        documentId: docId,
        title: row.title,
        category: (row.category as ResearchWorkspaceState['documents'][number]['category']) || 'Monthly Factsheet',
        linkedStrategyId: row.linkedStrategyId || undefined,
        officialSource: row.officialSource,
        sourceUrl: row.sourceUrl || undefined,
        publicationDate: row.publicationDate || undefined,
        reportingPeriod: row.reportingPeriod || undefined,
        retrievalDate: nowIso.split('T')[0],
        verificationStatus: row.sourceUrl ? 'user_entered_reviewed' : 'user_entered_unverified',
        version: row.version || '1.0',
        analystNotes: row.analystNotes || undefined,
        extractedEvidence: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      rowsAdded++;
    } else if (params.datasetType === 'historical_fx') {
      nextFx.push({
        base: row.base.toUpperCase() as ResearchCurrency,
        quote: row.quote.toUpperCase() as ResearchCurrency,
        date: row.date,
        rate: Number(row.rate),
        source: row.sourceProvider || params.fileName,
      });
      rowsAdded++;
    } else if (params.datasetType === 'eligibility_evidence') {
      const idx = nextStrategies.findIndex(
        (s) =>
          (row.strategyId && s.strategyId === row.strategyId) ||
          (row.officialName && s.officialName.toLowerCase() === row.officialName.toLowerCase())
      );
      if (idx < 0) {
        rowsSkipped++;
        continue;
      }
      nextStrategies[idx] = {
        ...nextStrategies[idx],
        accessibilityStatus: (row.accessibilityStatus as FundStrategy['accessibilityStatus']) || 'requires_verification',
        accessibilityEvidenceDate: row.evidenceDate,
        accessibilityEvidenceUrl: row.evidenceUrl || undefined,
        accessibilityNotes: row.notes || undefined,
        updatedAt: nowIso,
      };
      rowsUpdated++;
    } else {
      rowsSkipped++;
    }
  }

  const batch: ImportBatch = {
    batchId: generateResearchId('batch'),
    datasetType: params.datasetType,
    fileName: params.fileName,
    format: params.format,
    importedAt: nowIso,
    rowsProcessed: params.mappedRows.length,
    rowsAdded,
    rowsUpdated,
    rowsSkipped,
    warningsCount: params.validation.warnings.length,
    errorsCount: params.validation.errors.length,
    canRollback: true,
    rollbackData: {
      addedStrategyIds,
      addedShareClassIds,
      addedListingIds,
      addedDocumentIds,
      previousStrategies: prev.strategies,
      previousShareClasses: prev.shareClasses,
    },
    summary: `Imported ${params.datasetType}: ${rowsAdded} added, ${rowsUpdated} updated, ${rowsSkipped} skipped.`,
  };

  return {
    nextState: {
      ...prev,
      strategies: nextStrategies,
      shareClasses: nextShareClasses,
      listings: nextListings,
      documents: nextDocs,
      navSeries: nextNavSeries,
      historicalFx: nextFx,
      importBatches: [batch, ...prev.importBatches],
      lastRefreshedAt: nowIso,
    },
    batch,
  };
}

export default ResearchImportModal;

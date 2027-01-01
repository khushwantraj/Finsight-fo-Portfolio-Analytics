import React, { useState } from 'react';
import type {
  BenchmarkRecord,
  BenchmarkType,
  FreshnessPolicy,
  ResearchCurrency,
  ResearchPersistenceStatus,
  ResearchPreferences,
  ResearchWorkspaceState,
} from '../../types/research';
import { RESEARCH_CURRENCIES, generateResearchId, triggerDownload } from '../../utils/researchEngine';
import { DEFAULT_FRESHNESS_POLICY } from '../../utils/research/researchQuality';
import { buildInstitutionalResearchWorkbookBytes, buildPublicationPackage } from '../../utils/research/researchExports';
import { fetchHistoricalFxPair } from '../../services/marketDataService';
import { PersistenceBadge } from './ResearchBadges';

interface ResearchSettingsViewProps {
  state: ResearchWorkspaceState;
  persistenceStatus: ResearchPersistenceStatus;
  persistenceBackend: string;
  isDemoMode: boolean;
  onUpdatePreferences: (prefs: ResearchPreferences) => void;
  onUpdateRiskFreeRate?: (ratePct: number | null, source: string) => void;
  onUpdateFreshnessPolicy?: (policy: FreshnessPolicy) => void;
  onSaveBenchmark?: (bm: BenchmarkRecord) => void;
  onDeleteBenchmark?: (benchmarkId: string) => void;
  onResetLocalResearch: () => void;
}

const ResearchSettingsView: React.FC<ResearchSettingsViewProps> = ({
  state,
  persistenceStatus,
  persistenceBackend,
  isDemoMode,
  onUpdatePreferences,
  onUpdateRiskFreeRate,
  onUpdateFreshnessPolicy,
  onSaveBenchmark,
  onDeleteBenchmark,
  onResetLocalResearch,
}) => {
  const [fxBase, setFxBase] = useState<ResearchCurrency>('INR');
  const [fxQuote, setFxQuote] = useState<ResearchCurrency>('GBP');
  const [fxStatus, setFxStatus] = useState<string | null>(null);
  const [loadingFx, setLoadingFx] = useState(false);

  const [rfrInput, setRfrInput] = useState(
    state.riskFreeRatePct !== null && state.riskFreeRatePct !== undefined ? String(state.riskFreeRatePct) : ''
  );
  const [rfrSource, setRfrSource] = useState(state.riskFreeRateSource || '');
  const [feedback, setFeedback] = useState<string | null>(null);

  const policy = state.freshnessPolicy || DEFAULT_FRESHNESS_POLICY;
  const [curDays, setCurDays] = useState(String(policy.maxCurrentBusinessDays));
  const [delDays, setDelDays] = useState(String(policy.maxDelayedBusinessDays));
  const [stDays, setStDays] = useState(String(policy.maxStaleBusinessDays));

  // Benchmark Registry Form
  const [bmName, setBmName] = useState('');
  const [bmCode, setBmCode] = useState('');
  const [bmProvider, setBmProvider] = useState('');
  const [bmCurrency, setBmCurrency] = useState<ResearchCurrency>('INR');
  const [bmType, setBmType] = useState<BenchmarkType>('official_total_return');
  const [bmIsProxy, setBmIsProxy] = useState(false);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const testFxPair = async () => {
    setLoadingFx(true);
    setFxStatus(null);
    const res = await fetchHistoricalFxPair(fxBase, fxQuote, '1Y');
    setLoadingFx(false);
    if (!res.ok) {
      setFxStatus(`Historical currency conversion unavailable: ${res.error}`);
      return;
    }
    const last = res.points[res.points.length - 1];
    setFxStatus(`Verified ${res.base}/${res.quote}: ${res.points.length} daily observations via ${res.source}. Latest (${last.date}): 1 ${res.base} = ${last.rate} ${res.quote}.`);
  };

  const handleSaveRfr = () => {
    if (!onUpdateRiskFreeRate) return;
    if (!rfrInput.trim()) {
      onUpdateRiskFreeRate(null, '');
      notify('Risk-free rate cleared (Sharpe/Treynor/Alpha will display N/A).');
      return;
    }
    const parsed = Number(rfrInput);
    if (!Number.isFinite(parsed) || parsed < -5 || parsed > 25) {
      notify('Enter a valid annual risk-free rate between -5% and 25%.');
      return;
    }
    onUpdateRiskFreeRate(parsed, rfrSource.trim() || 'Analyst-configured assumption');
    notify(`Saved risk-free rate: ${parsed.toFixed(2)}% p.a.`);
  };

  const handleSaveFreshness = () => {
    if (!onUpdateFreshnessPolicy) return;
    const c = Math.max(1, Number(curDays) || 3);
    const d = Math.max(c + 1, Number(delDays) || 10);
    const s = Math.max(d + 1, Number(stDays) || 30);
    onUpdateFreshnessPolicy({
      ...policy,
      maxCurrentBusinessDays: c,
      maxDelayedBusinessDays: d,
      maxStaleBusinessDays: s,
    });
    notify(`Updated freshness thresholds (${c}d / ${d}d / ${s}d business days).`);
  };

  const handleAddBenchmark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveBenchmark || !bmName.trim() || !bmCode.trim()) return;
    onSaveBenchmark({
      benchmarkId: generateResearchId('bm'),
      name: bmName.trim(),
      identifier: bmCode.trim(),
      provider: bmProvider.trim() || 'Manual / Imported',
      currency: bmCurrency,
      returnType: bmType,
      isProxy: bmIsProxy,
      proxyDisclosure: bmIsProxy ? 'Proxy benchmark — disclose licensing and tracking basis differences.' : undefined,
      frequency: 'Monthly',
      verificationStatus: 'user_entered_unverified',
      observations: [],
      createdAt: new Date().toISOString(),
    });
    setBmName('');
    setBmCode('');
    setBmProvider('');
    notify('Registered benchmark metadata.');
  };

  const handleExport17SheetXlsx = () => {
    const bytes = buildInstitutionalResearchWorkbookBytes({ state });
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finsight_institutional_research_${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Exported 17-sheet institutional XLSX workbook.');
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
          Isolated From Personal Currency &amp; Portfolio
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">Research Settings &amp; Registry</h1>
      </div>

      {feedback && (
        <div role="status" className="border border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold">Reporting &amp; Table Preferences</h2>
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase">Default Research Reporting Currency (10 supported)</span>
            <select
              value={state.preferences.defaultCurrency}
              onChange={(e) => onUpdatePreferences({ ...state.preferences, defaultCurrency: e.target.value as ResearchCurrency })}
              className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2"
            >
              {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <span className="block text-[10.5px] text-[#5A5D64]">
              Changing Research currency never alters FinSight Personal currency (INR / USD). Historical data is never converted with today&rsquo;s spot rate.
            </span>
          </label>
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase">Table Density</span>
            <select
              value={state.preferences.tableDensity}
              onChange={(e) => onUpdatePreferences({ ...state.preferences, tableDensity: e.target.value as 'compact' | 'comfortable' })}
              className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2"
            >
              <option value="compact">Compact (Analyst)</option>
              <option value="comfortable">Comfortable</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase">Default Security Master Level</span>
            <select
              value={state.preferences.defaultViewLevel}
              onChange={(e) => onUpdatePreferences({ ...state.preferences, defaultViewLevel: e.target.value as 'strategy' | 'shareClass' | 'listing' })}
              className="w-full border border-[#1C1D1F]/35 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2"
            >
              <option value="strategy">Level 1 — Strategy</option>
              <option value="shareClass">Level 2 — Share Class</option>
              <option value="listing">Level 3 — Exchange Listing</option>
            </select>
          </label>
        </div>

        <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold">Persistence, Exports &amp; Publication</h2>
          <PersistenceBadge status={persistenceStatus} backend={persistenceBackend} />
          <p className="text-[#5A5D64] leading-relaxed">
            Local FinSight Research records are persisted in <strong>{persistenceBackend === 'indexeddb' ? 'IndexedDB' : 'localStorage'}</strong> (`finsight_research_db_v1`), isolated from FinSight Personal and Firebase cloud personal holdings.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={handleExport17SheetXlsx} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-2 font-mono text-[10px] font-bold uppercase">
              Export 17-Sheet XLSX
            </button>
            <button
              type="button"
              onClick={() => {
                const pkg = buildPublicationPackage(state, 'Research in Preparation');
                triggerDownload(JSON.stringify(pkg, null, 2), `finsight_publication_package_${new Date().toISOString().split('T')[0]}.json`, 'application/json');
                notify('Exported sanitized public JSON Publication Package.');
              }}
              className="border border-[#1C1D1F] px-3 py-2 font-mono text-[10px] font-bold uppercase"
            >
              Export Publication JSON
            </button>
            <button
              type="button"
              onClick={() => triggerDownload(JSON.stringify(state, null, 2), `finsight_research_backup_${new Date().toISOString().split('T')[0]}.json`, 'application/json')}
              className="border border-[#1C1D1F]/50 px-3 py-2 font-mono text-[10px] uppercase"
            >
              Backup Workspace JSON
            </button>
            <button
              type="button"
              disabled={isDemoMode}
              onClick={onResetLocalResearch}
              className="border border-red-700/60 text-red-800 dark:text-red-300 px-3 py-2 font-mono text-[10px] uppercase disabled:opacity-40"
            >
              Reset Local Research
            </button>
          </div>
          {isDemoMode && (
            <p className="text-[10.5px] text-[#9A3412]">Reset is disabled inside the read-only Public Showcase.</p>
          )}
        </div>
      </div>

      {/* Risk-Free Rate & Freshness Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold">Risk-Free Rate Assumption</h2>
          <p className="text-[11px] text-[#5A5D64]">
            FinSight never silently assumes 0%. Leave blank to keep Sharpe, Treynor, M², and Jensen&rsquo;s Alpha honestly reported as <strong>N/A</strong>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="number"
              step="0.05"
              value={rfrInput}
              onChange={(e) => setRfrInput(e.target.value)}
              placeholder="e.g. 4.25"
              aria-label="Annual risk-free rate percent"
              className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5 font-mono"
            />
            <input
              type="text"
              value={rfrSource}
              onChange={(e) => setRfrSource(e.target.value)}
              placeholder="Source & date (e.g. UK 3M T-Bill Dec 2026)"
              aria-label="Risk-free rate source"
              className="sm:col-span-2 border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-1.5"
            />
          </div>
          <button type="button" onClick={handleSaveRfr} disabled={!onUpdateRiskFreeRate} className="border border-[#0F4C81] bg-[#0F4C81] text-white px-3 py-1.5 font-mono text-[10px] font-bold uppercase disabled:opacity-40">
            Save Risk-Free Rate
          </button>
        </div>

        <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold">Freshness Policy (Business Days)</h2>
          <p className="text-[11px] text-[#5A5D64]">{policy.holidayCalendarNote}</p>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1"><span className="font-mono text-[9.5px] uppercase">Current ≤</span><input type="number" value={curDays} onChange={(e) => setCurDays(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1 font-mono" /></label>
            <label className="space-y-1"><span className="font-mono text-[9.5px] uppercase">Delayed ≤</span><input type="number" value={delDays} onChange={(e) => setDelDays(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1 font-mono" /></label>
            <label className="space-y-1"><span className="font-mono text-[9.5px] uppercase">Stale ≤</span><input type="number" value={stDays} onChange={(e) => setStDays(e.target.value)} className="w-full border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1 font-mono" /></label>
          </div>
          <button type="button" onClick={handleSaveFreshness} disabled={!onUpdateFreshnessPolicy} className="border border-[#1C1D1F] px-3 py-1.5 font-mono text-[10px] font-bold uppercase disabled:opacity-40">
            Save Freshness Thresholds
          </button>
        </div>
      </div>

      {/* Benchmark Registry */}
      <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <h2 className="font-serif text-xl font-bold">Benchmark Registry ({(state.benchmarks || []).length})</h2>
        <p className="text-[11px] text-[#5A5D64]">
          Register official index benchmarks or explicitly labelled proxy benchmarks. No proprietary benchmark values are hardcoded or fabricated.
        </p>
        <form onSubmit={handleAddBenchmark} className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
          <input value={bmName} onChange={(e) => setBmName(e.target.value)} placeholder="Benchmark name (e.g. MSCI India Net)" className="sm:col-span-2 border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
          <input value={bmCode} onChange={(e) => setBmCode(e.target.value)} placeholder="Identifier / Ticker" className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5 font-mono" />
          <input value={bmProvider} onChange={(e) => setBmProvider(e.target.value)} placeholder="Provider" className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5" />
          <select value={bmCurrency} onChange={(e) => setBmCurrency(e.target.value as ResearchCurrency)} className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={bmType} onChange={(e) => setBmType(e.target.value as BenchmarkType)} className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            <option value="official_total_return">Official Total Return</option>
            <option value="net_total_return">Net Total Return</option>
            <option value="price_return">Price Return</option>
            <option value="fund_proxy">Proxy Benchmark</option>
          </select>
          <label className="sm:col-span-4 flex items-center gap-2 text-[11px]">
            <input type="checkbox" checked={bmIsProxy} onChange={(e) => setBmIsProxy(e.target.checked)} />
            Label explicitly as proxy benchmark (discloses licensing/tracking caveats)
          </label>
          <button type="submit" disabled={!onSaveBenchmark || !bmName.trim() || !bmCode.trim()} className="sm:col-span-2 border border-[#0F4C81] bg-[#0F4C81] text-white py-1.5 font-mono text-[10px] font-bold uppercase disabled:opacity-40">
            Register Benchmark
          </button>
        </form>
        {(state.benchmarks || []).length > 0 && (
          <div className="divide-y divide-[#1C1D1F]/10 border-t border-[#1C1D1F]/10 pt-2">
            {(state.benchmarks || []).map((b) => (
              <div key={b.benchmarkId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{b.name}</span>{' '}
                  <span className="font-mono text-[10px] text-[#5A5D64]">({b.identifier} · {b.currency} · {b.returnType})</span>
                  {b.isProxy && <span className="ml-2 border border-amber-600 px-1 py-0.5 font-mono text-[9px] uppercase text-amber-800 dark:text-amber-300">Proxy</span>}
                </div>
                {onDeleteBenchmark && (
                  <button type="button" onClick={() => onDeleteBenchmark(b.benchmarkId)} className="border border-red-700/50 text-red-800 px-2 py-0.5 font-mono text-[9.5px] uppercase">
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ECB Historical FX Pair Verifier */}
      <div className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-3 text-xs">
        <h2 className="font-serif text-xl font-bold">Historical FX Availability Check (ECB Frankfurter API)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select value={fxBase} onChange={(e) => setFxBase(e.target.value as ResearchCurrency)} className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="font-mono">/</span>
          <select value={fxQuote} onChange={(e) => setFxQuote(e.target.value as ResearchCurrency)} className="border border-[#1C1D1F]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-1.5">
            {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button type="button" disabled={loadingFx || fxBase === fxQuote} onClick={() => void testFxPair()} className="border border-[#0F4C81] bg-[#0F4C81] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-white disabled:opacity-40">
            {loadingFx ? 'Checking…' : 'Check Verified Historical FX'}
          </button>
        </div>
        {fxStatus && <p className="font-mono text-[11px] text-[#1C1D1F] dark:text-[#F3EFE6]">{fxStatus}</p>}
      </div>
    </div>
  );
};

export default ResearchSettingsView;

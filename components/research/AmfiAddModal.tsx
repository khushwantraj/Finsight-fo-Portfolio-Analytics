import React, { useState } from 'react';
import {
  fetchAmfiSchemeNavSeries,
  searchAmfiSchemes,
} from '../../services/marketDataService';
import { PUBLIC_AMFI_REFERENCE_SCHEMES } from '../../data/researchSeed';
import type { AmfiNavSeriesResult, AmfiSchemeSearchItem } from '../../types';
import type {
  FundShareClass,
  FundStrategy,
  HistoricalNavSeries,
} from '../../types/research';
import {
  generateResearchId,
  inferAmfiSchemeMetadata,
} from '../../utils/researchEngine';

interface AmfiAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingStrategies: FundStrategy[];
  onSaveInstrument: (params: {
    strategy: FundStrategy;
    shareClass: FundShareClass;
    navSeries: HistoricalNavSeries;
    isNewStrategy: boolean;
  }) => void;
  readOnly?: boolean;
}

const AmfiAddModal: React.FC<AmfiAddModalProps> = ({
  isOpen,
  onClose,
  existingStrategies,
  onSaveInstrument,
  readOnly = false,
}) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<AmfiSchemeSearchItem[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [inspectingCode, setInspectingCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<AmfiNavSeriesResult | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [attachStrategyId, setAttachStrategyId] = useState<string>('auto');

  if (!isOpen) return null;

  const handleSearch = async (q?: string) => {
    const term = (q ?? query).trim();
    if (term.length < 2) {
      setSearchError('Enter at least 2 characters to search AMFI schemes.');
      return;
    }
    setSearching(true);
    setSearchError(null);
    setFetchError(null);
    const res = await searchAmfiSchemes(term);
    setSearching(false);
    if (!res.ok) {
      setSearchError(res.error || 'AMFI search provider is unavailable.');
      setResults([]);
      return;
    }
    setResults(res.items);
    if (res.items.length === 0) {
      setSearchError(`No AMFI schemes matched "${term}".`);
    }
  };

  const handleInspect = async (schemeCode: string) => {
    setInspectingCode(schemeCode);
    setFetchError(null);
    setPreview(null);
    const res = await fetchAmfiSchemeNavSeries(schemeCode, { fullHistory: true });
    setInspectingCode(null);
    if (!res.ok || !res.result) {
      setFetchError(res.error || `Failed to retrieve NAV history for AMFI ${schemeCode}.`);
      return;
    }
    setPreview(res.result);
    // Suggest matching existing strategy if cleaned name matches (share class separation!)
    const inferred = inferAmfiSchemeMetadata(res.result.schemeName, res.result.schemeCategory);
    const match = existingStrategies.find(
      (s) => s.officialName.trim().toLowerCase() === inferred.strategyName.trim().toLowerCase()
    );
    setAttachStrategyId(match ? match.strategyId : 'auto');
  };

  const handleAddToUniverse = () => {
    if (!preview) return;
    const nowIso = new Date().toISOString();
    const inferred = inferAmfiSchemeMetadata(preview.schemeName, preview.schemeCategory);
    const existingMatch =
      attachStrategyId !== 'auto'
        ? existingStrategies.find((s) => s.strategyId === attachStrategyId)
        : existingStrategies.find(
            (s) => s.officialName.trim().toLowerCase() === inferred.strategyName.trim().toLowerCase()
          );

    const strategyId = existingMatch ? existingMatch.strategyId : generateResearchId('strat');
    const shareClassId = generateResearchId('sc');
    const sourceUrl = `https://api.mfapi.in/mf/${preview.schemeCode}`;

    const strategy: FundStrategy = existingMatch
      ? {
          ...existingMatch,
          lastSuccessfulUpdate: nowIso,
          updatedAt: nowIso,
        }
      : {
          strategyId,
          officialName: inferred.strategyName,
          managementCompany: preview.fundHouse || 'AMFI Registered AMC',
          assetClass: inferred.assetClass,
          category: inferred.category,
          country: 'India',
          geographicExposure: 'India',
          activePassive: inferred.activePassive,
          domicile: 'India',
          legalStructure: 'Mutual Fund',
          regulatoryFramework: 'SEBI (Mutual Funds) Regulations',
          fundStatus: 'Active',
          totalAum: null,
          aumCurrency: 'INR',
          researchStatus: 'Discovered',
          verificationStatus: 'verified_provider_data',
          accessibilityStatus: 'requires_verification',
          accessibilityNotes:
            'Domestic Indian mutual fund scheme (INR). UK investor accessibility requires separate dated evidence.',
          sourceProvider: 'AMFI Mutual Fund API (api.mfapi.in)',
          sourceUrl,
          lastSuccessfulUpdate: nowIso,
          missingDataNotes:
            'ISIN, ongoing charges (OCF/TER), AUM, benchmark, manager name, hedging status, and official factsheet are not returned by api.mfapi.in and remain N/A or Unknown. Asset class/category are name-inferred and active/passive defaults to Unknown until verified.',
          fieldEvidence: {
            officialName: {
              fieldKey: 'officialName',
              sourceProvider: 'AMFI Mutual Fund API (api.mfapi.in)',
              sourceUrl,
              observationDate: preview.latestDate,
              retrievalTimestamp: nowIso,
              verificationStatus: 'verified_provider_data',
              originalValue: preview.schemeName,
            },
            managementCompany: {
              fieldKey: 'managementCompany',
              sourceProvider: 'AMFI Mutual Fund API (api.mfapi.in)',
              sourceUrl,
              observationDate: preview.latestDate,
              retrievalTimestamp: nowIso,
              verificationStatus: 'verified_provider_data',
              originalValue: preview.fundHouse,
            },
            category: {
              fieldKey: 'category',
              sourceProvider: 'AMFI name inference',
              retrievalTimestamp: nowIso,
              verificationStatus: 'estimated',
              verificationNotes: 'Inferred from scheme name/category text — requires official factsheet confirmation.',
              originalValue: inferred.category,
            },
            activePassive: {
              fieldKey: 'activePassive',
              sourceProvider: 'Not conclusively supplied by AMFI',
              retrievalTimestamp: nowIso,
              verificationStatus: inferred.activePassive === 'Unknown' ? 'missing' : 'estimated',
              verificationNotes: 'Never assumed Active from scheme name alone.',
              originalValue: inferred.activePassive,
            },
          },
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    const observations = preview.points.map((pt) => ({
      date: pt.date,
      nav: pt.closePrice,
      currency: 'INR' as const,
      source: 'AMFI Mutual Fund API (api.mfapi.in)',
      retrievedAt: nowIso,
      isPriceOnly: true,
    }));

    const shareClass: FundShareClass = {
      shareClassId,
      strategyId,
      shareClassName: preview.schemeName,
      amfiSchemeCode: preview.schemeCode,
      baseCurrency: 'INR',
      shareClassCurrency: 'INR',
      hedgingStatus: 'Unknown',
      distributionPolicy: inferred.distributionPolicy,
      planType: inferred.planType,
      optionType: inferred.optionType,
      ongoingChargesPct: null, // NEVER substitute 0.00%
      terPct: null,
      amcFeePct: null,
      transactionCostsPct: null,
      performanceFeePct: null,
      latestNav: preview.latestNav,
      navDate: preview.latestDate,
      navCurrency: 'INR',
      availabilityStatus: 'requires_verification',
      verificationStatus: 'verified_provider_data',
      sourceProvider: 'AMFI Mutual Fund API (api.mfapi.in)',
      sourceUrl,
      navObservationCount: observations.length,
      navStartDate: observations[0]?.date,
      navEndDate: observations[observations.length - 1]?.date,
      lastSuccessfulUpdate: nowIso,
      fieldEvidence: {
        latestNav: {
          fieldKey: 'latestNav',
          sourceProvider: 'AMFI Mutual Fund API (api.mfapi.in)',
          sourceUrl,
          observationDate: preview.latestDate,
          retrievalTimestamp: nowIso,
          verificationStatus: 'verified_provider_data',
          originalValue: preview.latestNav,
          currency: 'INR',
        },
        ongoingChargesPct: {
          fieldKey: 'ongoingChargesPct',
          sourceProvider: 'Not supplied by api.mfapi.in',
          retrievalTimestamp: nowIso,
          verificationStatus: 'missing',
          verificationNotes: 'Import from official AMC factsheet (Template 5). Never displayed as 0.00%.',
        },
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const navSeries: HistoricalNavSeries = {
      shareClassId,
      symbolOrCode: `AMFI:${preview.schemeCode}`,
      source: 'AMFI Mutual Fund API (api.mfapi.in)',
      currency: 'INR',
      frequency: 'Daily',
      isPriceOnly: true,
      retrievedAt: nowIso,
      observations,
    };

    onSaveInstrument({
      strategy,
      shareClass,
      navSeries,
      isNewStrategy: !existingMatch,
    });
    setPreview(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search and Add Real Fund from AMFI"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-none border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-[#F7F5F0] dark:bg-[#141416] text-[#1C1D1F] dark:text-[#F3EFE6] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-5 py-3.5 bg-white dark:bg-[#1C1D20]">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#0F4C81] dark:text-sky-400">
              Live Provider Lookup // AMFI via api.mfapi.in
            </p>
            <h2 className="font-serif text-2xl font-bold leading-tight">
              Search &amp; Add Indian Mutual Fund
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-none border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider hover:bg-[#1C1D1F] hover:text-white dark:hover:bg-[#F3EFE6] dark:hover:text-[#141416]"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {readOnly && (
            <div className="rounded-none border border-[#9A3412] bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-3 py-2 text-xs text-[#7C2D12] dark:text-[#FDBA74]">
              Case Study Demo Mode: Live AMFI lookup works for inspection, and you can temporarily load funds into this read-only session. Exit Case Study to persist permanently in your local Research workspace.
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="amfi-search-input" className="block font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#5A5D64] dark:text-[#A8A29E]">
              Search by Fund Name or AMC
            </label>
            <div className="flex gap-2">
              <input
                id="amfi-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
                placeholder="e.g. Parag Parikh Flexi Cap, UTI Nifty 50, HDFC Mid-Cap..."
                className="flex-1 rounded-none border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-3 py-2 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
              <button
                type="button"
                disabled={searching}
                onClick={() => void handleSearch()}
                className="rounded-none border border-[#0F4C81] bg-[#0F4C81] hover:bg-[#0B3A63] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-white disabled:opacity-50"
              >
                {searching ? 'Searching…' : 'Search'}
              </button>
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E] mb-2">
              Quick Verified AMFI Scheme Lookups (live fetched on click — no hardcoded prices)
            </p>
            <div className="flex flex-wrap gap-2">
              {PUBLIC_AMFI_REFERENCE_SCHEMES.map((ref) => (
                <button
                  key={ref.schemeCode}
                  type="button"
                  onClick={() => void handleInspect(ref.schemeCode)}
                  disabled={inspectingCode !== null}
                  className="rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5 text-left text-[11px] hover:border-[#0F4C81] dark:hover:border-sky-400 transition-colors"
                >
                  <span className="font-mono font-bold text-[#0F4C81] dark:text-sky-400">{ref.schemeCode}</span>{' '}
                  <span className="text-[#1C1D1F] dark:text-[#F3EFE6]">{ref.label.split(' - ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {searchError && (
            <div className="rounded-none border border-amber-600/60 bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              {searchError}
            </div>
          )}

          {fetchError && (
            <div className="rounded-none border border-red-700/60 bg-red-50 dark:bg-red-950/35 px-3 py-2 text-xs text-red-900 dark:text-red-200">
              Provider error: {fetchError}. Existing validated records remain preserved.
            </div>
          )}

          {results.length > 0 && !preview && (
            <div className="border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-white dark:bg-[#1C1D20]">
              <p className="border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E]">
                Matching AMFI Schemes ({results.length}) — click to inspect live NAV history
              </p>
              <div className="max-h-60 overflow-y-auto divide-y divide-[#1C1D1F]/10 dark:divide-[#F3EFE6]/10">
                {results.map((item) => (
                  <button
                    key={item.schemeCode}
                    type="button"
                    onClick={() => void handleInspect(String(item.schemeCode))}
                    disabled={inspectingCode !== null}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[#EFECE5] dark:hover:bg-[#232428] transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-medium">{item.schemeName}</span>
                    <span className="shrink-0 font-mono text-[10px] border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5 tabular-nums">
                      AMFI:{item.schemeCode}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {inspectingCode && (
            <p className="font-mono text-xs uppercase tracking-wider text-[#0F4C81] dark:text-sky-400">
              Retrieving live NAV observations for AMFI:{inspectingCode}…
            </p>
          )}

          {preview && (
            <div className="border-2 border-[#0F4C81] dark:border-sky-500 bg-white dark:bg-[#1C1D20] p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pb-3">
                <div>
                  <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0F4C81] dark:text-sky-400">
                    Verified Provider Data · AMFI:{preview.schemeCode}
                  </span>
                  <h3 className="font-serif text-xl font-bold mt-0.5">{preview.schemeName}</h3>
                  <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E]">{preview.fundHouse} · {preview.schemeCategory}</p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-lg font-bold">₹{preview.latestNav.toFixed(4)}</p>
                  <p className="text-[10px] text-[#5A5D64] dark:text-[#A8A29E]">NAV Date: {preview.latestDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div className="border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 p-2">
                  <p className="text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Observations</p>
                  <p className="font-bold mt-0.5">{preview.points.length} daily</p>
                </div>
                <div className="border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 p-2">
                  <p className="text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">History Span</p>
                  <p className="font-bold mt-0.5 text-[11px]">{preview.points[0]?.date} → {preview.latestDate}</p>
                </div>
                <div className="border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 p-2">
                  <p className="text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">Ongoing Charges</p>
                  <p className="font-bold mt-0.5 text-amber-700 dark:text-amber-400">N/A (Missing)</p>
                </div>
                <div className="border border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 p-2">
                  <p className="text-[9.5px] uppercase text-[#5A5D64] dark:text-[#A8A29E]">ISIN / AUM</p>
                  <p className="font-bold mt-0.5 text-amber-700 dark:text-amber-400">N/A (Missing)</p>
                </div>
              </div>

              <div>
                <label htmlFor="attach-strategy" className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E] mb-1">
                  Link Share Class to Underlying Strategy (Security Master Level 1)
                </label>
                <select
                  id="attach-strategy"
                  value={attachStrategyId}
                  onChange={(e) => setAttachStrategyId(e.target.value)}
                  className="w-full rounded-none border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-[#F7F5F0] dark:bg-[#141416] px-2.5 py-2 text-xs"
                >
                  <option value="auto">
                    Auto-group by strategy name (recommended — separates share classes from strategies)
                  </option>
                  {existingStrategies.map((s) => (
                    <option key={s.strategyId} value={s.strategyId}>
                      Attach to existing: {s.officialName} ({s.managementCompany})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-[11px] text-[#5A5D64] dark:text-[#A8A29E]">
                  Source: api.mfapi.in (price-only NAV series). Added strictly to Research Universe — no personal holding created.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="rounded-none border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-3 py-2 font-mono text-[10px] uppercase tracking-wider"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleAddToUniverse}
                    className="rounded-none border border-[#0F4C81] bg-[#0F4C81] hover:bg-[#0B3A63] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-white"
                  >
                    Add to Research Universe
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AmfiAddModal;

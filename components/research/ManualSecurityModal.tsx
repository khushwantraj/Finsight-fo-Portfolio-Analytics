import React, { useState } from 'react';
import type {
  ActivePassive,
  DistributionPolicy,
  ExchangeListing,
  FundShareClass,
  FundStatus,
  FundStrategy,
  HedgingStatus,
  InvestmentStructure,
  PlanType,
  QuoteUnit,
  ResearchAssetClass,
  ResearchCurrency,
  ResearchInvestmentCategory,
} from '../../types/research';
import {
  ASSET_CLASS_CATEGORIES,
  INVESTMENT_STRUCTURES,
  RESEARCH_CURRENCIES,
  generateResearchId,
  isValidIsoDate,
} from '../../utils/researchEngine';

interface ManualSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingStrategies: FundStrategy[];
  onSave: (params: {
    strategy?: FundStrategy;
    shareClass?: FundShareClass;
    listing?: ExchangeListing;
  }) => void;
}

const ManualSecurityModal: React.FC<ManualSecurityModalProps> = ({
  isOpen,
  onClose,
  existingStrategies,
  onSave,
}) => {
  const [mode, setMode] = useState<'strategy' | 'shareClass' | 'listing'>('strategy');
  const [error, setError] = useState<string | null>(null);

  // Strategy fields
  const [officialName, setOfficialName] = useState('');
  const [managementCompany, setManagementCompany] = useState('');
  const [investmentManager, setInvestmentManager] = useState('');
  const [assetClass, setAssetClass] = useState<ResearchAssetClass>('Equity');
  const [category, setCategory] = useState<ResearchInvestmentCategory>('Flexi Cap Equity');
  const [activePassive, setActivePassive] = useState<ActivePassive>('Active');
  const [legalStructure, setLegalStructure] = useState<InvestmentStructure>('UCITS Fund');
  const [domicile, setDomicile] = useState('');
  const [inceptionDate, setInceptionDate] = useState('');
  const [fundStatus, setFundStatus] = useState<FundStatus>('Active');
  const [benchmark, setBenchmark] = useState('');
  const [totalAum, setTotalAum] = useState('');
  const [aumCurrency, setAumCurrency] = useState<ResearchCurrency>('GBP');
  const [sourceProvider, setSourceProvider] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  // Share class fields
  const [parentStrategyId, setParentStrategyId] = useState(existingStrategies[0]?.strategyId || '');
  const [shareClassName, setShareClassName] = useState('');
  const [isin, setIsin] = useState('');
  const [amfiSchemeCode, setAmfiSchemeCode] = useState('');
  const [baseCurrency, setBaseCurrency] = useState<ResearchCurrency>('GBP');
  const [shareClassCurrency, setShareClassCurrency] = useState<ResearchCurrency>('GBP');
  const [hedgingStatus, setHedgingStatus] = useState<HedgingStatus>('Unknown');
  const [distributionPolicy, setDistributionPolicy] = useState<DistributionPolicy>('Accumulation');
  const [planType, setPlanType] = useState<PlanType>('Institutional');
  const [ongoingChargesPct, setOngoingChargesPct] = useState('');
  const [latestNav, setLatestNav] = useState('');
  const [navDate, setNavDate] = useState('');

  // Listing fields
  const [listingShareClassId, setListingShareClassId] = useState('');
  const [exchange, setExchange] = useState('LSE');
  const [ticker, setTicker] = useState('');
  const [tradingCurrency, setTradingCurrency] = useState<ResearchCurrency>('GBP');
  const [quoteUnit, setQuoteUnit] = useState<QuoteUnit>('GBX');
  const [marketPrice, setMarketPrice] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nowIso = new Date().toISOString();

    if (mode === 'strategy') {
      if (!officialName.trim() || !managementCompany.trim()) {
        setError('Official fund name and management company are required.');
        return;
      }
      if (inceptionDate.trim() && !isValidIsoDate(inceptionDate)) {
        setError('Inception date must use YYYY-MM-DD format.');
        return;
      }
      const parsedAum = totalAum.trim() ? Number(totalAum) : null;
      if (parsedAum !== null && (!Number.isFinite(parsedAum) || parsedAum <= 0)) {
        setError('Total AUM must be a positive number (leave blank if missing).');
        return;
      }
      const strategy: FundStrategy = {
        strategyId: generateResearchId('strat'),
        officialName: officialName.trim(),
        managementCompany: managementCompany.trim(),
        investmentManager: investmentManager.trim() || undefined,
        assetClass,
        category,
        activePassive,
        legalStructure,
        domicile: domicile.trim() || undefined,
        inceptionDate: inceptionDate.trim() || undefined,
        fundStatus,
        benchmark: benchmark.trim() || undefined,
        totalAum: parsedAum,
        aumCurrency: parsedAum !== null ? aumCurrency : undefined,
        researchStatus: 'Under Review',
        verificationStatus: sourceUrl.trim() ? 'user_entered_reviewed' : 'user_entered_unverified',
        accessibilityStatus: 'insufficient_information',
        sourceProvider: sourceProvider.trim() || 'Manual Analyst Entry',
        sourceUrl: sourceUrl.trim() || undefined,
        fieldEvidence: {},
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      onSave({ strategy });
      onClose();
      return;
    }

    if (mode === 'shareClass') {
      const targetStrat = parentStrategyId || existingStrategies[0]?.strategyId;
      if (!targetStrat) {
        setError('Create a Fund Strategy (Level 1) first before adding a share class.');
        return;
      }
      if (!shareClassName.trim()) {
        setError('Share class name is required.');
        return;
      }
      const ocf = ongoingChargesPct.trim() ? Number(ongoingChargesPct) : null;
      if (ocf !== null && (!Number.isFinite(ocf) || ocf < 0)) {
        setError('Ongoing charges must be a non-negative percentage (leave blank for Missing/N/A).');
        return;
      }
      const nav = latestNav.trim() ? Number(latestNav) : null;
      if (nav !== null && (!Number.isFinite(nav) || nav <= 0)) {
        setError('Latest NAV must be positive.');
        return;
      }
      const sc: FundShareClass = {
        shareClassId: generateResearchId('sc'),
        strategyId: targetStrat,
        shareClassName: shareClassName.trim(),
        isin: isin.trim().toUpperCase() || undefined,
        amfiSchemeCode: amfiSchemeCode.trim() || undefined,
        baseCurrency,
        shareClassCurrency,
        hedgingStatus,
        distributionPolicy,
        planType,
        ongoingChargesPct: ocf,
        latestNav: nav,
        navDate: navDate.trim() || undefined,
        navCurrency: nav !== null ? shareClassCurrency : undefined,
        verificationStatus: sourceUrl.trim() ? 'user_entered_reviewed' : 'user_entered_unverified',
        sourceProvider: sourceProvider.trim() || 'Manual Analyst Entry',
        sourceUrl: sourceUrl.trim() || undefined,
        navObservationCount: nav !== null ? 1 : 0,
        fieldEvidence: {},
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      onSave({ shareClass: sc });
      onClose();
      return;
    }

    if (!listingShareClassId.trim() || !ticker.trim() || !exchange.trim()) {
      setError('Parent share class ID, exchange, and ticker are required.');
      return;
    }
    const price = marketPrice.trim() ? Number(marketPrice) : null;
    const listing: ExchangeListing = {
      listingId: generateResearchId('lst'),
      shareClassId: listingShareClassId.trim(),
      exchange: exchange.trim().toUpperCase(),
      ticker: ticker.trim().toUpperCase(),
      tradingCurrency,
      quoteUnit,
      tradingStatus: 'Active',
      marketPrice: price,
      sourceProvider: sourceProvider.trim() || 'Manual Analyst Entry',
      verificationStatus: 'user_entered_unverified',
      fieldEvidence: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSave({ listing });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Manual Security Master Creation"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-none border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-[#F7F5F0] dark:bg-[#141416] text-[#1C1D1F] dark:text-[#F3EFE6] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-5 py-3.5 bg-white dark:bg-[#1C1D20]">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#0F4C81] dark:text-sky-400">
              Security Master // Manual Entry
            </p>
            <h2 className="font-serif text-2xl font-bold leading-tight">Add Financial Instrument</h2>
          </div>
          <button type="button" onClick={onClose} className="border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2.5 py-1 font-mono text-[10px] uppercase">
            Close
          </button>
        </div>

        <div className="flex border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-[#EFECE5] dark:bg-[#1C1D20]">
          {(
            [
              ['strategy', 'Level 1: Strategy'],
              ['shareClass', 'Level 2: Share Class'],
              ['listing', 'Level 3: Exchange Listing'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`flex-1 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${
                mode === id
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="border border-red-700/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-red-900 dark:text-red-200">
              {error}
            </div>
          )}

          {mode === 'strategy' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase">Official Fund Name *</span>
                <input value={officialName} onChange={(e) => setOfficialName(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Management Company / AMC *</span>
                <input value={managementCompany} onChange={(e) => setManagementCompany(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Investment Manager</span>
                <input value={investmentManager} onChange={(e) => setInvestmentManager(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Asset Class</span>
                <select
                  value={assetClass}
                  onChange={(e) => {
                    const next = e.target.value as ResearchAssetClass;
                    setAssetClass(next);
                    setCategory(ASSET_CLASS_CATEGORIES[next][0]);
                  }}
                  className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5"
                >
                  {(Object.keys(ASSET_CLASS_CATEGORIES) as ResearchAssetClass[]).map((ac) => (
                    <option key={ac} value={ac}>{ac}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Investment Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as ResearchInvestmentCategory)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {ASSET_CLASS_CATEGORIES[assetClass].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Active / Passive</span>
                <select value={activePassive} onChange={(e) => setActivePassive(e.target.value as ActivePassive)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="Active">Active</option>
                  <option value="Passive">Passive</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Legal Structure</span>
                <select value={legalStructure} onChange={(e) => setLegalStructure(e.target.value as InvestmentStructure)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {INVESTMENT_STRUCTURES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Domicile</span>
                <input placeholder="e.g. Ireland, India, UK" value={domicile} onChange={(e) => setDomicile(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Inception Date (YYYY-MM-DD)</span>
                <input type="text" placeholder="2019-04-01" value={inceptionDate} onChange={(e) => setInceptionDate(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Benchmark</span>
                <input value={benchmark} onChange={(e) => setBenchmark(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Fund Status</span>
                <select value={fundStatus} onChange={(e) => setFundStatus(e.target.value as FundStatus)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="Active">Active</option>
                  <option value="Closed">Closed</option>
                  <option value="Merged">Merged</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Total AUM (leave blank if N/A)</span>
                <input type="number" step="any" value={totalAum} onChange={(e) => setTotalAum(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">AUM Currency</span>
                <select value={aumCurrency} onChange={(e) => setAumCurrency(e.target.value as ResearchCurrency)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
          )}

          {mode === 'shareClass' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase">Parent Strategy *</span>
                <select value={parentStrategyId} onChange={(e) => setParentStrategyId(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {existingStrategies.map((s) => <option key={s.strategyId} value={s.strategyId}>{s.officialName} ({s.managementCompany})</option>)}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase">Share Class Name *</span>
                <input value={shareClassName} onChange={(e) => setShareClassName(e.target.value)} placeholder="e.g. Class I GBP Accumulating" className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">ISIN</span>
                <input value={isin} onChange={(e) => setIsin(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">AMFI Scheme Code</span>
                <input value={amfiSchemeCode} onChange={(e) => setAmfiSchemeCode(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Base Currency</span>
                <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value as ResearchCurrency)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Share Class Currency</span>
                <select value={shareClassCurrency} onChange={(e) => setShareClassCurrency(e.target.value as ResearchCurrency)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Hedging Status</span>
                <select value={hedgingStatus} onChange={(e) => setHedgingStatus(e.target.value as HedgingStatus)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="Unknown">Unknown (do not assume)</option>
                  <option value="Unhedged">Unhedged</option>
                  <option value="Currency Hedged">Currency Hedged</option>
                  <option value="Partially Hedged">Partially Hedged</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Distribution Policy</span>
                <select value={distributionPolicy} onChange={(e) => setDistributionPolicy(e.target.value as DistributionPolicy)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="Accumulation">Accumulation</option>
                  <option value="Distribution">Distribution</option>
                  <option value="Growth">Growth</option>
                  <option value="IDCW">IDCW</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Plan Type</span>
                <select value={planType} onChange={(e) => setPlanType(e.target.value as PlanType)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="Direct">Direct</option>
                  <option value="Regular">Regular</option>
                  <option value="Institutional">Institutional</option>
                  <option value="Retail">Retail</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Ongoing Charges % (blank = N/A)</span>
                <input type="number" step="0.01" placeholder="e.g. 0.75" value={ongoingChargesPct} onChange={(e) => setOngoingChargesPct(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Latest NAV (blank = N/A)</span>
                <input type="number" step="any" value={latestNav} onChange={(e) => setLatestNav(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">NAV Date</span>
                <input placeholder="YYYY-MM-DD" value={navDate} onChange={(e) => setNavDate(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
            </div>
          )}

          {mode === 'listing' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase">Parent Share Class ID *</span>
                <input value={listingShareClassId} onChange={(e) => setListingShareClassId(e.target.value)} placeholder="Copy Share Class ID from Fund Overview" className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Exchange *</span>
                <input value={exchange} onChange={(e) => setExchange(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Ticker *</span>
                <input value={ticker} onChange={(e) => setTicker(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Trading Currency</span>
                <select value={tradingCurrency} onChange={(e) => setTradingCurrency(e.target.value as ResearchCurrency)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase">Quote Unit (GBX pence vs GBP pounds!)</span>
                <select value={quoteUnit} onChange={(e) => setQuoteUnit(e.target.value as QuoteUnit)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5">
                  <option value="GBX">GBX (Pence — 100p = £1)</option>
                  {RESEARCH_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase">Market Price (optional)</span>
                <input type="number" step="any" value={marketPrice} onChange={(e) => setMarketPrice(e.target.value)} className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-3">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase">Source Provider / Disclosure</span>
              <input value={sourceProvider} onChange={(e) => setSourceProvider(e.target.value)} placeholder="e.g. Official AMC Factsheet" className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase">Source URL (optional)</span>
              <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" className="w-full border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 py-1.5" />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-5 py-3 bg-white dark:bg-[#1C1D20]">
          <button type="button" onClick={onClose} className="border border-[#1C1D1F]/35 dark:border-[#F3EFE6]/35 px-4 py-2 font-mono text-[10px] uppercase">
            Cancel
          </button>
          <button type="submit" className="border border-[#0F4C81] bg-[#0F4C81] px-4 py-2 font-mono text-[10px] font-bold uppercase text-white hover:bg-[#0B3A63]">
            Save to Security Master
          </button>
        </div>
      </form>
    </div>
  );
};

export default ManualSecurityModal;

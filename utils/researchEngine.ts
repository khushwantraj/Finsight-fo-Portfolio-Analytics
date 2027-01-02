import * as XLSX from 'xlsx';
import { escapeCsvCell } from './csvImport';
import type {
  ActivePassive,
  EvidenceClassification,
  ExchangeListing,
  FundShareClass,
  FundStatus,
  FundStrategy,
  HistoricalNavSeries,
  ImportDatasetType,
  InvestmentStructure,
  QuoteUnit,
  ResearchAssetClass,
  ResearchCollection,
  ResearchCurrency,
  ResearchDataQualityWarning,
  ResearchDocument,
  ResearchFilterState,
  ResearchInvestmentCategory,
  ResearchSnapshot,
  ResearchWorkspaceState,
} from '../types/research';

export const RESEARCH_CURRENCIES: ResearchCurrency[] = [
  'GBP',
  'INR',
  'USD',
  'EUR',
  'JPY',
  'CHF',
  'CAD',
  'AUD',
  'SGD',
  'HKD',
];

export const CURRENCY_SYMBOL: Record<ResearchCurrency | 'GBX', string> = {
  GBP: '£',
  GBX: 'p',
  INR: '₹',
  USD: '$',
  EUR: '€',
  JPY: '¥',
  CHF: 'CHF ',
  CAD: 'C$',
  AUD: 'A$',
  SGD: 'S$',
  HKD: 'HK$',
};

export const EVIDENCE_LABELS: Record<EvidenceClassification, string> = {
  verified_official_disclosure: 'Verified official disclosure',
  verified_provider_data: 'Verified provider data',
  user_entered_reviewed: 'User-entered and reviewed',
  user_entered_unverified: 'User-entered and unverified',
  calculated: 'Calculated',
  estimated: 'Estimated',
  synthetic_demonstration: 'Synthetic demonstration',
  missing: 'Missing',
};

export const ACCESSIBILITY_LABELS: Record<FundStrategy['accessibilityStatus'], string> = {
  verified_accessible: 'Verified accessible',
  documented_accessible: 'Documented accessible',
  conditional_accessibility: 'Conditional accessibility',
  requires_verification: 'Requires additional verification',
  conflicting_evidence: 'Conflicting evidence',
  verified_restricted: 'Verified restricted',
  ineligible: 'Ineligible under mandate',
  insufficient_information: 'Insufficient information',
  unknown: 'Unknown / unverified',
};

export const ASSET_CLASS_CATEGORIES: Record<ResearchAssetClass, ResearchInvestmentCategory[]> = {
  Equity: [
    'Large Cap Equity',
    'Mid Cap Equity',
    'Small Cap Equity',
    'Multi Cap Equity',
    'Flexi Cap Equity',
    'Value Equity',
    'Growth Equity',
    'Dividend Equity',
    'Global Equity',
    'Emerging Market Equity',
    'Developed Market Equity',
    'Sector Equity',
    'Thematic Equity',
  ],
  'Fixed Income': [
    'Government Bonds',
    'Corporate Bonds',
    'Short Duration',
    'Medium Duration',
    'Long Duration',
    'Money Market',
    'Liquid Funds',
    'Investment Grade Credit',
    'High Yield Credit',
    'Global Fixed Income',
    'Inflation-Linked Bonds',
  ],
  'Multi-Asset': [
    'Conservative Allocation',
    'Balanced Allocation',
    'Aggressive Allocation',
    'Dynamic Asset Allocation',
    'Global Multi-Asset',
  ],
  'Alternatives & Specialist': [
    'Gold',
    'Commodities',
    'Real Estate',
    'Infrastructure',
    'Alternative Strategies',
    'Sustainable Investment',
    'Sharia-Compliant Investment',
  ],
};

export const INVESTMENT_STRUCTURES: InvestmentStructure[] = [
  'Mutual Fund',
  'ETF',
  'UCITS Fund',
  'OEIC',
  'Unit Trust',
  'Investment Trust',
  'Fund of Funds',
  'Closed-End Fund',
  'Other Documented Structure',
];

export function generateResearchId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const dt = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().startsWith(trimmed);
}

export function isValidResearchCurrency(val: unknown): val is ResearchCurrency {
  return typeof val === 'string' && RESEARCH_CURRENCIES.includes(val.trim().toUpperCase() as ResearchCurrency);
}

export function isValidQuoteUnit(val: unknown): val is QuoteUnit {
  if (typeof val !== 'string') return false;
  const raw = val.trim();
  if (raw === 'GBX') return true;
  return RESEARCH_CURRENCIES.includes(raw.toUpperCase() as ResearchCurrency);
}

/**
 * Formats a research percentage or financial metric.
 * Never substitutes 0.00% for missing (null / undefined / NaN).
 */
export function formatResearchPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${value.toFixed(digits)}%`;
}

/**
 * Formats monetary/NAV value while explicitly preserving GBX pence vs GBP pounds.
 */
export function formatQuoteValue(
  value: number | null | undefined,
  unit: QuoteUnit | undefined,
  digits = 2
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  if (!unit) return value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (unit === 'GBX') {
    const gbp = value / 100;
    return `${value.toFixed(digits)}p GBX (£${gbp.toFixed(digits + 2)})`;
  }
  const sym = CURRENCY_SYMBOL[unit] || `${unit} `;
  return `${sym}${value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatAum(value: number | null | undefined, currency: ResearchCurrency | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const sym = currency ? CURRENCY_SYMBOL[currency] : '';
  if (Math.abs(value) >= 1e9) return `${sym}${(value / 1e9).toFixed(2)}B`;
  if (Math.abs(value) >= 1e6) return `${sym}${(value / 1e6).toFixed(2)}M`;
  return `${sym}${value.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;
}

export function computeFundAgeYears(inceptionDate?: string, referenceDate: Date = new Date()): number | null {
  if (!inceptionDate || !isValidIsoDate(inceptionDate)) return null;
  const start = new Date(`${inceptionDate}T00:00:00Z`).getTime();
  const diffYears = (referenceDate.getTime() - start) / (1000 * 60 * 60 * 24 * 365.25);
  if (!Number.isFinite(diffYears) || diffYears < 0) return null;
  return Number(diffYears.toFixed(1));
}

/**
 * Classifies an AMFI scheme name into asset class, investment category, plan type, and option.
 * Never fabricates fees, AUM, or ISINs.
 */
export function inferAmfiSchemeMetadata(schemeName: string, schemeCategory?: string): {
  strategyName: string;
  assetClass: ResearchAssetClass;
  category: ResearchInvestmentCategory;
  activePassive: ActivePassive;
  planType: FundShareClass['planType'];
  distributionPolicy: FundShareClass['distributionPolicy'];
  optionType: FundShareClass['optionType'];
} {
  const full = `${schemeName} ${schemeCategory || ''}`.toLowerCase();
  const isDirect = /\bdirect\b/.test(full);
  const isRegular = /\bregular\b/.test(full);
  const isIdcw = /\b(idcw|dividend|payout|reinvestment)\b/.test(full);
  const isGrowth = /\bgrowth\b/.test(full);
  const isPassive = /\b(index|etf|nifty|sensex|passive|exchange traded)\b/.test(full);

  let assetClass: ResearchAssetClass = 'Equity';
  let category: ResearchInvestmentCategory = 'Flexi Cap Equity';

  if (/\bgold\b/.test(full)) {
    assetClass = 'Alternatives & Specialist';
    category = 'Gold';
  } else if (/\bliquid\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Liquid Funds';
  } else if (/\bmoney market\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Money Market';
  } else if (/\b(gilt|government bond|g-sec)\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Government Bonds';
  } else if (/\bshort duration|short term\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Short Duration';
  } else if (/\bcorporate bond\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Corporate Bonds';
  } else if (/\bdebt|bond|fixed income\b/.test(full)) {
    assetClass = 'Fixed Income';
    category = 'Medium Duration';
  } else if (/\b(balanced|hybrid|conservative|aggressive)\b/.test(full)) {
    assetClass = 'Multi-Asset';
    category = /conservative/.test(full)
      ? 'Conservative Allocation'
      : /aggressive/.test(full)
        ? 'Aggressive Allocation'
        : /dynamic|advantage/.test(full)
          ? 'Dynamic Asset Allocation'
          : 'Balanced Allocation';
  } else if (/\b(small cap|small-cap)\b/.test(full)) {
    category = 'Small Cap Equity';
  } else if (/\b(mid cap|mid-cap|midcap)\b/.test(full)) {
    category = 'Mid Cap Equity';
  } else if (/\b(large cap|large-cap|bluechip|nifty 50|sensex)\b/.test(full)) {
    category = 'Large Cap Equity';
  } else if (/\b(multi cap|multi-cap)\b/.test(full)) {
    category = 'Multi Cap Equity';
  } else if (/\b(flexi cap|flexi-cap)\b/.test(full)) {
    category = 'Flexi Cap Equity';
  } else if (/\b(value|contra)\b/.test(full)) {
    category = 'Value Equity';
  } else if (/\b(dividend yield)\b/.test(full)) {
    category = 'Dividend Equity';
  } else if (/\b(sector|banking|pharma|it fund|infra|healthcare|consumption|energy)\b/.test(full)) {
    category = 'Sector Equity';
  } else if (/\b(global|international|overseas|us equity)\b/.test(full)) {
    category = 'Global Equity';
  } else if (/\b(emerging)\b/.test(full)) {
    category = 'Emerging Market Equity';
  }

  // Strip share-class suffixes to group Direct/Regular/IDCW/Growth under ONE underlying Strategy name
  const cleanedName = schemeName
    .replace(/\s*[-–—]\s*(direct|regular)\s*(plan)?/gi, '')
    .replace(/\s*[-–—]\s*(growth|idcw|dividend|payout|reinvestment)(\s*option|\s*plan)?/gi, '')
    .replace(/\s*\((direct|regular|growth|idcw)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    strategyName: cleanedName || schemeName.trim(),
    assetClass,
    category,
    activePassive: isPassive ? 'Passive' : 'Unknown',
    planType: isDirect ? 'Direct' : isRegular ? 'Regular' : 'Unknown',
    distributionPolicy: isIdcw ? 'IDCW' : isGrowth ? 'Growth' : 'Unknown',
    optionType: isIdcw ? 'IDCW' : isGrowth ? 'Growth' : 'Unknown',
  };
}

/**
 * Calculates required-field data completeness percentage (distinct from financial quality!).
 */
export function computeStrategyCompleteness(
  strategy: FundStrategy,
  shareClasses: FundShareClass[],
  documents: ResearchDocument[]
): { pct: number; filled: number; total: number; missingFields: string[] } {
  const sc = shareClasses.filter((c) => c.strategyId === strategy.strategyId);
  const hasFactsheet = documents.some(
    (d) => d.linkedStrategyId === strategy.strategyId && d.category === 'Monthly Factsheet' && !d.isSuperseded
  );
  const checks: Array<{ key: string; ok: boolean }> = [
    { key: 'Official Name', ok: Boolean(strategy.officialName?.trim()) },
    { key: 'Management Company', ok: Boolean(strategy.managementCompany?.trim()) },
    { key: 'Investment Manager', ok: Boolean(strategy.investmentManager?.trim()) },
    { key: 'Benchmark', ok: Boolean(strategy.benchmark?.trim()) },
    { key: 'Inception Date', ok: isValidIsoDate(strategy.inceptionDate) },
    { key: 'Domicile', ok: Boolean(strategy.domicile?.trim()) },
    { key: 'Total AUM', ok: strategy.totalAum !== null && strategy.totalAum !== undefined && strategy.totalAum > 0 },
    { key: 'Share Class ISIN', ok: sc.some((c) => Boolean(c.isin?.trim())) },
    { key: 'Ongoing Charges (OCF/TER)', ok: sc.some((c) => c.ongoingChargesPct !== null && c.ongoingChargesPct !== undefined) },
    { key: 'Verified Historical NAV', ok: sc.some((c) => (c.navObservationCount || 0) > 0) },
    { key: 'Currency Hedging Status', ok: sc.some((c) => c.hedgingStatus !== 'Unknown') },
    { key: 'Factsheet Linked', ok: hasFactsheet },
  ];
  const filled = checks.filter((c) => c.ok).length;
  const pct = Math.round((filled / checks.length) * 100);
  return {
    pct,
    filled,
    total: checks.length,
    missingFields: checks.filter((c) => !c.ok).map((c) => c.key),
  };
}

export interface ResearchDashboardMetrics {
  totalStrategies: number;
  totalShareClasses: number;
  totalListings: number;
  activeFunds: number;
  inactiveOrClosedFunds: number;
  fundsWithVerifiedNav: number;
  fundsWithVerifiedFactsheets: number;
  fundsWithCompleteExpenses: number;
  fundsWithMissingInfo: number;
  availableCategories: number;
  activeMandates: number;
  collectionsCount: number;
  warningsCount: number;
}

export function computeUniverseMetrics(
  state: ResearchWorkspaceState,
  warnings: ResearchDataQualityWarning[]
): ResearchDashboardMetrics {
  const { strategies, shareClasses, listings, mandates, collections, documents } = state;
  const activeFunds = strategies.filter((s) => s.fundStatus === 'Active').length;
  const inactiveOrClosedFunds = strategies.filter(
    (s) => s.fundStatus === 'Closed' || s.fundStatus === 'Merged' || s.fundStatus === 'Suspended'
  ).length;
  const fundsWithVerifiedNav = strategies.filter((s) =>
    shareClasses.some((c) => c.strategyId === s.strategyId && (c.navObservationCount || 0) > 0)
  ).length;
  const fundsWithVerifiedFactsheets = strategies.filter((s) =>
    documents.some(
      (d) =>
        d.linkedStrategyId === s.strategyId &&
        d.category === 'Monthly Factsheet' &&
        !d.isSuperseded &&
        (d.verificationStatus === 'verified_official_disclosure' ||
          d.verificationStatus === 'verified_provider_data' ||
          d.verificationStatus === 'user_entered_reviewed')
    )
  ).length;
  const fundsWithCompleteExpenses = strategies.filter((s) =>
    shareClasses.some(
      (c) =>
        c.strategyId === s.strategyId &&
        c.ongoingChargesPct !== null &&
        c.ongoingChargesPct !== undefined &&
        Number.isFinite(c.ongoingChargesPct)
    )
  ).length;
  const fundsWithMissingInfo = strategies.filter(
    (s) => computeStrategyCompleteness(s, shareClasses, documents).pct < 100
  ).length;
  const categories = new Set(strategies.map((s) => s.category));
  const activeMandates = mandates.filter((m) => m.status === 'Active' || m.status === 'Under Review').length;

  return {
    totalStrategies: strategies.length,
    totalShareClasses: shareClasses.length,
    totalListings: listings.length,
    activeFunds,
    inactiveOrClosedFunds,
    fundsWithVerifiedNav,
    fundsWithVerifiedFactsheets,
    fundsWithCompleteExpenses,
    fundsWithMissingInfo,
    availableCategories: categories.size,
    activeMandates,
    collectionsCount: collections.filter((c) => c.status !== 'Archived').length,
    warningsCount: warnings.length,
  };
}

export interface UniverseFilterResult {
  strategies: FundStrategy[];
  shareClasses: FundShareClass[];
  listings: ExchangeListing[];
  originalStrategies: number;
  originalShareClasses: number;
  excludedCount: number;
  insufficientDataCount: number;
}

/**
 * Combined discovery filters that explicitly distinguish missing data from failed screening rules.
 * Never treats null/undefined AUM, age, NAV count, or expense ratio as 0.
 */
export function applyUniverseFilters(
  state: ResearchWorkspaceState,
  filters: ResearchFilterState
): UniverseFilterResult {
  const q = filters.search.trim().toLowerCase();
  const minAge = filters.minAgeYears.trim() !== '' ? Number(filters.minAgeYears) : null;
  const minAum = filters.minAum.trim() !== '' ? Number(filters.minAum) : null;
  const maxAum = filters.maxAum.trim() !== '' ? Number(filters.maxAum) : null;
  const minOcf = filters.minOngoingCharges.trim() !== '' ? Number(filters.minOngoingCharges) : null;
  const maxOcf = filters.maxOngoingCharges.trim() !== '' ? Number(filters.maxOngoingCharges) : null;
  const minNav = filters.minNavObservations.trim() !== '' ? Number(filters.minNavObservations) : null;

  const selectedCollection = filters.collectionId
    ? state.collections.find((c) => c.collectionId === filters.collectionId)
    : undefined;

  let insufficientDataCount = 0;

  const filteredStrategies = state.strategies.filter((s) => {
    const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
    const lstList = state.listings.filter((l) => scList.some((c) => c.shareClassId === l.shareClassId));
    const hasFactsheet = state.documents.some(
      (d) => d.linkedStrategyId === s.strategyId && d.category === 'Monthly Factsheet' && !d.isSuperseded
    );

    // Quick preset from dashboard KPI clicks
    if (filters.quickPreset && filters.quickPreset !== 'all') {
      if (filters.quickPreset === 'active' && s.fundStatus !== 'Active') return false;
      if (
        filters.quickPreset === 'inactive' &&
        s.fundStatus !== 'Closed' &&
        s.fundStatus !== 'Merged' &&
        s.fundStatus !== 'Suspended'
      ) {
        return false;
      }
      if (filters.quickPreset === 'verified_nav' && !scList.some((c) => (c.navObservationCount || 0) > 0)) {
        return false;
      }
      if (filters.quickPreset === 'verified_factsheet' && !hasFactsheet) return false;
      if (
        filters.quickPreset === 'complete_expense' &&
        !scList.some((c) => c.ongoingChargesPct !== null && c.ongoingChargesPct !== undefined)
      ) {
        return false;
      }
      if (
        filters.quickPreset === 'missing_info' &&
        computeStrategyCompleteness(s, state.shareClasses, state.documents).pct >= 100
      ) {
        return false;
      }
    }

    if (q) {
      const hay = [
        s.officialName,
        s.legalName,
        s.managementCompany,
        s.category,
        s.benchmark,
        s.strategyId,
        ...scList.map((c) => `${c.shareClassName} ${c.isin || ''} ${c.amfiSchemeCode || ''} ${c.sedol || ''}`),
        ...lstList.map((l) => `${l.ticker} ${l.exchange}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.assetClass && s.assetClass !== filters.assetClass) return false;
    if (filters.category && s.category !== filters.category) return false;
    if (
      filters.strategyText &&
      !(s.investmentStrategy || s.officialName).toLowerCase().includes(filters.strategyText.toLowerCase())
    ) {
      return false;
    }
    if (
      filters.managementCompany &&
      !s.managementCompany.toLowerCase().includes(filters.managementCompany.toLowerCase())
    ) {
      return false;
    }
    if (filters.country && !(s.country || '').toLowerCase().includes(filters.country.toLowerCase())) {
      if (!s.country) insufficientDataCount++;
      return false;
    }
    if (
      filters.geographicExposure &&
      !(s.geographicExposure || '').toLowerCase().includes(filters.geographicExposure.toLowerCase())
    ) {
      if (!s.geographicExposure) insufficientDataCount++;
      return false;
    }
    if (filters.domicile && !(s.domicile || '').toLowerCase().includes(filters.domicile.toLowerCase())) {
      if (!s.domicile) insufficientDataCount++;
      return false;
    }
    if (filters.activePassive && s.activePassive !== filters.activePassive) return false;
    if (filters.legalStructure && s.legalStructure !== filters.legalStructure) return false;
    if (filters.fundStatus && s.fundStatus !== filters.fundStatus) return false;
    if (filters.verificationStatus && s.verificationStatus !== filters.verificationStatus) return false;
    if (filters.benchmark && !(s.benchmark || '').toLowerCase().includes(filters.benchmark.toLowerCase())) {
      if (!s.benchmark) insufficientDataCount++;
      return false;
    }
    if (filters.factsheetAvailable === 'yes' && !hasFactsheet) return false;
    if (filters.factsheetAvailable === 'no' && hasFactsheet) return false;
    if (selectedCollection && !selectedCollection.instruments.some((i) => i.strategyId === s.strategyId)) {
      return false;
    }

    // Numeric checks — never substitute missing values with 0!
    if (minAge !== null && Number.isFinite(minAge)) {
      const age = computeFundAgeYears(s.inceptionDate);
      if (age === null) {
        insufficientDataCount++;
        return false;
      }
      if (age < minAge) return false;
    }
    if (minAum !== null && Number.isFinite(minAum)) {
      if (s.totalAum === null || s.totalAum === undefined) {
        insufficientDataCount++;
        return false;
      }
      if (s.totalAum < minAum) return false;
    }
    if (maxAum !== null && Number.isFinite(maxAum)) {
      if (s.totalAum === null || s.totalAum === undefined) {
        insufficientDataCount++;
        return false;
      }
      if (s.totalAum > maxAum) return false;
    }

    // Share-class level filters
    const scNeedMatch = Boolean(
      filters.currency ||
        filters.planType ||
        filters.distributionPolicy ||
        filters.hedgingStatus ||
        (minOcf !== null && Number.isFinite(minOcf)) ||
        (maxOcf !== null && Number.isFinite(maxOcf)) ||
        (minNav !== null && Number.isFinite(minNav))
    );

    if (scNeedMatch) {
      if (scList.length === 0) {
        insufficientDataCount++;
        return false;
      }
      const anyMatches = scList.some((c) => {
        if (filters.currency && c.shareClassCurrency !== filters.currency && c.baseCurrency !== filters.currency) {
          return false;
        }
        if (filters.planType && c.planType !== filters.planType) return false;
        if (filters.distributionPolicy && c.distributionPolicy !== filters.distributionPolicy) return false;
        if (filters.hedgingStatus && c.hedgingStatus !== filters.hedgingStatus) return false;
        if (minOcf !== null && Number.isFinite(minOcf)) {
          if (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined) return false;
          if (c.ongoingChargesPct < minOcf) return false;
        }
        if (maxOcf !== null && Number.isFinite(maxOcf)) {
          if (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined) return false;
          if (c.ongoingChargesPct > maxOcf) return false;
        }
        if (minNav !== null && Number.isFinite(minNav)) {
          if ((c.navObservationCount || 0) < minNav) return false;
        }
        return true;
      });
      if (!anyMatches) {
        const missingNumeric = scList.some(
          (c) =>
            ((minOcf !== null || maxOcf !== null) &&
              (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined)) ||
            (minNav !== null && !(c.navObservationCount && c.navObservationCount > 0))
        );
        if (missingNumeric) insufficientDataCount++;
        return false;
      }
    }

    return true;
  });

  const strategyIds = new Set(filteredStrategies.map((s) => s.strategyId));
  const filteredShareClasses = state.shareClasses.filter((c) => strategyIds.has(c.strategyId));
  const shareClassIds = new Set(filteredShareClasses.map((c) => c.shareClassId));
  const filteredListings = state.listings.filter((l) => shareClassIds.has(l.shareClassId));

  return {
    strategies: filteredStrategies,
    shareClasses: filteredShareClasses,
    listings: filteredListings,
    originalStrategies: state.strategies.length,
    originalShareClasses: state.shareClasses.length,
    excludedCount: state.strategies.length - filteredStrategies.length,
    insufficientDataCount,
  };
}

/**
 * Generates actionable, non-hardcoded data quality warnings at universe, strategy, share class, history, and field levels.
 */
export function computeResearchDataQualityWarnings(
  state: ResearchWorkspaceState,
  nowDate: Date = new Date()
): ResearchDataQualityWarning[] {
  const warnings: ResearchDataQualityWarning[] = [];
  const todayStr = nowDate.toISOString().split('T')[0];

  // Universe-level bias disclosures when strategies exist
  if (state.strategies.length > 0) {
    const hasClosed = state.strategies.some((s) => s.fundStatus === 'Closed' || s.fundStatus === 'Merged');
    if (!hasClosed) {
      warnings.push({
        id: 'dq-univ-survivorship',
        severity: 'info',
        level: 'universe',
        code: 'SURVIVORSHIP_BIAS',
        title: 'No closed or merged funds in current universe',
        what: 'All tracked strategies currently have Active or Unknown status; no historical closed/merged funds are recorded.',
        why: 'Evaluating only surviving funds overstates historical category success (survivorship bias).',
        affectedAnalysis: 'Future Phase 2 peer ranking, distribution medians, and backtesting.',
        howToResolve: 'Import known merged/closed funds via the Research Import Wizard (Fund Strategy Master) to maintain point-in-time history.',
      });
    }

    const activeFxCount = state.historicalFx.length;
    if (activeFxCount === 0 && state.preferences.defaultCurrency !== 'INR') {
      warnings.push({
        id: 'dq-univ-fx',
        severity: 'warning',
        level: 'universe',
        code: 'HISTORICAL_FX_MISSING',
        title: `Historical FX series unavailable for ${state.preferences.defaultCurrency} reporting`,
        what: `Reporting currency is ${state.preferences.defaultCurrency}, but no verified historical FX series is loaded for non-${state.preferences.defaultCurrency} funds.`,
        why: 'Converting historical NAV series with today’s spot exchange rate distorts historical returns.',
        affectedAnalysis: `Cross-currency comparison and ${state.preferences.defaultCurrency}-adjusted returns.`,
        howToResolve: 'Import verified Historical FX rates (Template 10) or fetch ECB pairs where available. FinSight displays native currency values until then.',
      });
    }
  }

  // Duplicate strategy names
  const nameBuckets = new Map<string, FundStrategy[]>();
  for (const s of state.strategies) {
    const key = `${s.officialName.trim().toLowerCase()}|${s.managementCompany.trim().toLowerCase()}`;
    const list = nameBuckets.get(key) || [];
    list.push(s);
    nameBuckets.set(key, list);
  }
  nameBuckets.forEach((list) => {
    if (list.length > 1) {
      warnings.push({
        id: `dq-dup-strat-${list[0].strategyId}`,
        severity: 'error',
        level: 'strategy',
        code: 'DUPLICATE_STRATEGY',
        title: `Duplicate strategy detected: ${list[0].officialName}`,
        what: `${list.length} strategy records share the same name and AMC (${list[0].managementCompany}).`,
        why: 'Duplicate strategies distort peer-group counts and universe statistics.',
        affectedAnalysis: 'Strategy count, category distribution, peer comparison.',
        howToResolve: 'Consolidate share classes under a single Strategy record.',
        targetStrategyId: list[0].strategyId,
      });
    }
  });

  // Duplicate ISINs across share classes
  const isinBuckets = new Map<string, FundShareClass[]>();
  for (const c of state.shareClasses) {
    if (c.isin?.trim()) {
      const k = c.isin.trim().toUpperCase();
      const arr = isinBuckets.get(k) || [];
      arr.push(c);
      isinBuckets.set(k, arr);
    }
  }
  isinBuckets.forEach((arr, isin) => {
    if (arr.length > 1) {
      warnings.push({
        id: `dq-dup-isin-${isin}`,
        severity: 'error',
        level: 'share_class',
        code: 'DUPLICATE_SHARE_CLASS_ISIN',
        title: `Duplicate ISIN across share classes: ${isin}`,
        what: `${arr.length} share classes share ISIN ${isin}.`,
        why: 'Each investible share class must have a unique ISIN.',
        affectedAnalysis: 'Security Master integrity and share-class comparison.',
        howToResolve: 'Merge or correct the duplicate ISIN inside the Share Class editor.',
        targetStrategyId: arr[0].strategyId,
        targetShareClassId: arr[0].shareClassId,
      });
    }
  });

  for (const s of state.strategies) {
    const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
    const docs = state.documents.filter((d) => d.linkedStrategyId === s.strategyId && !d.isSuperseded);
    const factsheet = docs.find((d) => d.category === 'Monthly Factsheet');

    if (!s.benchmark?.trim()) {
      warnings.push({
        id: `dq-bench-${s.strategyId}`,
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_BENCHMARK',
        title: `Missing benchmark: ${s.officialName}`,
        what: 'No official benchmark index is assigned to this strategy.',
        why: 'Relative performance, tracking error, and alpha require a documented benchmark.',
        affectedAnalysis: 'Benchmark comparison and mandate evaluation.',
        howToResolve: 'Import Benchmark Information (Template 7) or update the strategy record from an official factsheet.',
        targetStrategyId: s.strategyId,
        targetField: 'benchmark',
      });
    }

    if (!s.investmentManager?.trim()) {
      warnings.push({
        id: `dq-mgr-${s.strategyId}`,
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_MANAGER',
        title: `Missing fund manager: ${s.officialName}`,
        what: 'Portfolio manager or investment team name is not recorded.',
        why: 'Manager tenure and team stability are core due diligence inputs.',
        affectedAnalysis: 'Manager due diligence and team review.',
        howToResolve: 'Import Fund Manager Information (Template 8) or edit the strategy metadata.',
        targetStrategyId: s.strategyId,
        targetField: 'investmentManager',
      });
    }

    if (!factsheet) {
      warnings.push({
        id: `dq-fs-${s.strategyId}`,
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_FACTSHEET',
        title: `Missing factsheet: ${s.officialName}`,
        what: 'No current Monthly Factsheet document is linked to this strategy.',
        why: 'Official AMC disclosures are required to verify fees, AUM, benchmark, and accessibility.',
        affectedAnalysis: 'Document provenance and mandate compliance.',
        howToResolve: 'Open Research Documents to link an official factsheet URL or upload a permitted PDF.',
        targetStrategyId: s.strategyId,
      });
    } else if (factsheet.publicationDate && isValidIsoDate(factsheet.publicationDate)) {
      const daysOld = Math.floor(
        (nowDate.getTime() - new Date(`${factsheet.publicationDate}T00:00:00Z`).getTime()) / 86400000
      );
      if (daysOld > 120) {
        warnings.push({
          id: `dq-fs-stale-${s.strategyId}`,
          severity: 'warning',
          level: 'strategy',
          code: 'OUTDATED_FACTSHEET',
          title: `Outdated factsheet (${daysOld}d old): ${s.officialName}`,
          what: `Linked factsheet "${factsheet.title}" was published on ${factsheet.publicationDate}.`,
          why: 'Stale disclosures may miss fee changes, manager departures, or mandate shifts.',
          affectedAnalysis: 'Current fee and AUM verification.',
          howToResolve: 'Upload or link the latest monthly factsheet and mark the older version as superseded.',
          targetStrategyId: s.strategyId,
        });
      }
    }

    if (s.accessibilityStatus === 'insufficient_information' || s.accessibilityStatus === 'requires_verification') {
      warnings.push({
        id: `dq-access-${s.strategyId}`,
        severity: 'info',
        level: 'strategy',
        code: 'UNVERIFIED_ACCESSIBILITY',
        title: `Unverified investor accessibility: ${s.officialName}`,
        what: `Accessibility status is "${ACCESSIBILITY_LABELS[s.accessibilityStatus]}" without dated evidence.`,
        why: 'Domicile, UCITS status, or GBP denomination alone does not verify UK investor eligibility.',
        affectedAnalysis: 'UK Investor mandate inclusion.',
        howToResolve: 'Record dated accessibility evidence via Template 12 or the Mandate / Fund editor.',
        targetStrategyId: s.strategyId,
        targetField: 'accessibilityStatus',
      });
    }

    for (const c of scList) {
      if (!c.isin?.trim()) {
        warnings.push({
          id: `dq-isin-${c.shareClassId}`,
          severity: 'warning',
          level: 'share_class',
          code: 'MISSING_ISIN',
          title: `Missing ISIN: ${s.officialName} (${c.shareClassName})`,
          what: 'No ISIN identifier is recorded for this share class.',
          why: 'ISINs prevent share-class mix-ups across providers and exchanges.',
          affectedAnalysis: 'Cross-provider reconciliation and Security Master deduplication.',
          howToResolve: 'Record the verified ISIN from the official factsheet or KID/KIID.',
          targetStrategyId: s.strategyId,
          targetShareClassId: c.shareClassId,
          targetField: 'isin',
        });
      }

      if (c.ongoingChargesPct === null || c.ongoingChargesPct === undefined) {
        warnings.push({
          id: `dq-ocf-${c.shareClassId}`,
          severity: 'warning',
          level: 'field',
          code: 'MISSING_ONGOING_CHARGES',
          title: `Missing ongoing charges (OCF/TER): ${s.officialName} (${c.shareClassName})`,
          what: 'Ongoing charges / TER field is blank. Displayed as N/A — never 0.00%.',
          why: 'Omitting fees or assuming 0% materially misleads cost-efficiency comparisons.',
          affectedAnalysis: 'Cost comparison, fee drag, and share-class selection.',
          howToResolve: 'Import Fund Expenses (Template 5) or enter OCF/TER with source document provenance.',
          targetStrategyId: s.strategyId,
          targetShareClassId: c.shareClassId,
          targetField: 'ongoingChargesPct',
        });
      }

      if (c.hedgingStatus === 'Unknown') {
        warnings.push({
          id: `dq-hedge-${c.shareClassId}`,
          severity: 'info',
          level: 'field',
          code: 'MISSING_HEDGING_STATUS',
          title: `Missing hedging status: ${s.officialName} (${c.shareClassName})`,
          what: 'Currency hedging status is marked Unknown.',
          why: 'A GBP share class is not necessarily currency-hedged.',
          affectedAnalysis: 'Currency exposure and risk attribution.',
          howToResolve: 'Confirm hedging policy from the prospectus or factsheet.',
          targetStrategyId: s.strategyId,
          targetShareClassId: c.shareClassId,
          targetField: 'hedgingStatus',
        });
      }

      const series = state.navSeries[c.shareClassId];
      if (!series || series.observations.length === 0) {
        warnings.push({
          id: `dq-nav-miss-${c.shareClassId}`,
          severity: 'warning',
          level: 'history',
          code: 'MISSING_HISTORICAL_NAV',
          title: `Missing historical NAV: ${s.officialName} (${c.shareClassName})`,
          what: 'No historical NAV observations are stored for this share class.',
          why: 'Performance charting, volatility, and drawdown checks require verified NAV history.',
          affectedAnalysis: 'Historical NAV chart and future Phase 2 analytics.',
          howToResolve: 'Sync via AMFI live lookup or import Historical NAV (Template 4).',
          targetStrategyId: s.strategyId,
          targetShareClassId: c.shareClassId,
        });
      } else {
        const lastDate = series.observations[series.observations.length - 1].date;
        const staleDays = Math.floor(
          (new Date(`${todayStr}T00:00:00Z`).getTime() - new Date(`${lastDate}T00:00:00Z`).getTime()) / 86400000
        );
        if (staleDays > 10 && s.fundStatus === 'Active') {
          warnings.push({
            id: `dq-nav-stale-${c.shareClassId}`,
            severity: 'warning',
            level: 'history',
            code: 'STALE_NAV',
            title: `Stale NAV (${staleDays}d old): ${s.officialName}`,
            what: `Most recent NAV observation is dated ${lastDate}.`,
            why: 'Outdated prices reduce comparability across funds.',
            affectedAnalysis: 'Current valuation and coverage metrics.',
            howToResolve: 'Refresh from AMFI/MFapi.in or upload updated Historical NAV rows.',
            targetStrategyId: s.strategyId,
            targetShareClassId: c.shareClassId,
          });
        }
        const gaps = detectNavObservationGaps(series.observations, 10);
        if (gaps.length > 0) {
          warnings.push({
            id: `dq-nav-gap-${c.shareClassId}`,
            severity: 'info',
            level: 'history',
            code: 'HISTORICAL_GAP',
            title: `${gaps.length} historical NAV gap(s) detected: ${s.officialName}`,
            what: `Largest gap between consecutive observations exceeds 10 calendar days (first: ${gaps[0].from} → ${gaps[0].to}, ${gaps[0].days}d).`,
            why: 'Unexpected gaps can distort volatility and return sequencing if interpolated silently.',
            affectedAnalysis: 'Historical NAV chart continuity and return calculations.',
            howToResolve: 'Review missing dates against holiday calendars or supplement from an official AMC NAV file.',
            targetStrategyId: s.strategyId,
            targetShareClassId: c.shareClassId,
          });
        }
      }
    }
  }

  return warnings;
}

export function detectNavObservationGaps(
  observations: Array<{ date: string }>,
  thresholdDays = 10
): Array<{ from: string; to: string; days: number }> {
  const sorted = [...observations].sort((a, b) => a.date.localeCompare(b.date));
  const gaps: Array<{ from: string; to: string; days: number }> = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1].date}T00:00:00Z`).getTime();
    const curr = new Date(`${sorted[i].date}T00:00:00Z`).getTime();
    const days = Math.round((curr - prev) / 86400000);
    if (days > thresholdDays) {
      gaps.push({ from: sorted[i - 1].date, to: sorted[i].date, days });
    }
  }
  return gaps;
}

/**
 * Creates a deep-frozen immutable snapshot of a Research Collection so future updates never alter history.
 */
export function createResearchSnapshot(params: {
  collection: ResearchCollection;
  state: ResearchWorkspaceState;
  label: string;
  note?: string;
}): ResearchSnapshot {
  const linkedMandate = params.collection.linkedMandateId
    ? params.state.mandates.find((m) => m.mandateId === params.collection.linkedMandateId)
    : undefined;
  const mandateVersion = linkedMandate?.versions?.[linkedMandate.versions.length - 1]?.version;

  const frozenInstruments = params.collection.instruments
    .map((ref) => {
      const s = params.state.strategies.find((st) => st.strategyId === ref.strategyId);
      if (!s) return null;
      const sc = ref.shareClassId
        ? params.state.shareClasses.find((c) => c.shareClassId === ref.shareClassId)
        : params.state.shareClasses.find((c) => c.strategyId === ref.strategyId);
      return {
        strategyId: s.strategyId,
        officialName: s.officialName,
        managementCompany: s.managementCompany,
        category: s.category,
        shareClassId: sc?.shareClassId,
        shareClassName: sc?.shareClassName,
        isin: sc?.isin,
        amfiSchemeCode: sc?.amfiSchemeCode,
        latestNav: sc?.latestNav ?? null,
        navDate: sc?.navDate,
        ongoingChargesPct: sc?.ongoingChargesPct ?? null,
        totalAum: s.totalAum ?? null,
        sourceProvider: s.sourceProvider,
        verificationStatus: s.verificationStatus,
        inclusionReason: ref.inclusionReason,
        exclusionReason: ref.exclusionReason,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    snapshotId: generateResearchId('snap'),
    collectionId: params.collection.collectionId,
    label: params.label.trim() || `Snapshot ${new Date().toISOString().split('T')[0]}`,
    createdAt: new Date().toISOString(),
    mandateVersion,
    reportingCurrency: linkedMandate?.reportingCurrency || params.state.preferences.defaultCurrency,
    frozenInstruments: JSON.parse(JSON.stringify(frozenInstruments)),
    note: params.note?.trim() || undefined,
  };
}

/**
 * Formula-injection-safe CSV export helper.
 */
export function buildSafeCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell === null || cell === undefined ? '' : String(cell))).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}

// =========================================================================
// 12 IMPORT TEMPLATES + NATIVE XLSX / CSV / TSV / JSON PARSER & VALIDATOR
// =========================================================================

export interface ImportTemplateDefinition {
  type: ImportDatasetType;
  label: string;
  description: string;
  columns: string[];
  requiredColumns: string[];
  sampleRow: Record<string, string>;
}

export const IMPORT_TEMPLATES: ImportTemplateDefinition[] = [
  {
    type: 'strategy_master',
    label: '1. Fund Strategy Master',
    description: 'Level 1 underlying investment strategies.',
    columns: ['strategyId', 'officialName', 'managementCompany', 'assetClass', 'category', 'activePassive', 'legalStructure', 'domicile', 'inceptionDate', 'fundStatus', 'benchmark', 'totalAum', 'aumCurrency', 'sourceProvider', 'sourceUrl'],
    requiredColumns: ['officialName', 'managementCompany'],
    sampleRow: {
      strategyId: '',
      officialName: 'Example Strategy Name (replace before import)',
      managementCompany: 'Example AMC',
      assetClass: 'Equity',
      category: 'Flexi Cap Equity',
      activePassive: 'Active',
      legalStructure: 'Mutual Fund',
      domicile: 'India',
      inceptionDate: '2018-01-15',
      fundStatus: 'Active',
      benchmark: 'Nifty 500 TRI',
      totalAum: '',
      aumCurrency: 'INR',
      sourceProvider: 'Official Factsheet',
      sourceUrl: '',
    },
  },
  {
    type: 'share_class_master',
    label: '2. Share Class Master',
    description: 'Level 2 investible share classes linked to a strategy.',
    columns: ['strategyId', 'strategyName', 'shareClassName', 'isin', 'sedol', 'amfiSchemeCode', 'baseCurrency', 'shareClassCurrency', 'hedgingStatus', 'distributionPolicy', 'planType', 'ongoingChargesPct', 'latestNav', 'navDate', 'sourceProvider'],
    requiredColumns: ['shareClassName', 'baseCurrency'],
    sampleRow: {
      strategyId: '',
      strategyName: 'Existing Strategy Name',
      shareClassName: 'Direct Plan - Growth',
      isin: '',
      sedol: '',
      amfiSchemeCode: '',
      baseCurrency: 'INR',
      shareClassCurrency: 'INR',
      hedgingStatus: 'Unhedged',
      distributionPolicy: 'Growth',
      planType: 'Direct',
      ongoingChargesPct: '',
      latestNav: '',
      navDate: '',
      sourceProvider: 'Official Factsheet',
    },
  },
  {
    type: 'exchange_listings',
    label: '3. Exchange Listings',
    description: 'Level 3 exchange trading lines (explicit GBX vs GBP quoteUnit).',
    columns: ['shareClassId', 'isin', 'exchange', 'ticker', 'tradingCurrency', 'quoteUnit', 'tradingStatus', 'marketPrice', 'marketPriceDate', 'sourceProvider'],
    requiredColumns: ['exchange', 'ticker', 'tradingCurrency', 'quoteUnit'],
    sampleRow: {
      shareClassId: '',
      isin: '',
      exchange: 'LSE',
      ticker: 'EXAMPLE',
      tradingCurrency: 'GBP',
      quoteUnit: 'GBX',
      tradingStatus: 'Active',
      marketPrice: '',
      marketPriceDate: '',
      sourceProvider: 'Exchange Disclosure',
    },
  },
  {
    type: 'historical_nav',
    label: '4. Historical NAV',
    description: 'Daily/periodic NAV observations linked by shareClassId, ISIN, or AMFI code.',
    columns: ['shareClassId', 'isin', 'amfiSchemeCode', 'date', 'nav', 'currency', 'sourceProvider', 'isPriceOnly'],
    requiredColumns: ['date', 'nav', 'currency'],
    sampleRow: {
      shareClassId: '',
      isin: '',
      amfiSchemeCode: '120716',
      date: '2026-12-01',
      nav: '150.25',
      currency: 'INR',
      sourceProvider: 'AMFI Official NAV',
      isPriceOnly: 'true',
    },
  },
  {
    type: 'fund_expenses',
    label: '5. Fund Expenses',
    description: 'OCF, TER, AMC fee, transaction costs, performance fee & exit load.',
    columns: ['shareClassId', 'isin', 'amfiSchemeCode', 'ongoingChargesPct', 'terPct', 'amcFeePct', 'transactionCostsPct', 'performanceFeePct', 'exitLoadText', 'observationDate', 'sourceProvider', 'sourceUrl'],
    requiredColumns: ['sourceProvider'],
    sampleRow: {
      shareClassId: '',
      isin: '',
      amfiSchemeCode: '',
      ongoingChargesPct: '0.65',
      terPct: '0.65',
      amcFeePct: '',
      transactionCostsPct: '',
      performanceFeePct: '',
      exitLoadText: '',
      observationDate: '2026-11-30',
      sourceProvider: 'Official Monthly Factsheet',
      sourceUrl: '',
    },
  },
  {
    type: 'fund_aum',
    label: '6. Fund AUM',
    description: 'Total strategy AUM with currency & observation date.',
    columns: ['strategyId', 'officialName', 'totalAum', 'aumCurrency', 'aumObservationDate', 'sourceProvider'],
    requiredColumns: ['totalAum', 'aumCurrency', 'aumObservationDate'],
    sampleRow: {
      strategyId: '',
      officialName: '',
      totalAum: '5000000000',
      aumCurrency: 'INR',
      aumObservationDate: '2026-11-30',
      sourceProvider: 'Official Monthly Factsheet',
    },
  },
  {
    type: 'benchmark_info',
    label: '7. Benchmark Information',
    description: 'Primary and alternative benchmarks per strategy.',
    columns: ['strategyId', 'officialName', 'benchmark', 'benchmarkType', 'alternativeBenchmark', 'sourceProvider'],
    requiredColumns: ['benchmark'],
    sampleRow: {
      strategyId: '',
      officialName: '',
      benchmark: 'Nifty 50 TRI',
      benchmarkType: 'Total Return Index',
      alternativeBenchmark: 'MSCI India NR',
      sourceProvider: 'Official Factsheet',
    },
  },
  {
    type: 'fund_manager_info',
    label: '8. Fund Manager Information',
    description: 'Portfolio manager, team, and tenure records.',
    columns: ['strategyId', 'officialName', 'investmentManager', 'investmentTeam', 'managerTenure', 'sourceProvider'],
    requiredColumns: ['investmentManager'],
    sampleRow: {
      strategyId: '',
      officialName: '',
      investmentManager: '',
      investmentTeam: '',
      managerTenure: '5.5 years',
      sourceProvider: 'Official Factsheet',
    },
  },
  {
    type: 'document_registry',
    label: '9. Fund Document Registry',
    description: 'Factsheets, KID/KIIDs, prospectuses, and official URLs.',
    columns: ['title', 'category', 'linkedStrategyId', 'officialSource', 'sourceUrl', 'publicationDate', 'reportingPeriod', 'version', 'analystNotes'],
    requiredColumns: ['title', 'category', 'officialSource'],
    sampleRow: {
      title: 'Monthly Factsheet — Nov 2026',
      category: 'Monthly Factsheet',
      linkedStrategyId: '',
      officialSource: 'AMC Official Website',
      sourceUrl: 'https://',
      publicationDate: '2026-12-05',
      reportingPeriod: 'Nov 2026',
      version: '1.0',
      analystNotes: '',
    },
  },
  {
    type: 'historical_fx',
    label: '10. Historical FX',
    description: 'Daily historical FX rates for verified cross-currency conversion.',
    columns: ['base', 'quote', 'date', 'rate', 'sourceProvider'],
    requiredColumns: ['base', 'quote', 'date', 'rate'],
    sampleRow: {
      base: 'INR',
      quote: 'GBP',
      date: '2026-12-01',
      rate: '0.0093',
      sourceProvider: 'European Central Bank',
    },
  },
  {
    type: 'fund_holdings',
    label: '11. Fund Holdings',
    description: 'Portfolio holdings disclosure rows.',
    columns: ['strategyId', 'holdingName', 'isin', 'weightPct', 'sector', 'country', 'asOfDate', 'sourceProvider'],
    requiredColumns: ['holdingName', 'weightPct'],
    sampleRow: {
      strategyId: '',
      holdingName: '',
      isin: '',
      weightPct: '5.2',
      sector: '',
      country: 'India',
      asOfDate: '2026-11-30',
      sourceProvider: 'Official Portfolio Disclosure',
    },
  },
  {
    type: 'eligibility_evidence',
    label: '12. Research Eligibility Evidence',
    description: 'Dated investor accessibility classification evidence.',
    columns: ['strategyId', 'officialName', 'accessibilityStatus', 'evidenceDate', 'evidenceUrl', 'notes'],
    requiredColumns: ['accessibilityStatus', 'evidenceDate'],
    sampleRow: {
      strategyId: '',
      officialName: '',
      accessibilityStatus: 'requires_verification',
      evidenceDate: '2026-12-28',
      evidenceUrl: 'https://',
      notes: 'Verify distribution status before assuming UK eligibility.',
    },
  },
];

export function getImportTemplate(type: ImportDatasetType): ImportTemplateDefinition {
  return IMPORT_TEMPLATES.find((t) => t.type === type) || IMPORT_TEMPLATES[0];
}

export function buildTemplateXlsxBytes(type: ImportDatasetType): Uint8Array {
  const tpl = getImportTemplate(type);
  const ws = XLSX.utils.json_to_sheet([tpl.sampleRow], { header: tpl.columns });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, tpl.type.slice(0, 31));
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function buildTemplateCsv(type: ImportDatasetType): string {
  const tpl = getImportTemplate(type);
  return buildSafeCsv(tpl.columns, [tpl.columns.map((c) => tpl.sampleRow[c] || '')]);
}

export function parseResearchXlsxArrayBuffer(buffer: ArrayBuffer): {
  headers: string[];
  rows: Array<Record<string, string>>;
  sheetName: string;
} {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return { headers: [], rows: [], sheetName: '' };
  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  const headersSet = new Set<string>();
  const rows = rawRows.map((obj) => {
    const out: Record<string, string> = {};
    Object.entries(obj).forEach(([k, v]) => {
      const cleanKey = String(k).trim();
      headersSet.add(cleanKey);
      out[cleanKey] = v === null || v === undefined ? '' : String(v).trim();
    });
    return out;
  });
  return { headers: Array.from(headersSet), rows, sheetName };
}

export function parseDelimitedTextRows(
  text: string,
  delimiter?: ',' | '\t'
): { headers: string[]; rows: Array<Record<string, string>> } {
  const trimmed = text.trim();
  if (!trimmed) return { headers: [], rows: [] };
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const delim = delimiter || (lines[0].includes('\t') ? '\t' : ',');

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = vals[idx] ?? '';
    });
    rows.push(rec);
  }
  return { headers, rows };
}

export function parseJsonResearchRows(text: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const parsed = JSON.parse(text);
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const headersSet = new Set<string>();
  const rows = arr.map((item) => {
    const rec: Record<string, string> = {};
    if (item && typeof item === 'object') {
      Object.entries(item as Record<string, unknown>).forEach(([k, v]) => {
        headersSet.add(k);
        rec[k] = v === null || v === undefined ? '' : String(v).trim();
      });
    }
    return rec;
  });
  return { headers: Array.from(headersSet), rows };
}

export interface ImportValidationIssue {
  rowIndex: number; // 1-indexed data row
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface ImportValidationResult {
  validRows: Array<Record<string, string>>;
  errors: ImportValidationIssue[];
  warnings: ImportValidationIssue[];
  duplicateRows: Array<{ rowIndex: number; key: string; reason: string }>;
}

/**
 * Validates mapped rows across all 12 dataset templates against financial data integrity rules.
 */
export function validateImportRows(params: {
  datasetType: ImportDatasetType;
  rows: Array<Record<string, string>>;
  existingState: ResearchWorkspaceState;
  todayIso?: string;
}): ImportValidationResult {
  const today = params.todayIso || new Date().toISOString().split('T')[0];
  const tpl = getImportTemplate(params.datasetType);
  const errors: ImportValidationIssue[] = [];
  const warnings: ImportValidationIssue[] = [];
  const duplicateRows: Array<{ rowIndex: number; key: string; reason: string }> = [];
  const validRows: Array<Record<string, string>> = [];

  const seenStrategies = new Set(
    params.existingState.strategies.map(
      (s) => `${s.officialName.trim().toLowerCase()}|${s.managementCompany.trim().toLowerCase()}`
    )
  );
  const seenIsins = new Set(
    params.existingState.shareClasses.filter((c) => c.isin).map((c) => c.isin!.trim().toUpperCase())
  );
  const seenNavKeys = new Set<string>();
  Object.entries(params.existingState.navSeries).forEach(([scId, ser]) => {
    ser.observations.forEach((o) => seenNavKeys.add(`${scId}|${o.date}`));
  });

  const batchSeenKeys = new Set<string>();

  params.rows.forEach((row, idx) => {
    const rowNum = idx + 1;
    let hasError = false;

    for (const req of tpl.requiredColumns) {
      if (!row[req] || !row[req].trim()) {
        errors.push({
          rowIndex: rowNum,
          severity: 'error',
          field: req,
          message: `Missing required identifier or field "${req}".`,
        });
        hasError = true;
      }
    }

    // Check missing sourceProvider where relevant
    if (tpl.columns.includes('sourceProvider') && !row.sourceProvider?.trim()) {
      warnings.push({
        rowIndex: rowNum,
        severity: 'warning',
        field: 'sourceProvider',
        message: 'Source provider missing — record will be marked unverified.',
      });
    }

    // Validate dates
    for (const df of ['inceptionDate', 'date', 'navDate', 'aumObservationDate', 'observationDate', 'publicationDate', 'evidenceDate', 'asOfDate', 'marketPriceDate']) {
      if (row[df]?.trim()) {
        if (!isValidIsoDate(row[df])) {
          errors.push({
            rowIndex: rowNum,
            severity: 'error',
            field: df,
            message: `Invalid date format "${row[df]}" (expected YYYY-MM-DD).`,
          });
          hasError = true;
        } else if (row[df] > today) {
          errors.push({
            rowIndex: rowNum,
            severity: 'error',
            field: df,
            message: `Future-dated observation "${row[df]}" is not permitted (today: ${today}).`,
          });
          hasError = true;
        }
      }
    }

    // Validate currencies
    for (const cf of ['baseCurrency', 'shareClassCurrency', 'aumCurrency', 'currency', 'tradingCurrency', 'base', 'quote']) {
      if (row[cf]?.trim()) {
        const allowGbx = cf === 'currency';
        const valid = allowGbx ? isValidQuoteUnit(row[cf]) : isValidResearchCurrency(row[cf]);
        if (!valid) {
          errors.push({
            rowIndex: rowNum,
            severity: 'error',
            field: cf,
            message: `Invalid currency code "${row[cf]}". Supported: ${RESEARCH_CURRENCIES.join(', ')}.`,
          });
          hasError = true;
        }
      }
    }

    // Quote unit GBX vs GBP explicit check
    if (params.datasetType === 'exchange_listings' && row.quoteUnit?.trim() === 'GBX' && row.tradingCurrency?.toUpperCase() === 'GBP') {
      warnings.push({
        rowIndex: rowNum,
        severity: 'warning',
        field: 'quoteUnit',
        message: 'GBX (pence) quote detected for GBP trading currency — FinSight preserves pence separately and displays GBP equivalent.',
      });
    }

    // Validate NAV values (negative/zero/extreme)
    for (const nf of ['nav', 'latestNav', 'marketPrice']) {
      if (row[nf]?.trim()) {
        const val = Number(row[nf]);
        if (!Number.isFinite(val) || val <= 0) {
          errors.push({
            rowIndex: rowNum,
            severity: 'error',
            field: nf,
            message: `Invalid non-positive NAV/price "${row[nf]}".`,
          });
          hasError = true;
        }
      }
    }

    // Validate percentage fields (catch decimal vs percent confusion & negatives)
    for (const pf of ['ongoingChargesPct', 'terPct', 'amcFeePct', 'transactionCostsPct', 'performanceFeePct', 'weightPct']) {
      if (row[pf]?.trim()) {
        const val = Number(row[pf]);
        if (!Number.isFinite(val) || val < 0) {
          errors.push({
            rowIndex: rowNum,
            severity: 'error',
            field: pf,
            message: `Invalid negative or non-numeric percentage "${row[pf]}".`,
          });
          hasError = true;
        } else if (pf !== 'weightPct' && val > 15) {
          warnings.push({
            rowIndex: rowNum,
            severity: 'warning',
            field: pf,
            message: `Unusually high fee percentage (${val}%). Confirm units are % (e.g. 0.65, not 65 bps).`,
          });
        }
      }
    }

    // Check inconsistent OCF vs TER
    if (row.ongoingChargesPct?.trim() && row.terPct?.trim()) {
      const ocf = Number(row.ongoingChargesPct);
      const ter = Number(row.terPct);
      if (Number.isFinite(ocf) && Number.isFinite(ter) && Math.abs(ocf - ter) > 0.25) {
        warnings.push({
          rowIndex: rowNum,
          severity: 'warning',
          field: 'ongoingChargesPct',
          message: `OCF (${ocf}%) differs from TER (${ter}%) by >0.25% — verify fee consistency.`,
        });
      }
    }

    // Validate AUM
    if (row.totalAum?.trim()) {
      const val = Number(row.totalAum);
      if (!Number.isFinite(val) || val <= 0) {
        errors.push({
          rowIndex: rowNum,
          severity: 'error',
          field: 'totalAum',
          message: `Invalid non-positive AUM "${row.totalAum}".`,
        });
        hasError = true;
      }
    }

    // Validate FX rate
    if (params.datasetType === 'historical_fx' && row.rate?.trim()) {
      const val = Number(row.rate);
      if (!Number.isFinite(val) || val <= 0) {
        errors.push({
          rowIndex: rowNum,
          severity: 'error',
          field: 'rate',
          message: `Invalid FX rate "${row.rate}".`,
        });
        hasError = true;
      }
    }

    // Duplicate detection
    if (params.datasetType === 'strategy_master' && row.officialName && row.managementCompany) {
      const key = `${row.officialName.trim().toLowerCase()}|${row.managementCompany.trim().toLowerCase()}`;
      if (seenStrategies.has(key) || batchSeenKeys.has(key)) {
        duplicateRows.push({
          rowIndex: rowNum,
          key,
          reason: 'Matching strategy name + management company already exists.',
        });
      }
      batchSeenKeys.add(key);
    }

    if (params.datasetType === 'share_class_master' && row.isin?.trim()) {
      const isinKey = row.isin.trim().toUpperCase();
      if (seenIsins.has(isinKey) || batchSeenKeys.has(isinKey)) {
        duplicateRows.push({
          rowIndex: rowNum,
          key: isinKey,
          reason: `Share class ISIN ${isinKey} already exists.`,
        });
      }
      batchSeenKeys.add(isinKey);
    }

    if (params.datasetType === 'historical_nav' && row.date?.trim()) {
      const targetId = row.shareClassId?.trim() || row.isin?.trim().toUpperCase() || row.amfiSchemeCode?.trim() || 'unknown';
      const navKey = `${targetId}|${row.date.trim()}`;
      if (seenNavKeys.has(navKey) || batchSeenKeys.has(navKey)) {
        duplicateRows.push({
          rowIndex: rowNum,
          key: navKey,
          reason: `Duplicate NAV observation date ${row.date.trim()} for ${targetId}.`,
        });
      }
      batchSeenKeys.add(navKey);
    }

    if (!hasError) {
      validRows.push(row);
    }
  });

  return { validRows, errors, warnings, duplicateRows };
}

export function exportResearchWorkbookXlsx(params: {
  strategies: FundStrategy[];
  shareClasses: FundShareClass[];
  listings: ExchangeListing[];
}): Uint8Array {
  const wb = XLSX.utils.book_new();
  const stratRows = params.strategies.map((s) => ({
    StrategyID: s.strategyId,
    OfficialName: s.officialName,
    ManagementCompany: s.managementCompany,
    AssetClass: s.assetClass,
    Category: s.category,
    ActivePassive: s.activePassive,
    Structure: s.legalStructure,
    Domicile: s.domicile || 'N/A',
    Status: s.fundStatus,
    Benchmark: s.benchmark || 'N/A',
    TotalAUM: s.totalAum ?? 'N/A',
    AumCurrency: s.aumCurrency || 'N/A',
    Accessibility: ACCESSIBILITY_LABELS[s.accessibilityStatus],
    Source: s.sourceProvider,
  }));
  const scRows = params.shareClasses.map((c) => ({
    ShareClassID: c.shareClassId,
    StrategyID: c.strategyId,
    ShareClassName: c.shareClassName,
    ISIN: c.isin || 'N/A',
    AMFICode: c.amfiSchemeCode || 'N/A',
    Currency: c.shareClassCurrency,
    Hedging: c.hedgingStatus,
    Distribution: c.distributionPolicy,
    Plan: c.planType,
    OngoingChargesPct: c.ongoingChargesPct ?? 'N/A',
    LatestNAV: c.latestNav ?? 'N/A',
    NAVDate: c.navDate || 'N/A',
    NavObservations: c.navObservationCount ?? 0,
    Source: c.sourceProvider,
  }));
  const lstRows = params.listings.map((l) => ({
    ListingID: l.listingId,
    ShareClassID: l.shareClassId,
    Exchange: l.exchange,
    Ticker: l.ticker,
    TradingCurrency: l.tradingCurrency,
    QuoteUnit: l.quoteUnit,
    MarketPrice: l.marketPrice ?? 'N/A',
    PriceDate: l.marketPriceDate || 'N/A',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stratRows), 'Strategies');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(scRows), 'ShareClasses');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lstRows), 'Listings');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function buildNavSeriesCsv(series: HistoricalNavSeries, fundName: string): string {
  return buildSafeCsv(
    ['Fund', 'SymbolOrCode', 'Date', 'NAV', 'Currency', 'PriceOnly', 'Source'],
    series.observations.map((o) => [
      fundName,
      series.symbolOrCode,
      o.date,
      o.nav,
      o.currency,
      series.isPriceOnly ? 'Yes (Price-Only, distributions excluded)' : 'No',
      o.source,
    ])
  );
}

/**
 * Triggers a safe browser file download without window.open.
 */
export function triggerDownload(content: BlobPart, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

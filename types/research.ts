export type WorkspaceMode = 'personal' | 'research';

export type ResearchCurrency =
  | 'GBP'
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'JPY'
  | 'CHF'
  | 'CAD'
  | 'AUD'
  | 'SGD'
  | 'HKD';

export type QuoteUnit =
  | 'GBP'
  | 'GBX'
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'JPY'
  | 'CHF'
  | 'CAD'
  | 'AUD'
  | 'SGD'
  | 'HKD';

export type ResearchPersistenceStatus =
  | 'saved_local'
  | 'saved_cloud'
  | 'pending_sync'
  | 'sync_error'
  | 'read_only_demo';

export type EvidenceClassification =
  | 'verified_official_disclosure'
  | 'verified_provider_data'
  | 'user_entered_reviewed'
  | 'user_entered_unverified'
  | 'calculated'
  | 'estimated'
  | 'synthetic_demonstration'
  | 'missing';

export type ResearchAssetClass =
  | 'Equity'
  | 'Fixed Income'
  | 'Multi-Asset'
  | 'Alternatives & Specialist';

export type ResearchInvestmentCategory =
  // Equity
  | 'Large Cap Equity'
  | 'Mid Cap Equity'
  | 'Small Cap Equity'
  | 'Multi Cap Equity'
  | 'Flexi Cap Equity'
  | 'Value Equity'
  | 'Growth Equity'
  | 'Dividend Equity'
  | 'Global Equity'
  | 'Emerging Market Equity'
  | 'Developed Market Equity'
  | 'Sector Equity'
  | 'Thematic Equity'
  // Fixed Income
  | 'Government Bonds'
  | 'Corporate Bonds'
  | 'Short Duration'
  | 'Medium Duration'
  | 'Long Duration'
  | 'Money Market'
  | 'Liquid Funds'
  | 'Investment Grade Credit'
  | 'High Yield Credit'
  | 'Global Fixed Income'
  | 'Inflation-Linked Bonds'
  // Multi-Asset
  | 'Conservative Allocation'
  | 'Balanced Allocation'
  | 'Aggressive Allocation'
  | 'Dynamic Asset Allocation'
  | 'Global Multi-Asset'
  // Alternatives & Specialist
  | 'Gold'
  | 'Commodities'
  | 'Real Estate'
  | 'Infrastructure'
  | 'Alternative Strategies'
  | 'Sustainable Investment'
  | 'Sharia-Compliant Investment';

export type InvestmentStructure =
  | 'Mutual Fund'
  | 'ETF'
  | 'UCITS Fund'
  | 'OEIC'
  | 'Unit Trust'
  | 'Investment Trust'
  | 'Fund of Funds'
  | 'Closed-End Fund'
  | 'Other Documented Structure';

export type AccessibilityStatus =
  | 'verified_accessible'
  | 'verified_restricted'
  | 'conditional_accessibility'
  | 'requires_verification'
  | 'unknown'
  | 'conflicting_evidence'
  // Legacy Phase 1/2 aliases preserved for migration compatibility:
  | 'documented_accessible'
  | 'ineligible'
  | 'insufficient_information';

export type ResearchStatus =
  | 'Discovered'
  | 'Under Review'
  | 'Verified'
  | 'Excluded'
  | 'Archived';

export type FundStatus = 'Active' | 'Closed' | 'Merged' | 'Suspended' | 'Unknown';

export type ActivePassive = 'Active' | 'Passive' | 'Unknown';

export type HedgingStatus = 'Unhedged' | 'Currency Hedged' | 'Partially Hedged' | 'Unknown';

export type DistributionPolicy = 'Accumulation' | 'Distribution' | 'Growth' | 'IDCW' | 'Unknown';

export type PlanType = 'Direct' | 'Regular' | 'Institutional' | 'Retail' | 'Unknown';

export interface FieldEvidence {
  fieldKey: string;
  sourceProvider: string;
  sourceUrl?: string;
  originalDocumentId?: string;
  documentPage?: string;
  observationDate?: string;
  publicationDate?: string;
  retrievalTimestamp: string;
  verificationStatus: EvidenceClassification;
  verificationNotes?: string;
  limitations?: string;
  originalValue?: string | number | null;
  unit?: string;
  currency?: string;
}

// LEVEL 1 — FUND STRATEGY
export interface FundStrategy {
  strategyId: string;
  officialName: string;
  legalName?: string;
  managementCompany: string;
  parentOrganisation?: string;
  investmentManager?: string;
  investmentTeam?: string;
  managerTenure?: string;
  investmentObjective?: string;
  investmentPhilosophy?: string;
  investmentStrategy?: string;
  assetClass: ResearchAssetClass;
  category: ResearchInvestmentCategory;
  subcategory?: string;
  geographicExposure?: string;
  country?: string;
  sectorExposure?: string;
  investmentStyle?: string;
  activePassive: ActivePassive;
  domicile?: string;
  legalStructure: InvestmentStructure;
  regulatoryFramework?: string;
  investmentWrapper?: string;
  inceptionDate?: string; // YYYY-MM-DD
  closureDate?: string;
  mergerInfo?: string;
  fundStatus: FundStatus;
  benchmark?: string;
  benchmarkType?: string;
  alternativeBenchmark?: string;
  totalAum?: number | null; // Raw numeric value in aumCurrency
  aumCurrency?: ResearchCurrency;
  aumObservationDate?: string;
  riskClassification?: string;
  officialWebsite?: string;
  researchStatus: ResearchStatus;
  verificationStatus: EvidenceClassification;
  accessibilityStatus: AccessibilityStatus;
  accessibilityEvidenceDate?: string;
  accessibilityEvidenceUrl?: string;
  accessibilityNotes?: string;
  isSyntheticDemo?: boolean;
  sourceProvider: string;
  sourceUrl?: string;
  lastSuccessfulUpdate?: string;
  lastUnsuccessfulUpdate?: string;
  lastError?: string;
  missingDataNotes?: string;
  limitations?: string;
  fieldEvidence: Record<string, FieldEvidence>;
  createdAt: string;
  updatedAt: string;
}

// LEVEL 2 — FUND SHARE CLASS
export interface FundShareClass {
  shareClassId: string;
  strategyId: string;
  shareClassName: string;
  isin?: string;
  sedol?: string;
  amfiSchemeCode?: string;
  inceptionDate?: string;
  baseCurrency: ResearchCurrency;
  shareClassCurrency: ResearchCurrency;
  hedgingStatus: HedgingStatus;
  distributionPolicy: DistributionPolicy;
  distributionFrequency?: string;
  planType: PlanType;
  optionType?: 'Growth' | 'IDCW' | 'Income' | 'Accumulation' | 'Unknown';
  investorClass?: 'Retail' | 'Institutional' | 'Clean' | 'Founder' | 'Unknown';
  minInitialInvestment?: number | null;
  minAdditionalInvestment?: number | null;
  minRecurringInvestment?: number | null;
  ongoingChargesPct?: number | null; // null = Missing, never substitute 0
  terPct?: number | null;
  amcFeePct?: number | null;
  transactionCostsPct?: number | null;
  performanceFeePct?: number | null;
  entryChargePct?: number | null;
  exitChargePct?: number | null;
  exitLoadText?: string;
  shareClassAum?: number | null;
  latestNav?: number | null;
  navDate?: string; // YYYY-MM-DD
  navCurrency?: QuoteUnit;
  dealingFrequency?: string;
  settlementInfo?: string;
  availabilityStatus?: AccessibilityStatus;
  verificationStatus: EvidenceClassification;
  isSyntheticDemo?: boolean;
  sourceProvider: string;
  sourceUrl?: string;
  navObservationCount?: number;
  navStartDate?: string;
  navEndDate?: string;
  lastSuccessfulUpdate?: string;
  lastUnsuccessfulUpdate?: string;
  fieldEvidence: Record<string, FieldEvidence>;
  createdAt: string;
  updatedAt: string;
}

// LEVEL 3 — EXCHANGE LISTING
export interface ExchangeListing {
  listingId: string;
  shareClassId: string;
  exchange: string;
  ticker: string;
  tradingCurrency: ResearchCurrency;
  quoteUnit: QuoteUnit; // Explicitly distinguish GBX pence from GBP pounds
  tradingStatus: 'Active' | 'Suspended' | 'Delisted' | 'Unknown';
  marketPrice?: number | null;
  marketPriceDate?: string;
  bidPrice?: number | null;
  askPrice?: number | null;
  bidAskSpreadBps?: number | null;
  avgTradingVolume?: number | null;
  sourceProvider: string;
  verificationStatus: EvidenceClassification;
  isSyntheticDemo?: boolean;
  fieldEvidence: Record<string, FieldEvidence>;
  createdAt: string;
  updatedAt: string;
}

export interface NavObservation {
  date: string; // YYYY-MM-DD
  nav: number;
  currency: QuoteUnit;
  source: string;
  retrievedAt: string;
  isPriceOnly?: boolean; // True when distributions excluded (do not label as total return)
}

export interface HistoricalNavSeries {
  shareClassId: string;
  symbolOrCode: string;
  source: string;
  currency: QuoteUnit;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Irregular';
  isPriceOnly: boolean;
  retrievedAt: string;
  observations: NavObservation[];
}

export type MandateStatus = 'Draft' | 'Active' | 'Under Review' | 'Completed' | 'Archived';

export interface MandateVersion {
  version: number;
  createdAt: string;
  changeSummary: string;
  snapshot: Omit<InvestmentMandate, 'versions'>;
}

export interface InvestmentMandate {
  mandateId: string;
  name: string;
  researchObjective: string;
  researchQuestion: string;
  analystName: string;
  createdAt: string;
  referenceDate: string;
  deadline?: string;
  status: MandateStatus;
  investmentHorizon: string;
  targetInvestorType: string;
  reportingCurrency: ResearchCurrency;
  investmentGeography: string;
  targetAssetClass: string;
  targetCategory: string;
  investmentStyle: string;
  objectiveType: string;
  riskTolerance: string;
  targetBenchmark?: string;
  benchmarkRationale?: string;
  portfolioRole?: string;
  restrictions?: string;
  liquidityRequirements?: string;
  costConstraints?: string;
  sustainabilityConstraints?: string;
  currencyHedgingPreference?: string;
  permittedStructures: string[];
  minInvestmentHistory?: string;
  requiredDocumentation: string[];
  linkedStrategyIds: string[];
  researchConsiderations: string[];
  targetStrategyRange?: string;
  targetShortlistRange?: string;
  disclaimer?: string;
  isFlagship?: boolean;
  isSyntheticDemo?: boolean;
  updatedAt: string;
  versions: MandateVersion[];
}

export interface CollectionInstrumentRef {
  strategyId: string;
  shareClassId?: string;
  addedAt: string;
  inclusionReason?: string;
  exclusionReason?: string;
  status: 'Included' | 'Watch' | 'Excluded';
}

export interface ResearchSnapshot {
  snapshotId: string;
  collectionId: string;
  label: string;
  createdAt: string;
  mandateVersion?: number;
  reportingCurrency: ResearchCurrency;
  frozenInstruments: Array<{
    strategyId: string;
    officialName: string;
    managementCompany: string;
    category: string;
    shareClassId?: string;
    shareClassName?: string;
    isin?: string;
    amfiSchemeCode?: string;
    latestNav?: number | null;
    navDate?: string;
    ongoingChargesPct?: number | null;
    totalAum?: number | null;
    sourceProvider: string;
    verificationStatus: EvidenceClassification;
    inclusionReason?: string;
    exclusionReason?: string;
  }>;
  note?: string;
}

export interface ResearchCollection {
  collectionId: string;
  name: string;
  description: string;
  purpose: string;
  linkedMandateId?: string;
  status: 'Active' | 'Under Review' | 'Archived';
  analystNotes?: string;
  instruments: CollectionInstrumentRef[];
  history: Array<{ timestamp: string; action: string; detail: string }>;
  snapshots: ResearchSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export type DocumentCategory =
  | 'Monthly Factsheet'
  | 'Annual Report'
  | 'Key Information Document (KID/KIID)'
  | 'Prospectus'
  | 'Manager Commentary'
  | 'Portfolio Holdings Disclosure'
  | 'Sustainability Report'
  | 'Investment Research Report'
  | 'Analyst Note';

export interface ExtractedFieldEvidence {
  id: string;
  fieldName: string;
  originalValue: string;
  unit?: string;
  currency?: string;
  pageNumber?: string;
  observationDate?: string;
  verificationStatus: EvidenceClassification;
  extractedAt: string;
}

export interface ResearchDocument {
  documentId: string;
  title: string;
  category: DocumentCategory;
  linkedStrategyId?: string;
  linkedShareClassId?: string;
  linkedMandateId?: string;
  officialSource: string;
  sourceUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  publicationDate?: string;
  reportingPeriod?: string;
  retrievalDate: string;
  verificationStatus: EvidenceClassification;
  relevantPages?: string;
  version: string;
  supersededByDocId?: string;
  isSuperseded?: boolean;
  analystNotes?: string;
  isPrivate?: boolean;
  extractedEvidence: ExtractedFieldEvidence[];
  createdAt: string;
  updatedAt: string;
}

export interface ResearchNote {
  noteId: string;
  strategyId?: string;
  shareClassId?: string;
  mandateId?: string;
  collectionId?: string;
  author: string;
  content: string;
  createdAt: string;
}

export type ImportDatasetType =
  | 'strategy_master'
  | 'share_class_master'
  | 'exchange_listings'
  | 'historical_nav'
  | 'fund_expenses'
  | 'fund_aum'
  | 'benchmark_info'
  | 'fund_manager_info'
  | 'document_registry'
  | 'historical_fx'
  | 'fund_holdings'
  | 'eligibility_evidence';

export interface ImportBatch {
  batchId: string;
  datasetType: ImportDatasetType;
  fileName: string;
  format: 'CSV' | 'TSV' | 'XLSX' | 'JSON' | 'Paste' | 'Manual';
  importedAt: string;
  rowsProcessed: number;
  rowsAdded: number;
  rowsUpdated: number;
  rowsSkipped: number;
  warningsCount: number;
  errorsCount: number;
  canRollback: boolean;
  rolledBack?: boolean;
  rollbackData?: {
    addedStrategyIds: string[];
    addedShareClassIds: string[];
    addedListingIds: string[];
    addedDocumentIds: string[];
    previousStrategies: FundStrategy[];
    previousShareClasses: FundShareClass[];
  };
  summary: string;
}

export interface ResearchFilterState {
  search: string;
  assetClass: string;
  category: string;
  strategyText: string;
  managementCompany: string;
  country: string;
  geographicExposure: string;
  domicile: string;
  currency: string;
  activePassive: string;
  legalStructure: string;
  planType: string;
  distributionPolicy: string;
  hedgingStatus: string;
  minAgeYears: string;
  minAum: string;
  maxAum: string;
  minOngoingCharges: string;
  maxOngoingCharges: string;
  minNavObservations: string;
  benchmark: string;
  verificationStatus: string;
  factsheetAvailable: string;
  fundStatus: string;
  collectionId: string;
  quickPreset?: 'all' | 'active' | 'inactive' | 'verified_nav' | 'verified_factsheet' | 'complete_expense' | 'missing_info';
}

export interface SavedFilterConfig {
  id: string;
  name: string;
  filters: ResearchFilterState;
  createdAt: string;
}

export interface SavedTableLayout {
  id: string;
  name: string;
  visibleColumns: string[];
  columnOrder: string[];
  columnWidths: Record<string, number>;
  createdAt: string;
}

export interface ResearchPreferences {
  defaultCurrency: ResearchCurrency;
  tableDensity: 'compact' | 'comfortable';
  defaultViewLevel: 'strategy' | 'shareClass' | 'listing';
  savedFilters: SavedFilterConfig[];
  savedTableLayouts: SavedTableLayout[];
  recentStrategyIds: string[];
}

export interface HistoricalFxPairPoint {
  date: string;
  rate: number;
}

export interface ResearchDataQualityWarning {
  id: string;
  severity: 'error' | 'warning' | 'info';
  level: 'universe' | 'strategy' | 'share_class' | 'history' | 'field';
  code: string;
  title: string;
  what: string;
  why: string;
  affectedAnalysis: string;
  howToResolve: string;
  targetStrategyId?: string;
  targetShareClassId?: string;
  targetField?: string;
}

export interface ResearchWorkspaceState {
  strategies: FundStrategy[];
  shareClasses: FundShareClass[];
  listings: ExchangeListing[];
  navSeries: Record<string, HistoricalNavSeries>;
  mandates: InvestmentMandate[];
  collections: ResearchCollection[];
  documents: ResearchDocument[];
  notes: ResearchNote[];
  importBatches: ImportBatch[];
  preferences: ResearchPreferences;
  historicalFx: Array<{
    base: ResearchCurrency;
    quote: ResearchCurrency;
    date: string;
    rate: number;
    source: string;
  }>;
  lastRefreshedAt: string | null;
  lastError: string | null;
  // Phase 1.5 & Phase 2 optional extensions (backward-compatible with Phase 1 IndexedDB state)
  benchmarks?: BenchmarkRecord[];
  methodologies?: ScreeningMethodology[];
  screeningRuns?: ScreeningRunSnapshot[];
  shortlists?: ResearchShortlist[];
  activeMethodologyId?: string;
  activeRunId?: string;
  riskFreeRatePct?: number | null;
  riskFreeRateSource?: string;
  freshnessPolicy?: FreshnessPolicy;
  publicationPackages?: PublicationPackage[];
  // Phase 3 optional extensions (backward-compatible with Phase 1/2 IndexedDB state)
  holdingsSnapshots?: PortfolioHoldingsSnapshot[];
  evidenceOverrides?: Record<string, Record<string, EvidenceItemState>>;
  analystFindings?: Record<string, AnalystFindingRecord>;
  analystComments?: AnalystCommentRecord[];
  dueDiligenceQuestions?: DueDiligenceQuestion[];
  discoveryLeads?: ResearchCandidateLead[];
  datasetVersion?: number;
  publicationVersion?: string;
}

export interface ResearchHoldingRecord {
  id: string;
  strategyId: string;
  holdingName: string;
  isin?: string;
  weightPct?: number | null;
  sector?: string;
  country?: string;
  asOfDate?: string;
  sourceProvider: string;
}

// =========================================================================
// PHASE 1.5 — FRESHNESS, RECONCILED AUDIT & CLASSIFICATION ORIGINS
// =========================================================================

export type ClassificationOrigin =
  | 'officially_documented'
  | 'provider_supplied'
  | 'analyst_verified'
  | 'derived'
  | 'inferred'
  | 'estimated'
  | 'missing'
  | 'conflicting';

export type FreshnessStatus =
  | 'current'
  | 'delayed'
  | 'stale'
  | 'severely_stale'
  | 'unknown';

export interface FreshnessPolicy {
  maxCurrentBusinessDays: number;
  maxDelayedBusinessDays: number;
  maxStaleBusinessDays: number;
  maxFxAgeBusinessDays: number;
  holidayCalendarNote: string;
}

export interface FreshnessAssessment {
  status: FreshnessStatus;
  label: string;
  observationDate: string | null;
  ageBusinessDays: number | null;
  ageCalendarDays: number | null;
  explanation: string;
}

export type AuditFindingCategory =
  | 'critical_error'
  | 'warning'
  | 'informational'
  | 'methodological_limitation'
  | 'missing_information'
  | 'stale_data'
  | 'unverified_classification'
  | 'conflicting_information';

export interface ResearchAuditFinding {
  findingId: string;
  category: AuditFindingCategory;
  severity: 'error' | 'warning' | 'info';
  level: 'universe' | 'strategy' | 'share_class' | 'history' | 'field' | 'benchmark' | 'fx';
  code: string;
  title: string;
  affectedEntity: string;
  affectedField: string;
  description: string;
  reason: string;
  financialConsequence: string;
  suggestedResolution: string;
  detectionDate: string;
  resolutionStatus: 'open' | 'acknowledged' | 'resolved';
  targetStrategyId?: string;
  targetShareClassId?: string;
}

export interface ResearchAuditSummary {
  totalFindings: number; // Strictly equals criticalErrors + warnings + informationalNotices
  criticalErrors: number;
  warnings: number;
  informationalNotices: number;
  // Overlapping secondary classification counts (must NOT be summed into totalFindings)
  methodologicalLimitations: number;
  missingInformation: number;
  staleData: number;
  unverifiedClassifications: number;
  conflictingInformation: number;
  overlappingNote?: string;
}

export interface ResearchDateSummary {
  researchAsOfDate: string | null;
  dataRetrievalTimestamp: string | null;
  latestNavDate: string | null;
  latestBenchmarkDate: string | null;
  latestFxDate: string | null;
  latestDocumentPublicationDate: string | null;
  latestDocumentReportingPeriod: string | null;
  lastAnalystVerificationDate: string | null;
  lastSuccessfulSyncDate: string | null;
}

// =========================================================================
// PHASE 2 — BENCHMARKS, FINANCIAL METRICS & QUANTITATIVE SCREENING ENGINE
// =========================================================================

export type BenchmarkType =
  | 'official_total_return'
  | 'net_total_return'
  | 'gross_total_return'
  | 'price_return'
  | 'custom_documented'
  | 'peer_group'
  | 'fund_proxy';

export interface BenchmarkRecord {
  benchmarkId: string;
  name: string;
  identifier: string;
  provider: string;
  currency: ResearchCurrency;
  returnType: BenchmarkType;
  isProxy: boolean;
  proxyDisclosure?: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  startDate?: string;
  endDate?: string;
  sourceUrl?: string;
  licensingNote?: string;
  methodologicalNotes?: string;
  verificationStatus: EvidenceClassification;
  observations: Array<{ date: string; value: number }>;
  createdAt: string;
}

export type ReturnFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly';

export interface DrawdownStats {
  maxDrawdownPct: number | null; // signed negative, e.g. -25.0
  maxDrawdownMagnitudePct: number | null; // positive magnitude, e.g. 25.0
  currentDrawdownPct: number | null;
  avgDrawdownPct: number | null;
  peakDate: string | null;
  peakValue: number | null;
  troughDate: string | null;
  troughValue: number | null;
  recoveryDate: string | null;
  maxRecoveryDays: number | null;
  timeUnderwaterDays: number | null;
  isUnrecovered: boolean;
}

export interface FxConversionDiagnostics {
  nativeCurrency: ResearchCurrency;
  reportingCurrency: ResearchCurrency;
  pairLabel: string;
  requiredDatesCount: number;
  convertedDatesCount: number;
  missingDatesCount: number;
  carriedForwardCount: number;
  oldestCarriedForwardAgeDays: number | null;
  earliestFxDate: string | null;
  latestFxDate: string | null;
  coveragePct: number | null;
  maxFxAgeDaysUsed: number;
  // Return decomposition over matched start->end window (percent):
  domesticTotalReturnPct: number | null;
  fxTotalReturnPct: number | null;
  interactionReturnPct: number | null;
  reportingTotalReturnPct: number | null;
}

export interface ResearchCalculationContext {
  asOfDate: string;
  executedAt: string;
  reportingCurrency: ResearchCurrency;
  frequency: ReturnFrequency;
  benchmarkId: string | null;
  benchmarkType: BenchmarkType | null;
  riskFreeRatePct: number | null;
  riskFreeRateSource?: string;
  maxFxAgeDays: number;
  engineVersion: string;
  methodologyVersion: number;
  pointInTimeVerified: boolean;
  retrospectiveDisclosures: string[];
}

export interface StrategyFinancialMetrics {
  strategyId: string;
  shareClassId: string | null;
  shareClassName: string | null;
  currency: ResearchCurrency | null;
  reportingCurrency: ResearchCurrency;
  fxApplied: boolean;
  fxStatus: 'native' | 'converted_historical' | 'unavailable_missing_fx' | 'unavailable_stale_fx';
  fxNote?: string;
  fxDiagnostics?: FxConversionDiagnostics;
  // Preserved domestic-currency snapshot when reporting-currency FX is unavailable
  nativeCumulativeReturnPct?: number | null;
  nativeReturn1Y?: number | null;
  nativeCagr3Y?: number | null;
  nativeCagr5Y?: number | null;
  nativeAnnualisedVolatilityPct?: number | null;
  nativeMaxDrawdownPct?: number | null;
  isPriceOnlyNav: boolean;
  observationCount: number;
  startDate: string | null;
  endDate: string | null;
  elapsedYears: number | null;
  frequency: ReturnFrequency;
  // Returns (%)
  return1M: number | null;
  return3M: number | null;
  return6M: number | null;
  returnYtd: number | null;
  return1Y: number | null;
  cagr3Y: number | null;
  cagr5Y: number | null;
  cagr10Y: number | null;
  cagrSinceInception: number | null;
  cumulativeReturnPct: number | null;
  calendarYearReturns: Record<string, number>;
  // Rolling returns (%)
  rolling1YWindows: number;
  rolling3YWindows: number;
  rolling5YWindows: number;
  bestRolling1Y: number | null;
  worstRolling1Y: number | null;
  medianRolling1Y: number | null;
  pctPositiveMonths: number | null;
  pctPositiveYears: number | null;
  // Risk (%)
  annualisedVolatilityPct: number | null;
  downsideDeviationPct: number | null;
  semiVariance: number | null;
  drawdown: DrawdownStats;
  var95Pct: number | null;
  var99Pct: number | null;
  cvar95Pct: number | null;
  cvar99Pct: number | null;
  skewness: number | null;
  excessKurtosis: number | null;
  worstMonthPct: number | null;
  worstQuarterPct: number | null;
  worstCalendarYearPct: number | null;
  // Benchmark-relative
  benchmarkId: string | null;
  pairedObservationCount: number;
  beta: number | null;
  correlation: number | null;
  trackingErrorPct: number | null;
  informationRatio: number | null;
  jensensAlphaPct: number | null;
  avgExcessReturnPct: number | null;
  benchmarkOutperfFreqPct: number | null;
  upsideCapturePct: number | null;
  downsideCapturePct: number | null;
  captureSpreadPct: number | null;
  // Risk-adjusted
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  calmarRatio: number | null;
  treynorRatio: number | null;
  mSquaredPct: number | null;
  omegaRatio: number | null;
  riskFreeRatePctUsed: number | null;
  // Reasons for unavailable key metrics
  unavailableReasons: Record<string, string>;
}

export type ScreeningOperator =
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'eq'
  | 'neq'
  | 'between'
  | 'outside'
  | 'is_available'
  | 'is_missing'
  | 'is_verified'
  | 'is_not_verified'
  | 'in_categories'
  | 'not_in_categories'
  | 'above_peer_median'
  | 'below_peer_median'
  | 'top_percentile'
  | 'bottom_percentile'
  | 'above_benchmark'
  | 'below_benchmark';

export type ScreeningMetricId =
  | 'assetClass'
  | 'category'
  | 'activePassive'
  | 'legalStructure'
  | 'domicile'
  | 'shareClassCurrency'
  | 'hedgingStatus'
  | 'distributionPolicy'
  | 'planType'
  | 'fundStatus'
  | 'accessibilityStatus'
  | 'totalAum'
  | 'fundAgeYears'
  | 'elapsedHistoryYears'
  | 'ongoingChargesPct'
  | 'terPct'
  | 'navObservationCount'
  | 'completenessPct'
  | 'hasFactsheet'
  | 'hasBenchmark'
  | 'return1Y'
  | 'cagr3Y'
  | 'cagr5Y'
  | 'cagr10Y'
  | 'cagrSinceInception'
  | 'pctPositiveMonths'
  | 'pctPositiveYears'
  | 'benchmarkOutperfFreqPct'
  | 'annualisedVolatilityPct'
  | 'downsideDeviationPct'
  | 'maxDrawdownPct'
  | 'maxDrawdownMagnitudePct'
  | 'currentDrawdownPct'
  | 'maxRecoveryDays'
  | 'timeUnderwaterDays'
  | 'var95Pct'
  | 'cvar95Pct'
  | 'sharpeRatio'
  | 'sortinoRatio'
  | 'informationRatio'
  | 'calmarRatio'
  | 'treynorRatio'
  | 'mSquaredPct'
  | 'omegaRatio'
  | 'trackingErrorPct'
  | 'beta'
  | 'downsideCapturePct'
  | 'upsideCapturePct'
  | 'jensensAlphaPct';

export type MissingDataPolicy = 'insufficient_data' | 'exclude' | 'ignore_pass' | 'pending_review';

export type FunnelStageKey =
  | 'eligibility'
  | 'history_coverage'
  | 'cost'
  | 'performance'
  | 'risk'
  | 'other';

export interface ScreeningCriterion {
  criterionId: string;
  label: string;
  metric: ScreeningMetricId;
  operator: ScreeningOperator;
  value?: number | string;
  upperValue?: number;
  categories?: string[];
  stage: FunnelStageKey;
  periodLabel?: string;
  mandatory: boolean;
  enabled: boolean;
  missingPolicy: MissingDataPolicy;
  rationale: string;
  isAnalystAssumption?: boolean;
}

export interface ScreeningLogicGroup {
  groupId: string;
  logic: 'AND' | 'OR';
  criteria: ScreeningCriterion[];
  nestedGroups?: ScreeningLogicGroup[];
}

export interface ScreeningMethodology {
  methodologyId: string;
  name: string;
  description: string;
  linkedMandateId?: string;
  researchQuestion?: string;
  rootGroup: ScreeningLogicGroup;
  reportingCurrency: ResearchCurrency;
  benchmarkId?: string;
  riskFreeRatePct: number | null;
  riskFreeRateSource?: string;
  frequency: ReturnFrequency;
  version: number;
  analyst: string;
  assumptions: string[];
  limitations: string[];
  isTemplate?: boolean;
  modifiedFromTemplate?: boolean;
  mandatoryOverrideJustification?: string;
  createdAt: string;
  updatedAt: string;
}

export type ScreeningOutcomeStatus =
  | 'passed'
  | 'excluded'
  | 'insufficient_data'
  | 'pending_review';

export type ScreeningSupplementFlag =
  | 'stale_data'
  | 'missing_evidence'
  | 'conflicting_info'
  | 'proxy_benchmark'
  | 'short_history'
  | 'incomplete_fx'
  | 'small_peer_sample';

export interface RuleEvaluationResult {
  criterionId: string;
  label: string;
  metric: ScreeningMetricId;
  operator: ScreeningOperator;
  thresholdText: string;
  observedValue: number | string | null;
  observedText: string;
  outcome: 'pass' | 'fail' | 'missing' | 'skipped';
  difference?: number | null;
  mandatory: boolean;
  explanation: string;
}

export interface StrategyScreeningResult {
  strategyId: string;
  officialName: string;
  managementCompany: string;
  category: string;
  activePassive: string;
  selectedShareClassId: string | null;
  selectedShareClassName: string | null;
  currency: ResearchCurrency | null;
  totalAum: number | null;
  ongoingChargesPct: number | null;
  fundAgeYears: number | null;
  completenessPct: number;
  outcome: ScreeningOutcomeStatus;
  firstFailureRuleId: string | null;
  passedRuleIds: string[];
  failedRuleIds: string[];
  missingRuleIds: string[];
  ruleEvaluations: RuleEvaluationResult[];
  flags: ScreeningSupplementFlag[];
  metrics: StrategyFinancialMetrics;
  lastObservationDate: string | null;
  // Phase 2.5 Section 4.1 dual-view reconciliation
  sequentialStopStage?: FunnelStageKey | null;
  sequentialOutcome?: ScreeningOutcomeStatus;
  reconciliationNote?: string | null;
}

export interface FunnelStage {
  stageKey: string;
  label: string;
  entering: number;
  passing: number;
  excluded: number;
  insufficientData: number;
  pendingReview: number;
  remaining: number;
  stagePassPct: number | null;
  cumulativeRetentionPct: number | null;
  appliedRuleLabels: string[];
}

export interface AnalystOverride {
  overrideId: string;
  strategyId: string;
  originalOutcome: ScreeningOutcomeStatus;
  failedOrMissingRuleIds: string[];
  overrideDecision: 'include_shortlist' | 'exclude_shortlist' | 'request_review';
  justification: string;
  supportingEvidence: string;
  analyst: string;
  createdAt: string;
}

export interface ScreeningRunSnapshot {
  runId: string;
  methodologyId: string;
  methodologyName: string;
  methodologyVersion: number;
  mandateId?: string;
  asOfDate: string;
  executedAt: string;
  engineVersion: string;
  reportingCurrency: ResearchCurrency;
  benchmarkId?: string | null;
  riskFreeRatePct: number | null;
  riskFreeRateSource?: string;
  frequency: ReturnFrequency;
  methodologyCopy: ScreeningMethodology;
  universeCount: number;
  shareClassCount: number;
  passedCount: number;
  excludedCount: number;
  insufficientDataCount: number;
  pendingReviewCount: number;
  passRatePct: number | null;
  avgCompletenessPct: number | null;
  benchmarkCoverageCount: number;
  fxCoverageCount: number;
  funnel: FunnelStage[];
  results: StrategyScreeningResult[];
  overrides: AnalystOverride[];
  auditSummary: ResearchAuditSummary;
  displayTitle?: string;
  isLegacyPreV25?: boolean;
  modifiedFromTemplate?: boolean;
  accessibilityBypassed?: boolean;
  calculationContext?: ResearchCalculationContext;
  note?: string;
  // Phase 2.5 Section 4.1/4.2/4.3 extensions
  sequentialSummary?: {
    passedCount: number;
    excludedCount: number;
    insufficientDataCount: number;
    pendingReviewCount: number;
  };
  overrideMetadata?: {
    isOverride: boolean;
    overriddenRuleIds: string[];
    overriddenRuleLabels: string[];
    justification: string;
    effectiveDate: string;
    mandateCompliant: boolean;
  };
  datasetVersion?: number;
  publicationVersion?: string;
}

export interface ResearchShortlistItem {
  strategyId: string;
  shareClassId?: string;
  addedAt: string;
  originalOutcome: ScreeningOutcomeStatus;
  inclusionRationale: string;
  outstandingQuestions: string;
  missingDocuments: string;
  evidenceRequirements: string;
  analystObservations: string;
  nextReviewDate?: string;
  override?: AnalystOverride;
}

export interface ResearchShortlist {
  shortlistId: string;
  name: string;
  mandateId?: string;
  runId?: string;
  methodologyName?: string;
  methodologyVersion?: number;
  asOfDate: string;
  items: ResearchShortlistItem[];
  snapshots: Array<{
    snapshotId: string;
    label: string;
    createdAt: string;
    frozenItems: ResearchShortlistItem[];
  }>;
  createdAt: string;
  updatedAt: string;
}

export type ShowcaseProjectStatus =
  | 'Research in Preparation'
  | 'Data Collection'
  | 'Quantitative Screening'
  | 'Qualitative Research'
  | 'Under Review'
  | 'Published'
  | 'Archived';

export interface PublicationPackage {
  packageId: string;
  schemaVersion: string;
  title: string;
  subtitle: string;
  author: string;
  status: ShowcaseProjectStatus;
  publishedAt: string;
  researchAsOfDate: string;
  disclaimer: string;
  mandateSummary: {
    name: string;
    objective: string;
    researchQuestion: string;
    reportingCurrency: ResearchCurrency;
    horizon: string;
    accessibilityRule: string;
  };
  methodologySummary?: {
    name: string;
    version: number;
    description: string;
    assumptions: string[];
    limitations: string[];
  };
  dataSources: Array<{ name: string; scope: string; limitations: string }>;
  universeCount: number;
  shareClassCount: number;
  strategies: Array<{
    strategyId: string;
    officialName: string;
    managementCompany: string;
    category: string;
    accessibilityStatus: AccessibilityStatus;
    verificationStatus: EvidenceClassification;
    sourceProvider: string;
  }>;
  latestRunSummary?: {
    runId: string;
    executedAt: string;
    passedCount: number;
    excludedCount: number;
    insufficientDataCount: number;
    pendingReviewCount: number;
  };
  shortlistCount: number;
  limitations: string[];
}

// =========================================================================
// PHASE 3 — EVIDENCE, HOLDINGS, ATTRIBUTION, SCORING, INSIGHTS & FINDINGS
// =========================================================================

export type EvidenceChecklistStatus =
  | 'available'
  | 'missing'
  | 'under_review'
  | 'verified'
  | 'conflicting'
  | 'stale'
  | 'not_applicable';

export interface EvidenceItemState {
  status: EvidenceChecklistStatus;
  sourceUrl?: string;
  asOfDate?: string;
  notes?: string;
  updatedAt: string;
}

export interface EvidenceChecklistItem {
  key: string;
  label: string;
  group: 'Identity & Structure' | 'Access & Mandate' | 'Fees & Terms' | 'Historical Series' | 'Portfolio & Docs';
  requiredForReadiness: boolean;
  status: EvidenceChecklistStatus;
  sourceUrl?: string;
  asOfDate?: string;
  detail?: string;
}

export interface ResearchCandidateLead {
  leadId: string;
  candidateName: string;
  expectedProvider: string;
  expectedStructure: string;
  expectedFocus: string;
  verificationStatus: 'unverified_lead' | 'under_verification' | 'verified_added' | 'rejected_ineligible';
  mandateFitNote?: string;
  officialUrl?: string;
  notes?: string;
  isBroadRegionalMandate?: boolean;
  linkedStrategyId?: string;
  updatedAt: string;
}

export interface HoldingPosition {
  securityName: string;
  identifier?: string; // ISIN / ticker / CUSIP (preferred for overlap matching)
  weightPct: number; // Percentage weight, e.g. 8.5 for 8.5%
  sector?: string;
  industry?: string;
  geography?: string;
  marketCapBucket?: 'Large Cap' | 'Mid Cap' | 'Small Cap' | 'Cash' | 'Other';
  assetType?: 'Equity' | 'Cash' | 'Derivative' | 'Fixed Income' | 'Other';
  currency?: string;
}

export interface PortfolioHoldingsSnapshot {
  snapshotId: string;
  strategyId: string;
  disclosureDate: string; // YYYY-MM-DD (portfolio as-of date)
  publicationDate: string; // YYYY-MM-DD (must be <= research asOfDate for PIT!)
  sourceProvider: string;
  sourceUrl?: string;
  documentId?: string;
  isCompletePortfolio: boolean;
  disclosedCoveragePct: number; // Sum of disclosed weights (0..100)
  cashWeightPct?: number | null;
  portfolioTurnoverPct?: number | null;
  portfolioPe?: number | null;
  portfolioPb?: number | null;
  dividendYieldPct?: number | null;
  roePct?: number | null;
  earningsGrowthPct?: number | null;
  weightedAvgMktCap?: number | null;
  holdings: HoldingPosition[];
  sectorWeights?: Record<string, number>;
}

export interface BrinsonSegmentInput {
  segment: string;
  portfolioWeight: number; // decimal weight (0..1), beginning-of-period
  benchmarkWeight: number; // decimal weight (0..1), beginning-of-period
  portfolioReturn: number; // decimal return (e.g. 0.05 for +5%)
  benchmarkReturn: number; // decimal return
}

export interface ResearchScorePillar {
  pillarId: string;
  label: string;
  weightPct: number; // Sum across pillars = 100
  metrics: Array<{
    metricKey: string;
    label: string;
    direction: 'higher_better' | 'lower_better';
    enabled: boolean;
    disabledReason?: string;
    weightWithinPillarPct: number;
  }>;
  mandatory?: boolean;
}

export interface ResearchScoreModel {
  modelId: string;
  name: string;
  appliesTo: 'Active' | 'Passive';
  version: number;
  minPeerSample: number;
  mode: 'strict' | 'provisional';
  pillars: ResearchScorePillar[];
  disclaimers: string[];
}

export type AnalystDisposition =
  | 'progress_to_qualitative'
  | 'additional_evidence_required'
  | 'retain_for_monitoring'
  | 'lower_priority'
  | 'excluded_from_mandate'
  | 'accessibility_verification_required';

export interface AnalystFindingRecord {
  strategyId: string;
  disposition: AnalystDisposition;
  researchRationale: string;
  quantitativeStrengths: string;
  quantitativeWeaknesses: string;
  costConsiderations: string;
  marketExposure: string;
  downsideConsiderations: string;
  benchmarkRelativeFindings: string;
  concentrationNotes: string;
  currencyConsiderations: string;
  keyUncertainties: string;
  missingDocuments: string;
  preliminaryView: string;
  requiredQualitativeInvestigation: string;
  approvedByAnalyst: boolean;
  updatedAt: string;
}

export interface AnalystCommentRecord {
  commentId: string;
  linkedEntityType: 'strategy' | 'comparison' | 'metric' | 'chart' | 'document' | 'snapshot';
  linkedEntityId: string;
  author: string;
  whatStandsOut: string;
  whyItMatters: string;
  possibleExplanations: string;
  supportingEvidence: string;
  contradictingEvidence: string;
  unavailableInfo: string;
  whatWouldChangeView: string;
  managerQuestions: string;
  createdAt: string;
  updatedAt: string;
}

export interface DueDiligenceQuestion {
  questionId: string;
  strategyId: string;
  category: 'Performance' | 'Downside Protection' | 'Portfolio Concentration' | 'Costs' | 'Process' | 'Management' | 'Accessibility' | 'Data Quality';
  question: string;
  triggeringEvidence: string;
  reasonForAsking: string;
  priority: 'High' | 'Medium' | 'Low';
  requiredDocument: string;
  answerStatus: 'Open' | 'Requested' | 'Partially Answered' | 'Answered';
  analystNote?: string;
}

export interface StressPeriodWindow {
  id: string;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description: string;
  verificationNote: string;
}

export interface ResearchProjectMetadata {
  title: string;
  subtitle: string;
  author: string;
  researchType: string;
  reportingCurrency: ResearchCurrency;
  geography: string;
  assetClass: string;
  horizon: string;
  targetInvestor: string;
  primaryQuestion: string;
  secondaryQuestions: string[];
  independenceDisclaimer: string;
}

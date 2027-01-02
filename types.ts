export type WorkspaceMode = 'personal' | 'research';

export type Page =
  | 'homepage'
  | 'dashboard'
  | 'watchlist'
  | 'inflation'
  | 'investments'
  | 'ai'
  | 'tools'
  | 'account'
  | 'kyc'
  | 'realityCheck'
  | 'trajectory3d'
  | 'dataQuality'
  | 'researchOverview'
  | 'researchShowcase'
  | 'fundUniverse'
  | 'fundDetail'
  | 'quantitativeScreener'
  | 'screeningResults'
  | 'researchShortlist'
  | 'sensitivityAnalysis'
  | 'researchMandates'
  | 'researchCollections'
  | 'researchDocuments'
  | 'researchDataQuality'
  | 'researchMethodology'
  | 'researchSettings'
  | 'fundComparison'
  | 'researchEvidence'
  | 'researchFindings'
  | 'researchReport';

export type SupportedCurrency = 'INR' | 'USD';

export type ThemePreference = 'light' | 'dark' | 'system';

export type DateRangePreset = '1M' | '3M' | '6M' | '1Y' | '5Y' | 'All' | 'Custom';

export interface DateRangeFilter {
  preset: DateRangePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export interface VerifiedPricePoint {
  symbol: string;
  date: string; // YYYY-MM-DD
  closePrice: number;
  currency: SupportedCurrency;
  source: string;
  importedAt: string;
}

export interface ImportedInflationRate {
  category: string;
  yoyRatePct: number;
  source: string;
  observationDate: string;
}

export type WatchlistAssetKind = 'Equity/ETF' | 'Mutual Fund' | 'Index' | 'Commodity' | 'Other';

export interface WatchlistItem {
  id: string;
  name: string;
  symbol: string;
  assetKind: WatchlistAssetKind;
  schemeCode?: string; // AMFI scheme code for Mutual Funds
  currentPrice: number | null;
  targetPrice: number | null;
  currency: SupportedCurrency;
  priceSource: 'Manual Entry' | 'Alpha Vantage' | 'AMFI Mutual Fund API' | 'Unverified';
  lastUpdated: string | null;
  notes?: string;
}

export type KycVerificationStatus = 'not_started' | 'in_progress' | 'verified_ready';
export type KycRiskTier = 'Conservative' | 'Moderate' | 'Moderately Aggressive' | 'Aggressive';

export interface KycProfile {
  status: KycVerificationStatus;
  panMasked?: string; // e.g. ABCDE****F (raw PAN never persisted)
  residencyCity: 'Delhi' | 'Mumbai' | 'Bangalore' | 'Kolkata' | 'Other';
  annualIncomeBracket: '<5L' | '5L-15L' | '15L-30L' | '30L+';
  horizonYears: number;
  drawdownTolerance: 'Low' | 'Moderate' | 'High';
  riskScore: number; // 0-100 deterministic score
  riskTier: KycRiskTier;
  acknowledgedDisclosures: boolean;
  linkedFormId?: string;
  linkedFormUrl?: string;
  updatedAt: string;
}

export type ProviderConnectionStatus =
  | 'connected'
  | 'not_configured'
  | 'rate_limited'
  | 'error'
  | 'static_proxy'
  | 'user_imported';

export interface DataProviderRecord {
  id: string;
  provider: string;
  endpointOrSource: string;
  authRequirements: string;
  dataCoverage: string;
  dataFrequency: string;
  lastSuccessfulSync: string | null;
  status: ProviderConnectionStatus;
  instrumentsAvailable: number;
  historicalCoverage: string;
  missingObservations: number;
  staleRecords: number;
  failedApiCalls: number;
  lastError: string | null;
  rateLimitStatus: string;
  licensingLimitations: string;
  dataQualityLimitations: string;
  fallbackMechanism: string;
  costTier: string;
  warnings: string[];
}

export interface VerifiedMarketState {
  fxUsdToInr: number | null;
  fxObservationDate: string | null;
  fxSource: string;
  fxLastSynced: string | null;
  fxError: string | null;
  officialIndiaCpi: number | null;
  officialCpiYear: string | null;
  officialCpiSource: string;
  officialCpiLastSynced: string | null;
  officialCpiError: string | null;
}

export enum ExpenseCategory {
  HOUSING = 'Housing',
  FOOD = 'Food',
  TRANSPORTATION = 'Transportation',
  HEALTHCARE = 'Healthcare',
  ENTERTAINMENT = 'Entertainment',
  SHOPPING = 'Shopping',
  EDUCATION = 'Education',
  BILLS_UTILITIES = 'Bills/Utilities',
  OTHER = 'Other',
  FOOD_GROCERIES = 'Food & Groceries',
  RENT_HOUSING = 'Rent/Housing',
  TRAVEL = 'Travel',
  EATING_OUT = 'Eating Out',
  HEALTH_WELLNESS = 'Health & Wellness',
}

export enum TruflationCategory {
  FOOD_BEVERAGES = 'Food & Beverages',
  DAIRY = 'Food → Dairy',
  MEATS = 'Food → Meats, Poultry, Fish',
  FRUITS_VEGETABLES = 'Food → Fruits & Vegetables',
  ALCOHOLIC_BEVERAGES = 'Food → Alcoholic Beverages',
  FOOD_AWAY_FROM_HOME = 'Food Away From Home / Restaurants',
  HOUSING = 'Housing',
  RENT = 'Housing → Actual rent',
  UTILITIES = 'Housing → Utilities',
  TRANSPORT = 'Transport',
  VEHICLE_PURCHASES = 'Transport → New & Used Motor Vehicles',
  FUELS_LUBRICANTS = 'Transport → Fuels/Lubricants',
  PUBLIC_TRANSPORT = 'Transport → Public Transportation',
  CLOTHING_FOOTWEAR = 'Clothing & Footwear',
  HEALTH = 'Health',
  EDUCATION = 'Education',
  COMMUNICATION = 'Communication',
  RECREATION = 'Recreation / Entertainment',
  MISCELLANEOUS = 'Miscellaneous',
}

export interface Expense {
  id: string;
  date: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
}

export interface Investment {
  id: string;
  name: string;
  type: string;
  symbol?: string; // e.g., 'RELIANCE.BSE' or 'AMFI:120503'
  quantity: number;
  purchasePrice: number; // Price per unit
  currentPrice: number; // Price per unit
  purchaseDate: string;
  lastRefreshed?: string; // ISO string timestamp
  priceSource?:
    | 'Manual Entry'
    | 'Alpha Vantage'
    | 'AMFI Mutual Fund API'
    | 'CSV Import'
    | 'Demo Sandbox';
}

export interface PriceHistory {
  [itemName: string]: {
    [date: string]: number;
  };
}

export interface CategoryInflation {
  category: ExpenseCategory;
  inflation: number;
  totalSpend: number;
  source:
    | 'User CSV Import'
    | 'World Bank Official CPI'
    | 'Static Proxy (Unverified)'
    | 'Truflation'
    | 'MoSPI Fallback'
    | 'Parent Fallback';
}

export interface PersonalFinanceData {
  totalExpenses: number;
  personalInflation: number;
  nationalAverageInflation: number | null;
  nationalInflationSource: string;
  cityAverageInflation: number | null;
  categoryInflation: CategoryInflation[];
  totalInvestmentValue: number;
  totalInvestmentPurchaseValue: number;
  totalInvestmentGain: number;
  investmentCAGR: number;
  hasShortHoldingPeriodCAGR: boolean;
  portfolioAllocation: { type: string; value: number }[];
  income: number; // Represents pre-tax income
  postTaxIncome: number;
  monthlySpendingPercentage: number;
  netWorth: number;
  savingsRate: number;
  projections: {
    maintain: number;
    nextMonth: number;
    improve: number;
  };
  emergencyFund: {
    threeMonthTarget: number;
    sixMonthTarget: number;
  };
}

export interface AiExpenseSuggestion {
  suggestion: string;
  category: string;
  rationale?: string;
  priority: number;
}

export interface AiPortfolioSuggestion {
  area: string;
  suggestion: string;
  reasoning: string;
  risk_level: 'Low' | 'Medium' | 'High';
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export type AiMode = 'quick' | 'deep' | 'grounded' | 'expense' | 'portfolio';

export interface Referral {
  id: string;
  referredUserName: string;
  status: 'Pending' | 'Completed';
  reward: string;
  date: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
  subscription: 'free' | 'premium';
  referralCode: string;
  referrals: Referral[];
  incomeTaxRate: number;
  monthlyIncome?: number;
  city?: 'Delhi' | 'Mumbai' | 'Bangalore' | 'Kolkata' | 'Other';
  kycProfile?: KycProfile;
}

export interface AmfiSchemeSearchItem {
  schemeCode: number;
  schemeName: string;
}

export interface AmfiNavSeriesResult {
  schemeCode: string;
  schemeName: string;
  fundHouse: string;
  schemeCategory: string;
  latestNav: number;
  latestDate: string; // YYYY-MM-DD
  points: VerifiedPricePoint[];
}

export interface CpiHistoryPoint {
  year: string;
  rate: number;
}

export type FxHistoryRange = '1Y' | '3Y' | '5Y';

export interface FxHistoryPoint {
  date: string; // YYYY-MM-DD
  rate: number; // INR per 1 USD
}

export interface AuditLogEntry {
  timestamp: string;
  page: string;
  action: string;
  details: Record<string, unknown>;
}
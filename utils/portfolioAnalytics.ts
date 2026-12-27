import { z } from 'zod';
import type {
  Expense,
  ImportedInflationRate,
  Investment,
  KycRiskTier,
  User,
  VerifiedPricePoint,
  WatchlistItem,
} from '../types';
import { ExpenseCategory } from '../types';

export type AllocationBucketKey = 'growth' | 'diversified' | 'defensive';

export interface BucketAllocation {
  key: AllocationBucketKey;
  label: string;
  valueInr: number;
  actualPct: number;
}

export interface PortfolioRiskMetrics {
  totalValueInr: number;
  buckets: BucketAllocation[];
  riskScore: number; // 1.0 - 10.0 weighted volatility heuristic
  derivedRiskCategory: KycRiskTier;
  hhiScore: number; // 0 - 10000 Herfindahl-Hirschman Index
  concentrationLabel: 'Diversified' | 'Moderate' | 'Concentrated';
  topHoldingName: string | null;
  topHoldingSharePct: number;
  overweightHoldings: Array<{ name: string; sharePct: number; valueInr: number }>;
  unquotedCount: number;
}

export interface RebalanceBucketAction {
  key: AllocationBucketKey;
  label: string;
  actualPct: number;
  targetPct: number;
  driftPct: number; // actual - target
  actualValueInr: number;
  targetValueInr: number;
  deltaInr: number; // target - actual (+ Buy / - Trim)
  action: 'Buy' | 'Trim' | 'Hold';
}

export interface RebalancingPlan {
  targetRiskTier: KycRiskTier;
  totalValueInr: number;
  maxAbsDriftPct: number;
  isBalanced: boolean;
  actions: RebalanceBucketAction[];
}

export interface SipGoalInput {
  targetCorpusToday: number;
  years: number;
  expectedAnnualReturnPct: number;
  inflationPct: number;
  existingSavings: number;
}

export interface SipGoalResult {
  inflationAdjustedTarget: number;
  futureValueOfExisting: number;
  remainingGap: number;
  requiredMonthlySip: number;
  totalSipContributions: number;
  alreadyFunded: boolean;
}

export interface PostTaxRealReturnInput {
  nominalReturnPct: number;
  taxRatePct: number;
  inflationPct: number;
}

export interface PostTaxRealReturnResult {
  nominalReturnPct: number;
  postTaxNominalPct: number;
  taxDragPct: number;
  realReturnPct: number;
  preTaxRealReturnPct: number;
}

export const RISK_TIER_TARGETS: Record<KycRiskTier, Record<AllocationBucketKey, number>> = {
  Conservative: { growth: 20, diversified: 25, defensive: 55 },
  Moderate: { growth: 40, diversified: 30, defensive: 30 },
  'Moderately Aggressive': { growth: 55, diversified: 30, defensive: 15 },
  Aggressive: { growth: 70, diversified: 20, defensive: 10 },
};

const BUCKET_LABELS: Record<AllocationBucketKey, string> = {
  growth: 'High Volatility (Stocks, Crypto, Direct Equity)',
  diversified: 'Medium Volatility (Mutual Funds, ETFs, Index)',
  defensive: 'Defensive (Bonds, FD, Gold, Cash)',
};

export function classifyHoldingBucket(type: string): AllocationBucketKey {
  const lower = type.toLowerCase();
  if (lower.includes('stock') || lower.includes('crypto') || lower.includes('equity')) {
    return 'growth';
  }
  if (lower.includes('mutual') || lower.includes('etf') || lower.includes('index')) {
    return 'diversified';
  }
  return 'defensive';
}

export function computePortfolioRiskMetrics(
  investments: Investment[],
  overweightThresholdPct = 25
): PortfolioRiskMetrics {
  const bucketTotals: Record<AllocationBucketKey, number> = {
    growth: 0,
    diversified: 0,
    defensive: 0,
  };

  let unquotedCount = 0;
  const holdingValues: Array<{ name: string; valueInr: number }> = [];

  for (const inv of investments) {
    const val = Math.max(0, inv.quantity) * Math.max(0, inv.currentPrice);
    const bucket = classifyHoldingBucket(inv.type);
    bucketTotals[bucket] += val;
    if (!inv.symbol || !inv.symbol.trim()) {
      unquotedCount++;
    }
    if (val > 0) {
      holdingValues.push({ name: inv.name, valueInr: val });
    }
  }

  const totalValueInr = bucketTotals.growth + bucketTotals.diversified + bucketTotals.defensive;
  const buckets: BucketAllocation[] = (['growth', 'diversified', 'defensive'] as AllocationBucketKey[]).map(
    (key) => ({
      key,
      label: BUCKET_LABELS[key],
      valueInr: bucketTotals[key],
      actualPct: totalValueInr > 0 ? (bucketTotals[key] / totalValueInr) * 100 : 0,
    })
  );

  if (totalValueInr <= 0) {
    return {
      totalValueInr: 0,
      buckets,
      riskScore: 0,
      derivedRiskCategory: 'Moderate',
      hhiScore: 0,
      concentrationLabel: 'Diversified',
      topHoldingName: null,
      topHoldingSharePct: 0,
      overweightHoldings: [],
      unquotedCount,
    };
  }

  const growthPct = buckets[0].actualPct;
  const divPct = buckets[1].actualPct;
  const defPct = buckets[2].actualPct;
  const riskScore = (growthPct * 10 + divPct * 5 + defPct * 1) / 100;

  let derivedRiskCategory: KycRiskTier = 'Moderate';
  if (riskScore > 7) {
    derivedRiskCategory = 'Aggressive';
  } else if (riskScore < 4) {
    derivedRiskCategory = 'Conservative';
  } else if (riskScore > 5.5) {
    derivedRiskCategory = 'Moderately Aggressive';
  }

  // Herfindahl-Hirschman Index across individual holdings (0-10000)
  holdingValues.sort((a, b) => b.valueInr - a.valueInr);
  let hhi = 0;
  const overweightHoldings: Array<{ name: string; sharePct: number; valueInr: number }> = [];
  for (const h of holdingValues) {
    const sharePct = (h.valueInr / totalValueInr) * 100;
    hhi += sharePct * sharePct;
    if (sharePct > overweightThresholdPct && holdingValues.length > 1) {
      overweightHoldings.push({
        name: h.name,
        sharePct: Number(sharePct.toFixed(1)),
        valueInr: h.valueInr,
      });
    }
  }
  const roundedHhi = Math.round(hhi);
  const concentrationLabel: PortfolioRiskMetrics['concentrationLabel'] =
    roundedHhi >= 2500 ? 'Concentrated' : roundedHhi >= 1500 ? 'Moderate' : 'Diversified';

  return {
    totalValueInr,
    buckets,
    riskScore: Number(riskScore.toFixed(2)),
    derivedRiskCategory,
    hhiScore: roundedHhi,
    concentrationLabel,
    topHoldingName: holdingValues[0]?.name || null,
    topHoldingSharePct: Number(((holdingValues[0].valueInr / totalValueInr) * 100).toFixed(1)),
    overweightHoldings,
    unquotedCount,
  };
}

export function computeRebalancingPlan(
  investments: Investment[],
  targetRiskTier: KycRiskTier,
  tolerancePct = 2.0
): RebalancingPlan {
  const metrics = computePortfolioRiskMetrics(investments);
  const targets = RISK_TIER_TARGETS[targetRiskTier];
  const total = metrics.totalValueInr;

  const actions: RebalanceBucketAction[] = metrics.buckets.map((bucket) => {
    const targetPct = targets[bucket.key];
    const targetValueInr = (total * targetPct) / 100;
    const driftPct = bucket.actualPct - targetPct;
    const deltaInr = targetValueInr - bucket.valueInr;

    let action: RebalanceBucketAction['action'] = 'Hold';
    if (total > 0 && Math.abs(driftPct) > tolerancePct) {
      action = deltaInr > 0 ? 'Buy' : 'Trim';
    }

    return {
      key: bucket.key,
      label: bucket.label,
      actualPct: Number(bucket.actualPct.toFixed(1)),
      targetPct,
      driftPct: Number(driftPct.toFixed(1)),
      actualValueInr: bucket.valueInr,
      targetValueInr,
      deltaInr,
      action,
    };
  });

  const maxAbsDriftPct =
    total > 0 ? Math.max(...actions.map((a) => Math.abs(a.driftPct))) : 0;

  return {
    targetRiskTier,
    totalValueInr: total,
    maxAbsDriftPct: Number(maxAbsDriftPct.toFixed(1)),
    isBalanced: total === 0 || maxAbsDriftPct <= tolerancePct,
    actions,
  };
}

export function calculateSipGoalPlan(input: SipGoalInput): SipGoalResult {
  const targetCorpusToday = Number.isFinite(input.targetCorpusToday) ? Math.max(0, input.targetCorpusToday) : 0;
  const years = Number.isFinite(input.years) ? Math.max(0, input.years) : 0;
  const annualReturn = Number.isFinite(input.expectedAnnualReturnPct) ? input.expectedAnnualReturnPct / 100 : 0;
  const inflation = Number.isFinite(input.inflationPct) ? input.inflationPct / 100 : 0;
  const existing = Number.isFinite(input.existingSavings) ? Math.max(0, input.existingSavings) : 0;

  const inflationAdjustedTarget = targetCorpusToday * Math.pow(1 + inflation, years);
  const futureValueOfExisting = existing * Math.pow(1 + annualReturn, years);
  const remainingGap = Math.max(0, inflationAdjustedTarget - futureValueOfExisting);

  if (remainingGap <= 0 || years <= 0) {
    return {
      inflationAdjustedTarget,
      futureValueOfExisting,
      remainingGap,
      requiredMonthlySip: 0,
      totalSipContributions: 0,
      alreadyFunded: futureValueOfExisting >= inflationAdjustedTarget && inflationAdjustedTarget > 0,
    };
  }

  const months = Math.max(1, Math.round(years * 12));
  const monthlyRate = annualReturn / 12;

  let requiredMonthlySip: number;
  if (Math.abs(monthlyRate) < 1e-10) {
    requiredMonthlySip = remainingGap / months;
  } else {
    // End-of-month ordinary annuity FV factor: ((1 + r)^n - 1) / r
    const fvFactor = (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate;
    requiredMonthlySip = fvFactor > 0 ? remainingGap / fvFactor : remainingGap / months;
  }

  return {
    inflationAdjustedTarget,
    futureValueOfExisting,
    remainingGap,
    requiredMonthlySip: Number.isFinite(requiredMonthlySip) ? requiredMonthlySip : 0,
    totalSipContributions: Number.isFinite(requiredMonthlySip) ? requiredMonthlySip * months : 0,
    alreadyFunded: false,
  };
}

export function calculatePostTaxRealReturn(
  input: PostTaxRealReturnInput
): PostTaxRealReturnResult {
  const nominal = Number.isFinite(input.nominalReturnPct) ? input.nominalReturnPct : 0;
  const taxRate = Number.isFinite(input.taxRatePct) ? Math.min(100, Math.max(0, input.taxRatePct)) : 0;
  const inflation = Number.isFinite(input.inflationPct) ? input.inflationPct : 0;

  const postTaxNominalPct = nominal > 0 ? nominal * (1 - taxRate / 100) : nominal;
  const taxDragPct = nominal - postTaxNominalPct;

  const realReturnPct =
    inflation > -100
      ? (((1 + postTaxNominalPct / 100) / (1 + inflation / 100)) - 1) * 100
      : 0;
  const preTaxRealReturnPct =
    inflation > -100 ? (((1 + nominal / 100) / (1 + inflation / 100)) - 1) * 100 : 0;

  return {
    nominalReturnPct: nominal,
    postTaxNominalPct: Number(postTaxNominalPct.toFixed(2)),
    taxDragPct: Number(taxDragPct.toFixed(2)),
    realReturnPct: Number(realReturnPct.toFixed(2)),
    preTaxRealReturnPct: Number(preTaxRealReturnPct.toFixed(2)),
  };
}

export interface WorkspaceBackupPayload {
  schemaVersion: '1.0';
  exportedAt: string;
  application: 'FinSight';
  profile: Omit<User, 'kycProfile'> & {
    kycProfile?: Omit<NonNullable<User['kycProfile']>, 'panMasked'> & { panMasked?: string };
  };
  expenses: Expense[];
  investments: Investment[];
  watchlist: WatchlistItem[];
  investmentCategories: string[];
  budgets: Partial<Record<ExpenseCategory, number>>;
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
}

export function buildWorkspaceBackupJson(params: {
  user: User;
  expenses: Expense[];
  investments: Investment[];
  watchlist: WatchlistItem[];
  investmentCategories: string[];
  budgets: Partial<Record<ExpenseCategory, number>>;
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
  isDemoSandbox: boolean;
}): { ok: boolean; json?: string; error?: string } {
  if (params.isDemoSandbox) {
    return {
      ok: false,
      error: 'Demo Sandbox data cannot be exported as a real workspace backup. Exit Sandbox first.',
    };
  }

  // Strictly exclude any Demo Sandbox tagged rows just in case
  const cleanInvestments = params.investments.filter((i) => i.priceSource !== 'Demo Sandbox');
  const cleanVerifiedPrices = params.verifiedPrices.filter((p) => p.source !== 'Demo Sandbox');

  const payload: WorkspaceBackupPayload = {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    application: 'FinSight',
    profile: params.user,
    expenses: params.expenses,
    investments: cleanInvestments,
    watchlist: params.watchlist,
    investmentCategories: params.investmentCategories,
    budgets: params.budgets,
    verifiedPrices: cleanVerifiedPrices,
    importedInflation: params.importedInflation,
  };

  return { ok: true, json: JSON.stringify(payload, null, 2) };
}

const BackupExpenseSchema = z.object({
  id: z.string().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(1).max(200),
  category: z.nativeEnum(ExpenseCategory),
  amount: z.number().finite().nonnegative().max(1_000_000_000),
});

const BackupInvestmentSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  type: z.string().min(1).max(80),
  symbol: z.string().max(60).optional(),
  quantity: z.number().finite().nonnegative().max(1_000_000_000),
  purchasePrice: z.number().finite().nonnegative().max(1_000_000_000),
  currentPrice: z.number().finite().nonnegative().max(1_000_000_000),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lastRefreshed: z.string().optional(),
  priceSource: z
    .enum(['Manual Entry', 'Alpha Vantage', 'AMFI Mutual Fund API', 'CSV Import', 'Demo Sandbox'])
    .optional(),
});

const BackupWatchlistSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  symbol: z.string().min(1).max(60),
  assetKind: z.enum(['Equity/ETF', 'Mutual Fund', 'Index', 'Commodity', 'Other']),
  schemeCode: z.string().max(20).optional(),
  currentPrice: z.number().finite().nonnegative().nullable(),
  targetPrice: z.number().finite().nonnegative().nullable(),
  currency: z.enum(['INR', 'USD']),
  priceSource: z.enum(['Manual Entry', 'Alpha Vantage', 'AMFI Mutual Fund API', 'Unverified']),
  lastUpdated: z.string().nullable(),
  notes: z.string().max(500).optional(),
});

const BackupVerifiedPriceSchema = z.object({
  symbol: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  closePrice: z.number().finite().positive().max(1_000_000_000),
  currency: z.enum(['INR', 'USD']),
  source: z.string().min(1).max(120),
  importedAt: z.string().min(1),
});

const BackupInflationSchema = z.object({
  category: z.string().min(1).max(120),
  yoyRatePct: z.number().finite().min(-50).max(200),
  source: z.string().min(1).max(120),
  observationDate: z.string().min(1),
});

const BackupEnvelopeSchema = z.object({
  schemaVersion: z.literal('1.0'),
  exportedAt: z.string().min(1),
  application: z.literal('FinSight'),
  profile: z
    .object({
      incomeTaxRate: z.number().finite().min(0).max(100).optional(),
      monthlyIncome: z.number().finite().nonnegative().optional(),
      city: z.enum(['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Other']).optional(),
      kycProfile: z.record(z.unknown()).optional(),
    })
    .passthrough()
    .optional(),
  expenses: z.array(BackupExpenseSchema).max(5000).default([]),
  investments: z.array(BackupInvestmentSchema).max(2000).default([]),
  watchlist: z.array(BackupWatchlistSchema).max(500).default([]),
  investmentCategories: z.array(z.string().min(1).max(60)).max(30).default([]),
  budgets: z.record(z.string(), z.number().finite().nonnegative()).default({}),
  verifiedPrices: z.array(BackupVerifiedPriceSchema).max(20000).default([]),
  importedInflation: z.array(BackupInflationSchema).max(200).default([]),
});

export interface ParsedWorkspaceBackup {
  expenses: Expense[];
  investments: Investment[];
  watchlist: WatchlistItem[];
  investmentCategories: string[];
  budgets: Partial<Record<ExpenseCategory, number>>;
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
  profileOverrides: Pick<Partial<User>, 'incomeTaxRate' | 'monthlyIncome' | 'city'>;
  strippedDemoRows: number;
  strippedRawPan: boolean;
}

export function parseWorkspaceBackupJson(
  rawJson: string
): { ok: true; data: ParsedWorkspaceBackup } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  const result = BackupEnvelopeSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return {
      ok: false,
      error: `Invalid FinSight backup schema: ${firstIssue?.path.join('.') || 'root'} — ${firstIssue?.message || 'validation failed'}.`,
    };
  }

  const env = result.data;
  const cleanInvestments = env.investments.filter((i) => i.priceSource !== 'Demo Sandbox');
  const cleanPrices = env.verifiedPrices.filter((p) => p.source !== 'Demo Sandbox');
  const strippedDemoRows =
    env.investments.length - cleanInvestments.length + (env.verifiedPrices.length - cleanPrices.length);

  // Never restore raw PAN strings from an imported backup file
  const kycRaw = env.profile?.kycProfile;
  const strippedRawPan = Boolean(
    kycRaw &&
      typeof kycRaw === 'object' &&
      ('pan' in kycRaw ||
        (typeof kycRaw.panMasked === 'string' && !/^[A-Z]{5}\*{4}[A-Z]$/.test(kycRaw.panMasked)))
  );

  const validBudgetKeys = new Set<string>(Object.values(ExpenseCategory));
  const cleanBudgets: Partial<Record<ExpenseCategory, number>> = {};
  for (const [k, v] of Object.entries(env.budgets)) {
    if (validBudgetKeys.has(k) && v > 0) {
      cleanBudgets[k as ExpenseCategory] = v;
    }
  }

  const profileOverrides: Pick<Partial<User>, 'incomeTaxRate' | 'monthlyIncome' | 'city'> = {};
  if (typeof env.profile?.incomeTaxRate === 'number') {
    profileOverrides.incomeTaxRate = env.profile.incomeTaxRate;
  }
  if (typeof env.profile?.monthlyIncome === 'number') {
    profileOverrides.monthlyIncome = env.profile.monthlyIncome;
  }
  if (env.profile?.city) {
    profileOverrides.city = env.profile.city;
  }

  return {
    ok: true,
    data: {
      expenses: cleanInvestments.length >= 0 ? (env.expenses as Expense[]) : [],
      investments: cleanInvestments as Investment[],
      watchlist: env.watchlist as WatchlistItem[],
      investmentCategories: Array.from(new Set(env.investmentCategories.map((c) => c.trim()))),
      budgets: cleanBudgets,
      verifiedPrices: cleanPrices as VerifiedPricePoint[],
      importedInflation: env.importedInflation as ImportedInflationRate[],
      profileOverrides,
      strippedDemoRows,
      strippedRawPan,
    },
  };
}

export interface BenchmarkComparisonPoint {
  date: string; // YYYY-MM-DD
  portfolioIndex: number; // Base 100 at shared start date
  benchmarkIndex: number; // Base 100 at shared start date
}

export interface BenchmarkComparisonResult {
  points: BenchmarkComparisonPoint[];
  startDate: string | null;
  endDate: string | null;
  portfolioReturnPct: number;
  benchmarkReturnPct: number;
  relativeAlphaPct: number;
}

/**
 * Aligns strictly observed portfolio history points with observed benchmark NAV
 * points (e.g. AMFI:120716 Nifty 50 Index Fund), normalizing both series to 100
 * on the first overlapping observation date. Never fabricates intermediate points.
 */
export function buildIndexedBenchmarkComparison(
  portfolioPoints: Array<{ date: Date; nominalValue: number }>,
  benchmarkPoints: VerifiedPricePoint[]
): BenchmarkComparisonResult {
  if (portfolioPoints.length < 2 || benchmarkPoints.length < 2) {
    return {
      points: [],
      startDate: null,
      endDate: null,
      portfolioReturnPct: 0,
      benchmarkReturnPct: 0,
      relativeAlphaPct: 0,
    };
  }

  const sortedBench = [...benchmarkPoints]
    .filter((p) => Number.isFinite(p.closePrice) && p.closePrice > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sortedBench.length < 2) {
    return {
      points: [],
      startDate: null,
      endDate: null,
      portfolioReturnPct: 0,
      benchmarkReturnPct: 0,
      relativeAlphaPct: 0,
    };
  }

  const firstBenchDate = sortedBench[0].date;
  const aligned: Array<{ date: string; portfolioValue: number; benchNav: number }> = [];

  for (const pt of portfolioPoints) {
    if (!Number.isFinite(pt.nominalValue) || pt.nominalValue <= 0) continue;
    const iso = pt.date.toISOString().split('T')[0];
    if (iso < firstBenchDate) continue;

    // Exact or latest prior observed trading-day NAV (no forward lookahead)
    let matched: VerifiedPricePoint | null = null;
    for (const bp of sortedBench) {
      if (bp.date <= iso) {
        matched = bp;
      } else {
        break;
      }
    }
    if (matched) {
      aligned.push({ date: iso, portfolioValue: pt.nominalValue, benchNav: matched.closePrice });
    }
  }

  if (aligned.length < 2) {
    return {
      points: [],
      startDate: null,
      endDate: null,
      portfolioReturnPct: 0,
      benchmarkReturnPct: 0,
      relativeAlphaPct: 0,
    };
  }

  const basePort = aligned[0].portfolioValue;
  const baseBench = aligned[0].benchNav;

  const points: BenchmarkComparisonPoint[] = aligned.map((row) => ({
    date: row.date,
    portfolioIndex: Number(((row.portfolioValue / basePort) * 100).toFixed(2)),
    benchmarkIndex: Number(((row.benchNav / baseBench) * 100).toFixed(2)),
  }));

  const last = points[points.length - 1];
  const portfolioReturnPct = Number((last.portfolioIndex - 100).toFixed(2));
  const benchmarkReturnPct = Number((last.benchmarkIndex - 100).toFixed(2));
  const relativeAlphaPct = Number((portfolioReturnPct - benchmarkReturnPct).toFixed(2));

  return {
    points,
    startDate: points[0].date,
    endDate: last.date,
    portfolioReturnPct,
    benchmarkReturnPct,
    relativeAlphaPct,
  };
}

export type AssetClassKey = 'equity' | 'debt' | 'gold' | 'mutual_funds' | 'other';

export interface AssetClassSlice {
  key: AssetClassKey;
  label: string;
  color: string;
  valueInr: number;
  costInr: number;
  gainInr: number;
  sharePct: number;
  holdingCount: number;
  categories: string[];
}

export interface AssetClassAllocationResult {
  totalValueInr: number;
  totalCostInr: number;
  totalHoldings: number;
  slices: AssetClassSlice[];
}

const ASSET_CLASS_META: Record<AssetClassKey, { label: string; color: string }> = {
  equity: { label: 'Equity', color: '#2563EB' },
  mutual_funds: { label: 'Mutual Funds', color: '#059669' },
  debt: { label: 'Debt', color: '#64748B' },
  gold: { label: 'Gold', color: '#D97706' },
  other: { label: 'Other', color: '#7C3AED' },
};

const CORE_ASSET_CLASSES: AssetClassKey[] = ['equity', 'mutual_funds', 'debt', 'gold'];

export function classifyAssetClass(type: string): AssetClassKey {
  const lower = type.trim().toLowerCase();
  if (
    lower.includes('mutual') ||
    lower.includes('etf') ||
    lower.includes('index') ||
    lower.includes('sip') ||
    lower.includes('fund')
  ) {
    return 'mutual_funds';
  }
  if (lower.includes('gold') || lower.includes('sgb') || lower.includes('bullion')) {
    return 'gold';
  }
  if (
    lower.includes('bond') ||
    lower.includes('debt') ||
    lower.includes('fixed deposit') ||
    lower === 'fd' ||
    lower.includes(' fd') ||
    lower.includes('ppf') ||
    lower.includes('epf') ||
    lower.includes('nps') ||
    lower.includes('g-sec') ||
    lower.includes('gsec') ||
    lower.includes('treasury') ||
    lower.includes('liquid') ||
    lower.includes('cash') ||
    lower.includes('debenture')
  ) {
    return 'debt';
  }
  if (lower.includes('stock') || lower.includes('equity') || lower.includes('share')) {
    return 'equity';
  }
  return 'other';
}

export function computeAssetClassAllocation(
  investments: Investment[]
): AssetClassAllocationResult {
  const acc: Record<
    AssetClassKey,
    { valueInr: number; costInr: number; holdingCount: number; categories: Set<string> }
  > = {
    equity: { valueInr: 0, costInr: 0, holdingCount: 0, categories: new Set() },
    mutual_funds: { valueInr: 0, costInr: 0, holdingCount: 0, categories: new Set() },
    debt: { valueInr: 0, costInr: 0, holdingCount: 0, categories: new Set() },
    gold: { valueInr: 0, costInr: 0, holdingCount: 0, categories: new Set() },
    other: { valueInr: 0, costInr: 0, holdingCount: 0, categories: new Set() },
  };

  let totalValueInr = 0;
  let totalCostInr = 0;
  let totalHoldings = 0;

  for (const inv of investments) {
    const qty = Math.max(0, Number.isFinite(inv.quantity) ? inv.quantity : 0);
    const currentPrice = Math.max(0, Number.isFinite(inv.currentPrice) ? inv.currentPrice : 0);
    const purchasePrice = Math.max(0, Number.isFinite(inv.purchasePrice) ? inv.purchasePrice : 0);
    const valueInr = qty * currentPrice;
    const costInr = qty * purchasePrice;
    if (valueInr <= 0 && costInr <= 0) continue;

    const key = classifyAssetClass(inv.type);
    acc[key].valueInr += valueInr;
    acc[key].costInr += costInr;
    acc[key].holdingCount += 1;
    acc[key].categories.add(inv.type);
    totalValueInr += valueInr;
    totalCostInr += costInr;
    totalHoldings += 1;
  }

  const keysToInclude: AssetClassKey[] =
    acc.other.valueInr > 0 ? [...CORE_ASSET_CLASSES, 'other'] : [...CORE_ASSET_CLASSES];

  const slices: AssetClassSlice[] = keysToInclude.map((key) => {
    const bucket = acc[key];
    const meta = ASSET_CLASS_META[key];
    return {
      key,
      label: meta.label,
      color: meta.color,
      valueInr: bucket.valueInr,
      costInr: bucket.costInr,
      gainInr: bucket.valueInr - bucket.costInr,
      sharePct: totalValueInr > 0 ? (bucket.valueInr / totalValueInr) * 100 : 0,
      holdingCount: bucket.holdingCount,
      categories: Array.from(bucket.categories),
    };
  });

  return {
    totalValueInr,
    totalCostInr,
    totalHoldings,
    slices,
  };
}


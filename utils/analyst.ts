import type {
  DateRangeFilter,
  Expense,
  Investment,
  KycProfile,
  KycRiskTier,
  Page,
  PersonalFinanceData,
  SupportedCurrency,
  WatchlistItem,
} from '../types';
import { calculateCAGR, calculateRealReturnPct, formatCurrency } from './calculations';
import type { ResearchWorkspaceState } from '../types/research';

export interface AnalystBriefing {
  happened: string;
  matters: string;
  investigateNext: string;
}

export interface SearchResultItem {
  id: string;
  category:
    | 'Workspace'
    | 'Holding'
    | 'Watchlist'
    | 'Expense'
    | 'Methodology'
    | 'Research'
    | 'Fund'
    | 'Mandate'
    | 'Collection'
    | 'Document'
    | 'DQ Warning';
  title: string;
  subtitle: string;
  page: Page;
  strategyId?: string;
  shareClassId?: string;
}

export interface WatchlistAlertState {
  status: 'below_target' | 'above_target' | 'no_target' | 'no_price';
  deltaPct: number | null;
  label: string;
}

/**
 * Resolves a preset or custom date filter into concrete inclusive YYYY-MM-DD bounds.
 */
export function resolveDateBounds(
  filter: DateRangeFilter,
  referenceDate: Date = new Date()
): { start: string | null; end: string | null } {
  const endDefault = referenceDate.toISOString().split('T')[0];
  if (filter.preset === 'All') {
    return { start: null, end: null };
  }
  if (filter.preset === 'Custom') {
    return {
      start: filter.startDate || null,
      end: filter.endDate || null,
    };
  }

  const start = new Date(referenceDate);
  switch (filter.preset) {
    case '1M':
      start.setMonth(start.getMonth() - 1);
      break;
    case '3M':
      start.setMonth(start.getMonth() - 3);
      break;
    case '6M':
      start.setMonth(start.getMonth() - 6);
      break;
    case '1Y':
      start.setFullYear(start.getFullYear() - 1);
      break;
    case '5Y':
      start.setFullYear(start.getFullYear() - 5);
      break;
  }

  return {
    start: start.toISOString().split('T')[0],
    end: endDefault,
  };
}

export function filterItemsByDate<T extends { date?: string; purchaseDate?: string }>(
  items: T[],
  filter: DateRangeFilter,
  referenceDate: Date = new Date()
): T[] {
  const { start, end } = resolveDateBounds(filter, referenceDate);
  if (!start && !end) return items;

  return items.filter((item) => {
    const rawDate = item.date || item.purchaseDate;
    if (!rawDate) return true;
    if (start && rawDate < start) return false;
    if (end && rawDate > end) return false;
    return true;
  });
}

export function filterChartPointsByDate<T extends { date: Date }>(
  points: T[],
  filter: DateRangeFilter,
  referenceDate: Date = new Date()
): T[] {
  const { start, end } = resolveDateBounds(filter, referenceDate);
  if (!start && !end) return points;

  return points.filter((pt) => {
    const iso = pt.date.toISOString().split('T')[0];
    if (start && iso < start) return false;
    if (end && iso > end) return false;
    return true;
  });
}

export function evaluateWatchlistAlert(item: WatchlistItem): WatchlistAlertState {
  if (item.currentPrice === null || !Number.isFinite(item.currentPrice) || item.currentPrice <= 0) {
    return {
      status: 'no_price',
      deltaPct: null,
      label: 'Awaiting Quote',
    };
  }
  if (item.targetPrice === null || !Number.isFinite(item.targetPrice) || item.targetPrice <= 0) {
    return {
      status: 'no_target',
      deltaPct: null,
      label: 'Monitoring',
    };
  }

  const deltaPct = ((item.currentPrice - item.targetPrice) / item.targetPrice) * 100;
  if (item.currentPrice <= item.targetPrice) {
    return {
      status: 'below_target',
      deltaPct,
      label: `Entry Zone (${deltaPct.toFixed(1)}%)`,
    };
  }
  return {
    status: 'above_target',
    deltaPct,
    label: `+${deltaPct.toFixed(1)}% above target`,
  };
}

/**
 * Validates Indian PAN format (5 uppercase letters + 4 digits + 1 letter).
 */
export function validatePanFormat(rawPan: string): boolean {
  const normalized = rawPan.trim().toUpperCase();
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalized);
}

/**
 * Masks PAN so only non-sensitive edge characters are persisted (e.g. AB***1234F -> ABCDE****F).
 */
export function maskPanNumber(rawPan: string): string {
  const normalized = rawPan.trim().toUpperCase();
  if (!validatePanFormat(normalized)) return '';
  return `${normalized.slice(0, 3)}***${normalized.slice(6)}`;
}

export function computeKycRiskProfile(params: {
  annualIncomeBracket: KycProfile['annualIncomeBracket'];
  horizonYears: number;
  drawdownTolerance: KycProfile['drawdownTolerance'];
}): { riskScore: number; riskTier: KycRiskTier } {
  let score = 0;

  switch (params.annualIncomeBracket) {
    case '<5L':
      score += 12;
      break;
    case '5L-15L':
      score += 20;
      break;
    case '15L-30L':
      score += 26;
      break;
    case '30L+':
      score += 32;
      break;
  }

  const clampedHorizon = Math.max(1, Math.min(40, Math.round(params.horizonYears)));
  if (clampedHorizon <= 2) score += 10;
  else if (clampedHorizon <= 5) score += 20;
  else if (clampedHorizon <= 10) score += 28;
  else score += 35;

  switch (params.drawdownTolerance) {
    case 'Low':
      score += 10;
      break;
    case 'Moderate':
      score += 22;
      break;
    case 'High':
      score += 33;
      break;
  }

  const finalScore = Math.max(0, Math.min(100, score));
  let riskTier: KycRiskTier = 'Moderate';
  if (finalScore < 40) riskTier = 'Conservative';
  else if (finalScore < 62) riskTier = 'Moderate';
  else if (finalScore < 80) riskTier = 'Moderately Aggressive';
  else riskTier = 'Aggressive';

  return { riskScore: finalScore, riskTier };
}

/**
 * Generates the three mandatory analytical answers strictly from deterministic metrics.
 */
export function buildDashboardAnalystBriefing(
  data: PersonalFinanceData,
  investments: Investment[],
  expenses: Expense[],
  currency: SupportedCurrency,
  fxUsdToInr: number | null
): AnalystBriefing {
  const realCagr = calculateRealReturnPct(data.investmentCAGR, data.personalInflation);
  const sortedCats = [...data.categoryInflation]
    .filter((c) => c.totalSpend > 0)
    .sort((a, b) => b.totalSpend * b.inflation - a.totalSpend * a.inflation);
  const topInflationDriver = sortedCats[0];

  const unquotedHoldings = investments.filter((i) => !(i.symbol || '').trim()).length;

  let happened = `Portfolio stands at ${formatCurrency(data.netWorth, currency, fxUsdToInr)} with ${formatCurrency(data.totalExpenses, currency, fxUsdToInr)} monthly spending and a ${data.savingsRate.toFixed(1)}% savings rate.`;
  if (investments.length === 0 && expenses.length === 0) {
    happened =
      'Workspace currently holds zero recorded holdings and expenses; all analytical aggregates remain at zero until verified data is added or imported.';
  } else if (investments.length > 0) {
    happened = `Portfolio value is ${formatCurrency(data.netWorth, currency, fxUsdToInr)} (Nominal CAGR ${data.investmentCAGR.toFixed(2)}%, Gain ${formatCurrency(data.totalInvestmentGain, currency, fxUsdToInr)}). Monthly expenses total ${formatCurrency(data.totalExpenses, currency, fxUsdToInr)}.`;
  }

  let matters = `At ${data.personalInflation.toFixed(2)}% personal inflation, real purchasing-power return is ${realCagr.toFixed(2)}% annually.`;
  if (data.nationalAverageInflation !== null && data.totalExpenses > 0) {
    const spread = data.personalInflation - data.nationalAverageInflation;
    matters =
      spread > 0
        ? `Your personal inflation (${data.personalInflation.toFixed(2)}%) exceeds the ${data.nationalAverageInflation.toFixed(2)}% official benchmark by +${spread.toFixed(2)} percentage points, compressing real CAGR to ${realCagr.toFixed(2)}%.`
        : `Your personal inflation (${data.personalInflation.toFixed(2)}%) sits ${Math.abs(spread).toFixed(2)} percentage points below the ${data.nationalAverageInflation.toFixed(2)}% benchmark, preserving ${realCagr.toFixed(2)}% real CAGR.`;
  }

  let investigateNext = 'Add monthly expenses or holdings to unlock category inflation attribution and holdings verification.';
  if (unquotedHoldings > 0) {
    investigateNext = `${unquotedHoldings} holding(s) lack a ticker or AMFI scheme code; attach symbols or import verified price history in Data Quality Centre to unlock multi-point return curves.`;
  } else if (topInflationDriver) {
    investigateNext = `Inspect "${topInflationDriver.category}" (${formatCurrency(topInflationDriver.totalSpend, currency, fxUsdToInr)}/mo at ${topInflationDriver.inflation.toFixed(1)}% ${topInflationDriver.source === 'User CSV Import' ? 'CSV' : 'proxy'} inflation) as your largest purchasing-power drag.`;
  } else if (investments.length > 0) {
    const weakest = [...investments].sort((a, b) => {
      const ca = calculateCAGR(a.quantity * a.purchasePrice, a.quantity * a.currentPrice, a.purchaseDate);
      const cb = calculateCAGR(b.quantity * b.purchasePrice, b.quantity * b.currentPrice, b.purchaseDate);
      return ca - cb;
    })[0];
    if (weakest) {
      const cagr = calculateCAGR(
        weakest.quantity * weakest.purchasePrice,
        weakest.quantity * weakest.currentPrice,
        weakest.purchaseDate
      );
      investigateNext = `Review lowest-CAGR position "${weakest.name}" (${cagr.toFixed(2)}% CAGR) for inflation-adjusted hurdle adequacy.`;
    }
  }

  return { happened, matters, investigateNext };
}

export function buildSearchResults(params: {
  query: string;
  investments: Investment[];
  watchlist: WatchlistItem[];
  expenses: Expense[];
  researchState?: ResearchWorkspaceState;
  isResearchDemoMode?: boolean;
}): SearchResultItem[] {
  const q = params.query.trim().toLowerCase();

  const researchNavItems: SearchResultItem[] = [
    { id: 'res-showcase', category: 'Research', title: 'Public Research Showcase', subtitle: 'India Equity Fund Selection for UK Investors (read-only showcase)', page: 'researchShowcase' },
    { id: 'res-overview', category: 'Research', title: 'Investment Research Overview', subtitle: 'Research workspace metrics, distributions & data quality', page: 'researchOverview' },
    { id: 'res-universe', category: 'Research', title: 'Fund Universe & Fund Discovery', subtitle: 'Search Mutual Funds, ETFs, UCITS, strategies & share classes', page: 'fundUniverse' },
    { id: 'res-screener', category: 'Research', title: 'Quantitative Fund Screener', subtitle: 'Nested AND/OR logic, 37 metrics, 20 operators & 7 templates', page: 'quantitativeScreener' },
    { id: 'res-results', category: 'Research', title: 'Screening Results & Funnel', subtitle: 'Reconciled funnel, exclusions, scatter plots & 17-sheet XLSX export', page: 'screeningResults' },
    { id: 'res-sensitivity', category: 'Research', title: 'Sensitivity Analysis', subtitle: 'Single-variable sweep, Jaccard stability & two-variable heatmap', page: 'sensitivityAnalysis' },
    { id: 'res-shortlist', category: 'Research', title: 'Research Shortlist & Overrides', subtitle: 'Analyst overrides preserving original quantitative screening outcome', page: 'researchShortlist' },
    { id: 'res-methodology', category: 'Research', title: 'Financial Methodology', subtitle: 'Formulas, annualisation, FX conversion, RFR & freshness policy', page: 'researchMethodology' },
    { id: 'res-mandates', category: 'Research', title: 'Investment Mandates', subtitle: 'UK Investor India Equity mandate & version history', page: 'researchMandates' },
    { id: 'res-collections', category: 'Research', title: 'Research Collections', subtitle: 'Organise candidate funds & immutable snapshots', page: 'researchCollections' },
    { id: 'res-documents', category: 'Research', title: 'Fund Documents & Factsheets', subtitle: 'Factsheets, KID/KIIDs & manual field evidence extraction', page: 'researchDocuments' },
    { id: 'res-dq', category: 'Research', title: 'Research Data Quality', subtitle: 'Completeness, provenance & actionable warnings', page: 'researchDataQuality' },
    { id: 'res-settings', category: 'Research', title: 'Research Settings', subtitle: '10-currency reporting, RFR, benchmarks & Publication Package export', page: 'researchSettings' },
  ];

  const workspaceItems: SearchResultItem[] = [
    { id: 'nav-dashboard', category: 'Workspace', title: 'Executive Dashboard', subtitle: 'Net worth, savings rate, cash flow & 3-question briefing', page: 'dashboard' },
    { id: 'nav-investments', category: 'Workspace', title: 'Investment Portfolio & Analytics', subtitle: 'Holdings, AMFI NAV sync, CAGR filters & verified curve', page: 'investments' },
    { id: 'nav-watchlist', category: 'Workspace', title: 'Customizable Watchlists', subtitle: 'Track equity tickers & AMFI mutual funds with entry targets', page: 'watchlist' },
    { id: 'nav-inflation', category: 'Workspace', title: 'Personal Inflation Engine', subtitle: 'Weighted expenditure basket vs World Bank CPI', page: 'inflation' },
    { id: 'nav-reality', category: 'Workspace', title: 'Investment Reality Check', subtitle: 'Nominal vs inflation-adjusted compounding projection', page: 'realityCheck' },
    { id: 'nav-3d', category: 'Workspace', title: '3D Wealth Trajectory', subtitle: 'Interactive WebGL savings & inflation terrain', page: 'trajectory3d' },
    { id: 'nav-ai', category: 'Workspace', title: 'FinSight AI Research Assistant', subtitle: 'Grounded qualitative financial research commentary', page: 'ai' },
    { id: 'nav-tools', category: 'Workspace', title: 'Financial Calculators', subtitle: 'Emergency fund duration & inflation-adjusted future value', page: 'tools' },
    { id: 'nav-dq', category: 'Workspace', title: 'Data Quality Centre', subtitle: '8 audited providers, CSV import & metric provenance inspector', page: 'dataQuality' },
    { id: 'nav-kyc', category: 'Workspace', title: 'KYC Onboarding & Google Forms', subtitle: 'Suitability assessment, PAN mask verification & Google Forms sync', page: 'kyc' },
    { id: 'nav-account', category: 'Workspace', title: 'Account & Security', subtitle: 'Profile, tax rate, cloud sync & sign-in settings', page: 'account' },
    { id: 'meth-fisher', category: 'Methodology', title: 'Fisher Real Return Equation', subtitle: 'Real Return = ((1 + Nominal) / (1 + Inflation)) - 1', page: 'dataQuality' },
    { id: 'meth-cagr', category: 'Methodology', title: 'Capital-Weighted Portfolio CAGR', subtitle: 'Uses purchase-cost weighted holding duration with <1Y caution', page: 'investments' },
  ];

  // Keep personal records out of Public Case Study Demo search!
  const personalDynamic: SearchResultItem[] = params.isResearchDemoMode
    ? []
    : [
        ...params.investments.map((inv) => ({
          id: `inv-${inv.id}`,
          category: 'Holding' as const,
          title: inv.name,
          subtitle: `${inv.type}${inv.symbol ? ` · ${inv.symbol}` : ''} · ${inv.priceSource || 'Manual Entry'}`,
          page: 'investments' as Page,
        })),
        ...params.watchlist.map((w) => ({
          id: `watch-${w.id}`,
          category: 'Watchlist' as const,
          title: w.name,
          subtitle: `${w.symbol} · ${w.assetKind}`,
          page: 'watchlist' as Page,
        })),
        ...params.expenses.slice(0, 20).map((exp) => ({
          id: `exp-${exp.id}`,
          category: 'Expense' as const,
          title: exp.name,
          subtitle: `${exp.category} · ${exp.date}`,
          page: 'inflation' as Page,
        })),
      ];

  const researchDynamic: SearchResultItem[] = [];
  if (params.researchState) {
    params.researchState.strategies.forEach((s) => {
      const sc = params.researchState!.shareClasses.filter((c) => c.strategyId === s.strategyId);
      const codes = sc
        .map((c) => `${c.isin || ''} ${c.amfiSchemeCode ? `AMFI:${c.amfiSchemeCode}` : ''}`.trim())
        .filter(Boolean)
        .join(' · ');
      researchDynamic.push({
        id: `rs-strat-${s.strategyId}`,
        category: 'Fund',
        title: s.officialName,
        subtitle: `${s.managementCompany} · ${s.category}${codes ? ` · ${codes}` : ''}`,
        page: 'fundDetail',
        strategyId: s.strategyId,
        shareClassId: sc[0]?.shareClassId,
      });
    });
    params.researchState.mandates.forEach((m) => {
      researchDynamic.push({
        id: `rs-mnd-${m.mandateId}`,
        category: 'Mandate',
        title: m.name,
        subtitle: `${m.status} · ${m.reportingCurrency} · ${m.targetCategory}`,
        page: 'researchMandates',
      });
    });
    params.researchState.collections.forEach((c) => {
      researchDynamic.push({
        id: `rs-col-${c.collectionId}`,
        category: 'Collection',
        title: c.name,
        subtitle: `${c.instruments.length} funds · ${c.description}`,
        page: 'researchCollections',
      });
    });
    params.researchState.documents.forEach((d) => {
      researchDynamic.push({
        id: `rs-doc-${d.documentId}`,
        category: 'Document',
        title: d.title,
        subtitle: `${d.category} · ${d.officialSource}`,
        page: 'researchDocuments',
      });
    });
    (params.researchState.methodologies || []).forEach((m) => {
      researchDynamic.push({
        id: `rs-meth-${m.methodologyId}`,
        category: 'Methodology',
        title: m.name,
        subtitle: `v${m.version} · ${m.reportingCurrency} · ${m.frequency}`,
        page: 'quantitativeScreener',
      });
    });
    (params.researchState.shortlists || []).forEach((sl) => {
      researchDynamic.push({
        id: `rs-sl-${sl.shortlistId}`,
        category: 'Collection',
        title: sl.name,
        subtitle: `Shortlist · ${sl.items.length} funds · as of ${sl.asOfDate}`,
        page: 'researchShortlist',
      });
    });
  }

  const combined = params.isResearchDemoMode
    ? [...researchNavItems, ...researchDynamic]
    : [...researchNavItems, ...workspaceItems, ...researchDynamic, ...personalDynamic];

  if (!q) return combined.slice(0, 10);
  return combined
    .filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    )
    .slice(0, 16);
}

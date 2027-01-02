import * as XLSX from 'xlsx';
import type {
  EvidenceChecklistItem,
  EvidenceChecklistStatus,
  FundShareClass,
  FundStrategy,
  ResearchWorkspaceState,
} from '../../types/research';

/**
 * 33-item institutional Research Evidence Tracker checklist (Section 5.3).
 * Strictly separates Research Readiness (evidence availability) from investment quality.
 */
export function buildStrategyEvidenceChecklist(params: {
  strategy: FundStrategy;
  shareClass?: FundShareClass;
  state: ResearchWorkspaceState;
  asOfDate?: string;
}): {
  items: EvidenceChecklistItem[];
  verifiedCount: number;
  availableCount: number;
  missingCount: number;
  conflictingCount: number;
  readinessPct: number;
  readinessLabel: 'Ready for Full Analysis' | 'Partial Evidence' | 'Early Data Collection';
} {
  const { strategy, shareClass, state, asOfDate } = params;
  const overrides = state.evidenceOverrides?.[strategy.strategyId] || {};
  const docs = state.documents.filter(
    (d) => d.linkedStrategyId === strategy.strategyId && (!asOfDate || !d.publicationDate || d.publicationDate.slice(0, 10) <= asOfDate.slice(0, 10))
  );
  const nav = shareClass ? state.navSeries[shareClass.shareClassId] : undefined;
  const holdings = (state.holdingsSnapshots || []).find(
    (h) => h.strategyId === strategy.strategyId && (!asOfDate || h.publicationDate.slice(0, 10) <= asOfDate.slice(0, 10))
  );
  const hasBenchmarkData = Boolean(
    strategy.benchmark &&
      (state.benchmarks || []).some(
        (b) => b.observations.length > 0 && b.name.toLowerCase().includes(strategy.benchmark!.toLowerCase().slice(0, 8))
      )
  );
  const hasFxData = state.historicalFx.length > 0;

  const autoStatus = (
    hasValue: boolean,
    verifiedFlag = false
  ): EvidenceChecklistStatus => {
    if (!hasValue) return 'missing';
    return verifiedFlag ? 'verified' : 'available';
  };

  const isOfficialVerified =
    strategy.verificationStatus === 'verified_official_disclosure' ||
    strategy.verificationStatus === 'user_entered_reviewed';

  const accessStatus: EvidenceChecklistStatus =
    strategy.accessibilityStatus === 'verified_accessible' || strategy.accessibilityStatus === 'verified_restricted'
      ? 'verified'
      : strategy.accessibilityStatus === 'conflicting_evidence'
        ? 'conflicting'
        : strategy.accessibilityStatus === 'requires_verification' || strategy.accessibilityStatus === 'conditional_accessibility'
          ? 'under_review'
          : 'missing';

  const mk = (
    key: string,
    label: string,
    group: EvidenceChecklistItem['group'],
    requiredForReadiness: boolean,
    computedStatus: EvidenceChecklistStatus,
    detail?: string,
    sourceUrl?: string,
    itemDate?: string
  ): EvidenceChecklistItem => {
    const ov = overrides[key];
    return {
      key,
      label,
      group,
      requiredForReadiness,
      status: ov ? ov.status : computedStatus,
      detail: ov?.notes || detail,
      sourceUrl: ov?.sourceUrl || sourceUrl,
      asOfDate: ov?.asOfDate || itemDate,
    };
  };

  const hasDocCat = (cat: string) => docs.find((d) => d.category === cat);
  const factsheet = hasDocCat('Monthly Factsheet');
  const kid = hasDocCat('Key Information Document (KID/KIID)');
  const annual = hasDocCat('Annual Report');
  const commentary = hasDocCat('Manager Commentary');
  const holdingsDoc = hasDocCat('Portfolio Holdings Disclosure');

  const items: EvidenceChecklistItem[] = [
    // Identity & Structure
    mk('official_name', 'Official Fund Name', 'Identity & Structure', true, autoStatus(Boolean(strategy.officialName), isOfficialVerified), strategy.officialName, strategy.sourceUrl, strategy.updatedAt?.slice(0, 10)),
    mk('official_provider', 'Official Provider', 'Identity & Structure', true, autoStatus(Boolean(strategy.managementCompany), isOfficialVerified), strategy.managementCompany),
    mk('verified_identifier', 'Verified Identifier (ISIN / AMFI)', 'Identity & Structure', true, autoStatus(Boolean(shareClass?.isin || shareClass?.amfiSchemeCode), Boolean(shareClass?.isin)), shareClass?.isin || shareClass?.amfiSchemeCode || 'Missing'),
    mk('investment_objective', 'Investment Objective', 'Identity & Structure', true, autoStatus(Boolean(strategy.investmentObjective), isOfficialVerified)),
    mk('investment_philosophy', 'Investment Philosophy', 'Identity & Structure', false, autoStatus(Boolean(strategy.investmentPhilosophy), isOfficialVerified)),
    mk('fund_domicile', 'Fund Domicile', 'Identity & Structure', true, autoStatus(Boolean(strategy.domicile), isOfficialVerified), strategy.domicile),
    mk('legal_structure', 'Legal Structure', 'Identity & Structure', true, autoStatus(Boolean(strategy.legalStructure), isOfficialVerified), strategy.legalStructure),
    mk('share_class', 'Share Class Verified', 'Identity & Structure', true, autoStatus(Boolean(shareClass?.shareClassName), shareClass?.verificationStatus === 'verified_official_disclosure'), shareClass?.shareClassName),
    mk('fund_inception', 'Fund Inception Date', 'Identity & Structure', true, autoStatus(Boolean(strategy.inceptionDate), isOfficialVerified), strategy.inceptionDate),
    mk('sc_inception', 'Share-Class Inception Date', 'Identity & Structure', false, autoStatus(Boolean(shareClass?.inceptionDate)), shareClass?.inceptionDate),
    mk('fund_manager', 'Fund Manager', 'Identity & Structure', false, autoStatus(Boolean(strategy.investmentManager)), strategy.investmentManager),
    mk('manager_tenure', 'Manager Tenure', 'Identity & Structure', false, autoStatus(Boolean(strategy.managerTenure)), strategy.managerTenure),
    mk('fund_size', 'Fund Size (AUM)', 'Identity & Structure', true, autoStatus(strategy.totalAum != null, isOfficialVerified), strategy.totalAum != null ? `${strategy.aumCurrency || ''} ${strategy.totalAum}` : undefined, undefined, strategy.aumObservationDate),

    // Access & Mandate
    mk('reporting_currency', 'Reporting / Share-Class Currency', 'Access & Mandate', true, autoStatus(Boolean(shareClass?.shareClassCurrency), true), shareClass?.shareClassCurrency),
    mk('hedging_info', 'Currency Hedging Status', 'Access & Mandate', true, autoStatus(Boolean(shareClass?.hedgingStatus && shareClass.hedgingStatus !== 'Unknown'), true), shareClass?.hedgingStatus),
    mk('investor_accessibility', 'UK Investor Accessibility Evidence', 'Access & Mandate', true, accessStatus, strategy.accessibilityStatus, strategy.accessibilityEvidenceUrl, strategy.accessibilityEvidenceDate),
    mk('investment_benchmark', 'Official Investment Benchmark', 'Access & Mandate', true, autoStatus(Boolean(strategy.benchmark)), strategy.benchmark),
    mk('dealing_frequency', 'Dealing Frequency / Liquidity', 'Access & Mandate', false, autoStatus(Boolean(shareClass?.dealingFrequency)), shareClass?.dealingFrequency),
    mk('investment_minimum', 'Minimum Initial Investment', 'Access & Mandate', false, autoStatus(shareClass?.minInitialInvestment != null)),

    // Fees & Terms
    mk('ongoing_charges', 'Ongoing Charges (OCF / TER)', 'Fees & Terms', true, autoStatus(shareClass?.ongoingChargesPct != null || shareClass?.terPct != null, isOfficialVerified), shareClass?.ongoingChargesPct != null ? `${shareClass.ongoingChargesPct}%` : undefined),
    mk('transaction_costs', 'Transaction Costs Disclosure', 'Fees & Terms', false, autoStatus(shareClass?.transactionCostsPct != null)),

    // Historical Series
    mk('historical_performance', 'Historical Performance Summary', 'Historical Series', true, autoStatus(Boolean(nav && nav.observations.length >= 12), Boolean(nav && nav.observations.length >= 36))),
    mk('historical_nav', 'Historical NAV Series (PIT)', 'Historical Series', true, autoStatus(Boolean(nav && nav.observations.length > 0), Boolean(nav && nav.observations.length >= 12)), nav ? `${nav.observations.length} obs` : '0 obs'),
    mk('historical_benchmark', 'Historical Benchmark Series', 'Historical Series', true, autoStatus(hasBenchmarkData, hasBenchmarkData)),
    mk('historical_fx', 'Historical FX Rates Series', 'Historical Series', true, autoStatus(hasFxData, hasFxData), hasFxData ? `${state.historicalFx.length} pts` : '0 pts'),

    // Portfolio & Docs
    mk('portfolio_holdings', 'Portfolio Holdings Disclosure', 'Portfolio & Docs', true, autoStatus(Boolean(holdings && holdings.holdings.length > 0), Boolean(holdings?.isCompletePortfolio)), holdings ? `${holdings.holdings.length} positions (${holdings.disclosedCoveragePct.toFixed(1)}%)` : undefined, holdings?.sourceUrl, holdings?.disclosureDate),
    mk('sector_allocation', 'Sector Allocation Breakdown', 'Portfolio & Docs', false, autoStatus(Boolean(holdings?.sectorWeights && Object.keys(holdings.sectorWeights).length > 0))),
    mk('mkt_cap_exposure', 'Market-Cap Exposure', 'Portfolio & Docs', false, autoStatus(Boolean(holdings?.holdings.some((h) => h.marketCapBucket)))),
    mk('official_factsheet', 'Official Monthly Factsheet', 'Portfolio & Docs', true, factsheet ? factsheet.verificationStatus === 'verified_official_disclosure' ? 'verified' : 'available' : 'missing', factsheet?.title, factsheet?.sourceUrl, factsheet?.publicationDate),
    mk('kid_document', 'KID / KIID Documentation', 'Portfolio & Docs', true, kid ? kid.verificationStatus === 'verified_official_disclosure' ? 'verified' : 'available' : 'missing', kid?.title, kid?.sourceUrl, kid?.publicationDate),
    mk('annual_report', 'Annual / Interim Report', 'Portfolio & Docs', false, annual ? 'available' : 'missing', annual?.title, annual?.sourceUrl, annual?.publicationDate),
    mk('investment_commentary', 'Manager Investment Commentary', 'Portfolio & Docs', false, commentary ? 'available' : 'missing', commentary?.title, commentary?.sourceUrl, commentary?.publicationDate),
    mk('risk_disclosures', 'Risk Disclosures / Classification', 'Portfolio & Docs', false, autoStatus(Boolean(strategy.riskClassification || holdingsDoc), isOfficialVerified), strategy.riskClassification),
  ];

  const required = items.filter((i) => i.requiredForReadiness && i.status !== 'not_applicable');
  const satisfied = required.filter((i) => i.status === 'verified' || i.status === 'available').length;
  const readinessPct = required.length > 0 ? Math.round((satisfied / required.length) * 100) : 0;

  return {
    items,
    verifiedCount: items.filter((i) => i.status === 'verified').length,
    availableCount: items.filter((i) => i.status === 'available').length,
    missingCount: items.filter((i) => i.status === 'missing').length,
    conflictingCount: items.filter((i) => i.status === 'conflicting').length,
    readinessPct,
    readinessLabel:
      readinessPct >= 80
        ? 'Ready for Full Analysis'
        : readinessPct >= 45
          ? 'Partial Evidence'
          : 'Early Data Collection',
  };
}

export const PHASE3_IMPORT_TEMPLATES: Array<{
  id: string;
  label: string;
  description: string;
  headers: string[];
  sampleRow: string[];
}> = [
  {
    id: 'historical_holdings',
    label: 'Portfolio Holdings Disclosure',
    description: 'Security-level dated holdings with ISIN identifiers, weights (%), sector, and publication date for PIT checks.',
    headers: ['strategyId', 'disclosureDate', 'publicationDate', 'securityName', 'identifier', 'weightPct', 'sector', 'marketCapBucket', 'sourceProvider'],
    sampleRow: ['strat_example', '2026-11-30', '2026-12-10', 'Example Holding Ltd', 'INE000000001', '7.5', 'Financials', 'Large Cap', 'Official Factsheet'],
  },
  {
    id: 'sector_allocations',
    label: 'Quarterly Sector Allocations',
    description: 'Sector breakdown weights summing to <=100% for attribution & overlap comparison.',
    headers: ['strategyId', 'disclosureDate', 'publicationDate', 'sector', 'weightPct', 'sourceProvider'],
    sampleRow: ['strat_example', '2026-11-30', '2026-12-10', 'Financials', '28.4', 'Official Factsheet'],
  },
  {
    id: 'fee_records',
    label: 'Historical Fee & Cost Records',
    description: 'OCF, TER, management fee, transaction cost, entry/exit charges (leave blank when undisclosed, never 0).',
    headers: ['shareClassId', 'effectiveDate', 'ongoingChargesPct', 'terPct', 'amcFeePct', 'transactionCostsPct', 'performanceFeePct', 'sourceUrl'],
    sampleRow: ['sc_example', '2026-12-01', '0.85', '', '0.75', '0.18', '', 'https://example.com/kiid.pdf'],
  },
  {
    id: 'manager_records',
    label: 'Historical Manager Records',
    description: 'Named portfolio manager, tenure start date, and source reference.',
    headers: ['strategyId', 'managerName', 'startDate', 'role', 'sourceUrl'],
    sampleRow: ['strat_example', 'Manager Name', '2020-04-01', 'Lead Portfolio Manager', 'https://example.com/factsheet.pdf'],
  },
  {
    id: 'market_cap_exposure',
    label: 'Market-Cap Exposure',
    description: 'Large / Mid / Small / Cash percentage breakdown from official portfolio disclosure.',
    headers: ['strategyId', 'disclosureDate', 'largeCapPct', 'midCapPct', 'smallCapPct', 'cashPct', 'sourceProvider'],
    sampleRow: ['strat_example', '2026-11-30', '68.0', '20.5', '8.5', '3.0', 'Official Factsheet'],
  },
  {
    id: 'eligibility_evidence',
    label: 'UK Investor Eligibility Evidence',
    description: 'Dated regulatory or platform evidence supporting verified_accessible or verified_restricted.',
    headers: ['strategyId', 'accessibilityStatus', 'evidenceDate', 'evidenceUrl', 'distributionChannel', 'notes'],
    sampleRow: ['strat_example', 'requires_verification', '2026-12-20', 'https://www.fca.org.uk/', 'UK Platform', 'Pending confirmation'],
  },
];

export function downloadPhase3TemplateCsv(templateId: string): void {
  const tpl = PHASE3_IMPORT_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return;
  const csv = [tpl.headers.join(','), tpl.sampleRow.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `finsight_template_${tpl.id}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPhase3TemplateXlsx(templateId: string): void {
  const tpl = PHASE3_IMPORT_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([tpl.headers, tpl.sampleRow]);
  ws['!cols'] = tpl.headers.map((h) => ({ wch: Math.max(16, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `finsight_template_${tpl.id}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function computeResearchReadinessSummary(state: ResearchWorkspaceState, asOfDate?: string) {
  const leads = state.discoveryLeads || [];
  const strategies = state.strategies;
  const shareClasses = state.shareClasses;
  const verifiedStrategies = strategies.filter(
    (s) => s.verificationStatus === 'verified_official_disclosure' || s.verificationStatus === 'user_entered_reviewed'
  ).length;
  const accessibleStrategies = strategies.filter(
    (s) => s.accessibilityStatus === 'verified_accessible' || s.accessibilityStatus === 'documented_accessible'
  ).length;
  const withSufficientHistory = strategies.filter((s) => {
    const scs = shareClasses.filter((c) => c.strategyId === s.strategyId);
    return scs.some((c) => (state.navSeries[c.shareClassId]?.observations.length || 0) >= 60);
  }).length;
  const withVerifiedFees = strategies.filter((s) =>
    shareClasses.some((c) => c.strategyId === s.strategyId && (c.ongoingChargesPct != null || c.terPct != null))
  ).length;
  const withHoldings = strategies.filter((s) =>
    (state.holdingsSnapshots || []).some(
      (h) => h.strategyId === s.strategyId && h.holdings.length > 0 && (!asOfDate || h.publicationDate.slice(0, 10) <= asOfDate.slice(0, 10))
    )
  ).length;

  return {
    discoveredLeadsCount: leads.length,
    verifiedStrategiesCount: verifiedStrategies,
    totalStrategiesCount: strategies.length,
    eligibleShareClassesCount: shareClasses.length,
    withSufficientHistoryCount: withSufficientHistory,
    verifiedUkAccessibleCount: accessibleStrategies,
    hasHistoricalFxCount: state.historicalFx.length,
    benchmarksCount: (state.benchmarks || []).filter((b) => b.observations.length > 0).length,
    withVerifiedFeesCount: withVerifiedFees,
    withHoldingsCount: withHoldings,
    shortlistedCount: (state.shortlists || []).reduce((acc, sl) => acc + sl.items.length, 0),
  };
}

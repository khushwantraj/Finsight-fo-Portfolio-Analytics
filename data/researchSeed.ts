import type {
  InvestmentMandate,
  ResearchCollection,
  ResearchDocument,
  ResearchFilterState,
  ResearchPreferences,
  ResearchWorkspaceState,
} from '../types/research';

export const DEFAULT_RESEARCH_FILTERS: ResearchFilterState = {
  search: '',
  assetClass: '',
  category: '',
  strategyText: '',
  managementCompany: '',
  country: '',
  geographicExposure: '',
  domicile: '',
  currency: '',
  activePassive: '',
  legalStructure: '',
  planType: '',
  distributionPolicy: '',
  hedgingStatus: '',
  minAgeYears: '',
  minAum: '',
  maxAum: '',
  minOngoingCharges: '',
  maxOngoingCharges: '',
  minNavObservations: '',
  benchmark: '',
  verificationStatus: '',
  factsheetAvailable: '',
  fundStatus: '',
  collectionId: '',
  quickPreset: 'all',
};

export const DEFAULT_RESEARCH_PREFERENCES: ResearchPreferences = {
  defaultCurrency: 'GBP',
  tableDensity: 'compact',
  defaultViewLevel: 'strategy',
  savedFilters: [],
  savedTableLayouts: [],
  recentStrategyIds: [],
};

export function createFlagshipMandate(nowIso: string = new Date().toISOString()): InvestmentMandate {
  const today = nowIso.split('T')[0];
  const baseMandate: Omit<InvestmentMandate, 'versions'> = {
    mandateId: 'mandate-india-equity-uk',
    name: 'India Equity Fund Selection for UK Investors',
    researchObjective:
      'Identify and evaluate suitable Indian equity investment funds for potential inclusion in a hypothetical UK-based multi-asset investment portfolio.',
    researchQuestion:
      'Which available Indian equity investment strategy offers the most compelling combination of investment process, long-term performance, downside risk, cost efficiency, portfolio diversification and implementation suitability?',
    analystName: 'Independent Research Analyst',
    createdAt: nowIso,
    referenceDate: today,
    status: 'Active',
    investmentHorizon: 'Five years or longer',
    targetInvestorType: 'Hypothetical UK-based multi-asset investor (educational research)',
    reportingCurrency: 'GBP',
    investmentGeography: 'India (evaluated for UK investor accessibility)',
    targetAssetClass: 'Equity',
    targetCategory: 'Indian Equities',
    investmentStyle: 'Active and passive strategies',
    objectiveType: 'Long-term capital appreciation and geographical diversification',
    riskTolerance: 'High equity volatility tolerance appropriate for 5+ year horizon',
    targetBenchmark: 'MSCI India / Nifty 50 (to be formally verified in Phase 2)',
    benchmarkRationale:
      'Requires matching investor reporting currency (GBP) and dividend reinvestment treatment once verified historical FX and total-return index data are available.',
    portfolioRole: 'Satellite / regional equity diversification sleeve',
    restrictions:
      'Do not assume UK accessibility based solely on fund domicile, UCITS status, or GBP denomination. Every accessibility classification requires dated supporting evidence.',
    liquidityRequirements: 'Appropriate daily or documented dealing liquidity for defined investor route.',
    costConstraints: 'Transparent ongoing charges (OCF/TER) and transaction cost disclosure required.',
    sustainabilityConstraints: 'Documented where available; not assumed compliant without disclosures.',
    currencyHedgingPreference: 'Compare hedged vs. unhedged explicitly without assuming GBP share class = hedged.',
    permittedStructures: ['UCITS Fund', 'ETF', 'OEIC', 'Mutual Fund', 'Investment Trust'],
    minInvestmentHistory: 'Prefer 5+ years; document shorter histories explicitly with limitations.',
    requiredDocumentation: [
      'Official fund factsheet',
      'Key Information Document (KID/KIID)',
      'Verified NAV series',
      'Fee / OCF disclosure',
      'Dated UK distribution/accessibility evidence',
    ],
    linkedStrategyIds: [],
    researchConsiderations: [
      'Appropriate investment accessibility',
      'Documented share class',
      'Verified fund identity',
      'Available fund factsheet',
      'Appropriate performance history',
      'Identifiable benchmark',
      'Transparent investment charges',
      'Documented currency exposure',
      'Appropriate liquidity',
      'Comparable investment mandate',
    ],
    targetStrategyRange: '15–25 genuine eligible strategies (target, not mandatory quota)',
    targetShortlistRange: '3–5 shortlisted candidates (future phases; no recommendation in Phase 1)',
    disclaimer:
      'Independent educational investment research project (Research in Progress). No sponsorship, partnership, endorsement, or employment by TAM Asset Management is implied. Not personal financial advice or KYC suitability.',
    isFlagship: true,
    updatedAt: nowIso,
  };

  return {
    ...baseMandate,
    versions: [
      {
        version: 1,
        createdAt: nowIso,
        changeSummary: 'Initial Phase 1 flagship mandate assumptions established (GBP reporting currency).',
        snapshot: { ...baseMandate },
      },
    ],
  };
}

export function createStarterCollections(nowIso: string = new Date().toISOString()): ResearchCollection[] {
  return [
    {
      collectionId: 'col-uk-india-universe',
      name: 'UK Investor India Equity Universe',
      description: 'Core working universe linked to the flagship India Equity Fund Selection for UK Investors mandate.',
      purpose: 'Organise verified candidate strategies for ongoing due diligence without purchasing them.',
      linkedMandateId: 'mandate-india-equity-uk',
      status: 'Active',
      analystNotes:
        'Empty by default until genuine verified instruments are retrieved from AMFI/MFapi.in or imported with provenance.',
      instruments: [],
      history: [
        {
          timestamp: nowIso,
          action: 'created',
          detail: 'Starter collection created (no fabricated records).',
        },
      ],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      collectionId: 'col-indian-equity',
      name: 'Indian Equity Funds',
      description: 'General Indian equity mutual funds and ETFs tracked for domestic and cross-border comparison.',
      purpose: 'Categorise verified Indian equity schemes retrieved via AMFI or manual research imports.',
      status: 'Active',
      instruments: [],
      history: [
        {
          timestamp: nowIso,
          action: 'created',
          detail: 'Starter collection created (no fabricated records).',
        },
      ],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createInitialResearchState(nowIso: string = new Date().toISOString()): ResearchWorkspaceState {
  return {
    strategies: [],
    shareClasses: [],
    listings: [],
    navSeries: {},
    mandates: [createFlagshipMandate(nowIso)],
    collections: createStarterCollections(nowIso),
    documents: [],
    notes: [],
    importBatches: [],
    preferences: { ...DEFAULT_RESEARCH_PREFERENCES },
    historicalFx: [],
    lastRefreshedAt: null,
    lastError: null,
  };
}

/**
 * Known genuine public AMFI scheme codes for optional one-click live verification
 * in the AMFI Search / Case Study workflows. No NAVs, fees, AUMs, or ISINs are hardcoded here.
 */
export const PUBLIC_AMFI_REFERENCE_SCHEMES: Array<{
  schemeCode: string;
  label: string;
  note: string;
}> = [
  {
    schemeCode: '122639',
    label: 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth',
    note: 'Live NAV & history fetched on demand from api.mfapi.in',
  },
  {
    schemeCode: '120716',
    label: 'UTI Nifty 50 Index Fund - Direct Plan - Growth',
    note: 'Live NAV & history fetched on demand from api.mfapi.in',
  },
  {
    schemeCode: '118989',
    label: 'HDFC Mid-Cap Opportunities Fund - Direct Plan - Growth',
    note: 'Live NAV & history fetched on demand from api.mfapi.in',
  },
  {
    schemeCode: '120503',
    label: 'Axis ELSS Tax Saver Fund - Direct Plan - Growth',
    note: 'Live NAV & history fetched on demand from api.mfapi.in',
  },
];

/**
 * Isolated read-only Public Research Case Study dataset (Research in Progress).
 * Contains zero personal data, zero fabricated NAVs/returns/fees, and zero private notes.
 * Reviewers can click "Load Live AMFI Data" inside the case study or explore the mandate,
 * methodology, and source documentation immediately.
 */
export function createPublicCaseStudyDemoState(
  nowIso: string = '2026-12-28T00:00:00.000Z'
): ResearchWorkspaceState {
  const flagship = createFlagshipMandate(nowIso);
  const docs: ResearchDocument[] = [
    {
      documentId: 'doc-public-amfi-portal',
      title: 'AMFI Official NAV Portal & Scheme Directory',
      category: 'Investment Research Report',
      linkedMandateId: flagship.mandateId,
      officialSource: 'Association of Mutual Funds in India (AMFI)',
      sourceUrl: 'https://www.amfiindia.com/',
      publicationDate: '2026-12-28',
      reportingPeriod: 'Ongoing Daily',
      retrievalDate: nowIso.split('T')[0],
      verificationStatus: 'verified_official_disclosure',
      version: '1.0',
      analystNotes:
        'Public official portal for Indian mutual fund NAV verification. No restricted documents are republished inside FinSight.',
      isPrivate: false,
      extractedEvidence: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      documentId: 'doc-public-fca-handbook',
      title: 'UK Financial Conduct Authority — Recognised Overseas Schemes Reference',
      category: 'Investment Research Report',
      linkedMandateId: flagship.mandateId,
      officialSource: 'Financial Conduct Authority (UK)',
      sourceUrl: 'https://www.fca.org.uk/firms/recognised-overseas-investment-exchanges-and-schemes',
      reportingPeriod: 'Ongoing Reference',
      retrievalDate: nowIso.split('T')[0],
      verificationStatus: 'verified_official_disclosure',
      version: '1.0',
      analystNotes:
        'Used to remind analysts that UCITS status or GBP share class currency alone does not prove UK investor accessibility.',
      isPrivate: false,
      extractedEvidence: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    strategies: [],
    shareClasses: [],
    listings: [],
    navSeries: {},
    mandates: [flagship],
    collections: createStarterCollections(nowIso),
    documents: docs,
    notes: [
      {
        noteId: 'note-demo-status',
        mandateId: flagship.mandateId,
        author: 'FinSight Research',
        content:
          'Public Case Study Status: Research in Progress. Zero synthetic returns, fees, or AUM figures are pre-loaded. Use "Add from AMFI (Live)" inside Fund Universe to inspect real live Indian mutual fund NAV series directly from api.mfapi.in without creating a portfolio holding or signing in.',
        createdAt: nowIso,
      },
    ],
    importBatches: [],
    preferences: { ...DEFAULT_RESEARCH_PREFERENCES },
    historicalFx: [],
    lastRefreshedAt: null,
    lastError: null,
  };
}

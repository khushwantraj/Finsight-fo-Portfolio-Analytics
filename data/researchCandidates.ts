import type {
  ResearchCandidateLead,
  ResearchProjectMetadata,
  StressPeriodWindow,
} from '../types/research';

/**
 * Flagship Independent Educational Investment Research Project Metadata (Section 2).
 * Completely independent from TAM Asset Management and all third-party institutions.
 */
export const FLAGSHIP_RESEARCH_PROJECT: ResearchProjectMetadata = {
  title: 'India Equity Fund Selection for UK Investors',
  subtitle:
    'An Independent Assessment of Indian Equity Investment Strategies for Potential Inclusion in a GBP-Denominated Multi-Asset Portfolio.',
  author: 'Khushwant Rajpurohit',
  researchType: 'Independent Educational Investment Research',
  reportingCurrency: 'GBP',
  geography: 'India',
  assetClass: 'Equities',
  horizon: 'Five years or longer',
  targetInvestor:
    'A hypothetical UK-based investor accessing an appropriate investment share class through an eligible distribution channel.',
  primaryQuestion:
    'Which accessible Indian equity investment strategy offers the most compelling combination of investment process, long-term performance, downside protection, cost efficiency, portfolio diversification, performance consistency and implementation suitability for a hypothetical UK-based multi-asset portfolio?',
  secondaryQuestions: [
    'Have actively managed Indian equity funds historically generated sufficient additional returns to justify their higher costs?',
    'How consistent is historical benchmark outperformance across different market conditions?',
    'How materially has GBP/INR currency movement affected investment outcomes?',
    'Which strategies have demonstrated stronger historical downside protection?',
    'Are historical returns concentrated in a small number of exceptional periods?',
    'Are investment results explained by broader market exposure, sector allocation, investment style or potentially manager-specific decisions?',
    'How concentrated are underlying portfolios?',
    'How sensitive is fund selection to changes in the research methodology?',
    'Which shortlisted strategies deserve further qualitative and operational due diligence?',
    'What information would an investment analyst need before supporting a final investment recommendation?',
  ],
  independenceDisclaimer:
    'Independent educational investment research prepared by Khushwant Rajpurohit. FinSight is completely independent from TAM Asset Management and all other investment institutions. Nothing herein implies sponsorship, affiliation, endorsement, employment, or an official mandate, and nothing constitutes personalised investment advice.',
};

/**
 * Preliminary discovery leads ONLY (Section 5.1).
 * Zero fabricated NAVs, returns, ISINs, OCFs, AUMs, or UK accessibility assertions.
 * Every lead MUST be independently verified against official fund documentation before entry.
 */
export function createPreliminaryDiscoveryLeads(
  nowIso: string = '2027-01-02T00:00:00.000Z'
): ResearchCandidateLead[] {
  return [
    {
      leadId: 'lead-jupiter-india',
      candidateName: 'Jupiter India Fund',
      expectedProvider: 'Jupiter Asset Management (to verify)',
      expectedStructure: 'UK OEIC / Unit Trust (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Pending verification of active share class, ISIN, current OCF, and official factsheet.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-fssa-indian-subcontinent',
      candidateName: 'FSSA Indian Subcontinent Fund',
      expectedProvider: 'First Sentier Investors / FSSA (to verify)',
      expectedStructure: 'UK OEIC / ICVC / UCITS (to verify)',
      expectedFocus: 'Active Indian Subcontinent Equity',
      verificationStatus: 'unverified_lead',
      isBroadRegionalMandate: true,
      mandateFitNote:
        'Mandate-difference disclosure required: broader Indian Subcontinent scope cannot enter an India-only peer group without explicit disclosure.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-gs-india-equity',
      candidateName: 'Goldman Sachs India Equity Portfolio',
      expectedProvider: 'Goldman Sachs Asset Management (to verify)',
      expectedStructure: 'UCITS SICAV (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify UK distributor status (FCA OFR / recognised scheme), reporting share class, and KIID.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-franklin-india',
      candidateName: 'Franklin India Fund',
      expectedProvider: 'Franklin Templeton (to verify)',
      expectedStructure: 'UCITS SICAV (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify official share class currency, hedging status, and current UK platform eligibility.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-hsbc-indian-equity',
      candidateName: 'HSBC Indian Equity Fund',
      expectedProvider: 'HSBC Asset Management (to verify)',
      expectedStructure: 'UCITS SICAV (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Confirm continued existence, legal structure, benchmark, and verified fee schedule.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-fidelity-india-focus',
      candidateName: 'Fidelity India Focus Fund',
      expectedProvider: 'Fidelity International (to verify)',
      expectedStructure: 'UCITS SICAV (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify share class ISIN, ongoing charges, transaction costs, and UK accessibility documentation.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-invesco-india-equity',
      candidateName: 'Invesco India Equity Fund',
      expectedProvider: 'Invesco (to verify)',
      expectedStructure: 'UCITS SICAV (to verify)',
      expectedFocus: 'Active India Equity',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify active status, portfolio manager tenure, benchmark, and UK distribution evidence.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-ishares-msci-india',
      candidateName: 'iShares MSCI India UCITS ETF',
      expectedProvider: 'BlackRock / iShares (to verify)',
      expectedStructure: 'UCITS ETF (to verify)',
      expectedFocus: 'Passive India Large/Mid Cap (MSCI India)',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify LSE ticker quote unit (GBX vs GBP vs USD), physical vs synthetic replication, and TER.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-franklin-ftse-india',
      candidateName: 'Franklin FTSE India UCITS ETF',
      expectedProvider: 'Franklin Templeton (to verify)',
      expectedStructure: 'UCITS ETF (to verify)',
      expectedFocus: 'Passive India Large/Mid Cap (FTSE India)',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Confirm index methodology differences versus MSCI India and verify LSE trading spread.',
      updatedAt: nowIso,
    },
    {
      leadId: 'lead-xtrackers-msci-india-swap',
      candidateName: 'Xtrackers MSCI India Swap UCITS ETF',
      expectedProvider: 'DWS / Xtrackers (to verify)',
      expectedStructure: 'Synthetic Swap UCITS ETF (to verify)',
      expectedFocus: 'Passive India Equity (Swap Replication)',
      verificationStatus: 'unverified_lead',
      mandateFitNote: 'Verify counterparty risk disclosures, swap fee drag, tax-treaty implications, and UK eligibility.',
      updatedAt: nowIso,
    },
  ];
}

/**
 * Verified calendar reference stress periods for historical drawdown research (Section 11.5).
 * No returns are pre-filled; strategies launched after a window display "Not Available".
 */
export const DEFAULT_STRESS_PERIODS: StressPeriodWindow[] = [
  {
    id: 'stress-gfc',
    label: 'Global Financial Crisis (2008)',
    startDate: '2007-10-01',
    endDate: '2009-03-31',
    description: 'Global credit contraction and equity market drawdown.',
    verificationNote: 'Standard reference window; no fund returns are backfilled prior to inception.',
  },
  {
    id: 'stress-covid',
    label: 'COVID-19 Market Shock (Q1 2020)',
    startDate: '2020-02-01',
    endDate: '2020-04-30',
    description: 'Rapid pandemic-driven global equity sell-off and initial rebound.',
    verificationNote: 'Verified calendar period; requires actual NAV observations covering Feb–Apr 2020.',
  },
  {
    id: 'stress-rate-hike',
    label: 'Inflation & Rate Tightening (2022)',
    startDate: '2022-01-01',
    endDate: '2022-10-31',
    description: 'Global monetary policy tightening cycle and growth-to-value rotation.',
    verificationNote: 'Verified calendar period; evaluates GBP/INR translation alongside equity drawdown.',
  },
  {
    id: 'stress-india-pullback',
    label: 'India Equity Consolidation (2024–2025)',
    startDate: '2024-09-27',
    endDate: '2025-03-31',
    description: 'Foreign institutional outflow and Indian equity valuation pullback window.',
    verificationNote: 'Analyst-editable reference window; verify exact peak/trough dates against selected benchmark.',
  },
];

export const RESEARCH_SOURCE_HIERARCHY: Array<{ rank: number; source: string; notes: string }> = [
  { rank: 1, source: 'Official fund provider documents', notes: 'Primary authoritative disclosures.' },
  { rank: 2, source: 'Official fund factsheets', notes: 'Monthly / quarterly share-class factsheets.' },
  { rank: 3, source: 'Official annual and interim reports', notes: 'Audited accounts, full holdings, turnover.' },
  { rank: 4, source: 'Official KID or KIID documents', notes: 'OCF, transaction costs, SRRI/SRI risk scale.' },
  { rank: 5, source: 'Official prospectuses', notes: 'Legal structure, mandate restrictions, hedging policy.' },
  { rank: 6, source: 'Official fund holdings disclosures', notes: 'Point-in-time dated position weights.' },
  { rank: 7, source: 'Official benchmark provider documents', notes: 'MSCI / NSE / FTSE index methodologies.' },
  { rank: 8, source: 'Relevant regulator information', notes: 'FCA / SEBI / Central Bank of Ireland registers.' },
  { rank: 9, source: 'Authorised financial data providers', notes: 'ECB Frankfurter FX, AMFI India NAV, licensed feeds.' },
  { rank: 10, source: 'Analyst-verified secondary research', notes: 'Must be explicitly labelled and cross-checked.' },
];

export const WORKSPACE_MODE_LABELS = {
  PUBLIC_READ_ONLY: 'PUBLIC RESEARCH — READ ONLY',
  SANDBOX_TEMP: 'RESEARCH SANDBOX — TEMPORARY SESSION',
  PRIVATE_EDITABLE: 'PRIVATE ANALYST WORKSPACE — EDITABLE',
} as const;

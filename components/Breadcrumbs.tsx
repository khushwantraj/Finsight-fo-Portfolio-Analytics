import React from 'react';
import type { Page } from '../types';

interface BreadcrumbsProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
}

const PAGE_META: Record<Page, { section: string; label: string }> = {
  homepage: { section: 'Overview', label: 'Home' },
  dashboard: { section: 'Overview', label: 'Executive Dashboard' },
  watchlist: { section: 'Portfolio & Research', label: 'Watchlists' },
  investments: { section: 'Portfolio & Research', label: 'Portfolio & Analytics' },
  inflation: { section: 'Personal Finance', label: 'Spending & Inflation' },
  realityCheck: { section: 'Portfolio & Research', label: 'Reality Check' },
  trajectory3d: { section: 'Portfolio & Research', label: '3D Wealth Terrain' },
  ai: { section: 'Portfolio & Research', label: 'FinSight AI Research' },
  tools: { section: 'Personal Finance', label: 'Financial Tools' },
  dataQuality: { section: 'Governance & Identity', label: 'Data Quality Centre' },
  kyc: { section: 'Governance & Identity', label: 'KYC & Google Forms' },
  account: { section: 'Governance & Identity', label: 'Account & Security' },
  researchOverview: { section: 'FinSight Research', label: 'Research Overview' },
  researchShowcase: { section: 'FinSight Research', label: 'Public Research Showcase' },
  fundUniverse: { section: 'FinSight Research', label: 'Fund Universe' },
  fundDetail: { section: 'FinSight Research', label: 'Fund Overview' },
  quantitativeScreener: { section: 'FinSight Research', label: 'Quantitative Screener' },
  screeningResults: { section: 'FinSight Research', label: 'Screening Results' },
  researchShortlist: { section: 'FinSight Research', label: 'Research Shortlist' },
  sensitivityAnalysis: { section: 'FinSight Research', label: 'Sensitivity Analysis' },
  researchMandates: { section: 'FinSight Research', label: 'Investment Mandates' },
  researchCollections: { section: 'FinSight Research', label: 'Research Collections' },
  researchDocuments: { section: 'FinSight Research', label: 'Research Documents' },
  researchDataQuality: { section: 'FinSight Research', label: 'Data Quality Centre' },
  researchMethodology: { section: 'FinSight Research', label: 'Financial Methodology' },
  researchSettings: { section: 'FinSight Research', label: 'Research Settings' },
  fundComparison: { section: 'FinSight Research', label: 'Fund Comparison' },
  researchEvidence: { section: 'FinSight Research', label: 'Evidence Tracker' },
  researchFindings: { section: 'FinSight Research', label: 'Findings & DDQs' },
  researchReport: { section: 'FinSight Research', label: 'Report & Workbook' },
};

const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ activePage, setActivePage }) => {
  const meta = PAGE_META[activePage] || { section: 'Workspace', label: activePage };
  const isResearch = meta.section === 'FinSight Research';

  return (
    <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 min-w-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E] whitespace-nowrap">
      <button
        type="button"
        onClick={() => setActivePage(isResearch ? 'researchOverview' : 'dashboard')}
        className="hover:text-[#9A3412] dark:hover:text-[#EA580C] font-bold transition-colors shrink-0"
      >
        FinSight
      </button>
      <span aria-hidden="true" className="shrink-0">/</span>
      <span className="truncate">{meta.section}</span>
      <span aria-hidden="true" className="shrink-0">/</span>
      <span className="font-bold text-[#1C1D1F] dark:text-[#F3EFE6] truncate">{meta.label}</span>
    </nav>
  );
};

export default Breadcrumbs;

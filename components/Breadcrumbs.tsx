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
};

const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ activePage, setActivePage }) => {
  const meta = PAGE_META[activePage] || { section: 'Workspace', label: activePage };

  return (
    <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <button
        type="button"
        onClick={() => setActivePage('dashboard')}
        className="hover:text-slate-900 dark:hover:text-white font-medium transition-colors"
      >
        FinSight
      </button>
      <span aria-hidden="true">/</span>
      <span className="text-slate-400 dark:text-slate-500">{meta.section}</span>
      <span aria-hidden="true">/</span>
      <span className="font-semibold text-slate-800 dark:text-slate-200">{meta.label}</span>
    </nav>
  );
};

export default Breadcrumbs;

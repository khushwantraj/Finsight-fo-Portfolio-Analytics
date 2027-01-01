import React from 'react';
import type { Page, WorkspaceMode } from '../types';
import { XMarkIcon } from './Icons';
import WorkspaceSwitcher from './research/WorkspaceSwitcher';

interface MobileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activePage: Page;
  setActivePage: (page: Page) => void;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
}

const personalNavItems: { page: Page; label: string; icon: string }[] = [
  { page: 'homepage', label: 'Broadside Home', icon: 'article' },
  { page: 'dashboard', label: 'Executive Dashboard', icon: 'space_dashboard' },
  { page: 'investments', label: 'Portfolio', icon: 'pie_chart' },
  { page: 'watchlist', label: 'Watchlists', icon: 'visibility' },
  { page: 'inflation', label: 'Inflation & Budgets', icon: 'trending_up' },
  { page: 'realityCheck', label: 'Reality Check', icon: 'query_stats' },
  { page: 'trajectory3d', label: '3D Trajectory', icon: 'view_in_ar' },
  { page: 'ai', label: 'FinSight AI', icon: 'auto_awesome' },
  { page: 'tools', label: 'Financial Tools', icon: 'calculate' },
  { page: 'dataQuality', label: 'Data Quality Centre', icon: 'verified_user' },
  { page: 'kyc', label: 'KYC & Google Forms', icon: 'badge' },
  { page: 'account', label: 'Account', icon: 'manage_accounts' },
];

const researchNavItems: { page: Page; label: string; icon: string }[] = [
  { page: 'homepage', label: 'Broadside Home', icon: 'article' },
  { page: 'researchShowcase', label: 'Public Research Showcase', icon: 'public' },
  { page: 'researchOverview', label: 'Research Overview', icon: 'analytics' },
  { page: 'fundUniverse', label: 'Fund Universe', icon: 'travel_explore' },
  { page: 'quantitativeScreener', label: 'Quantitative Screener', icon: 'filter_alt' },
  { page: 'screeningResults', label: 'Screening Results', icon: 'bar_chart' },
  { page: 'sensitivityAnalysis', label: 'Sensitivity Analysis', icon: 'grid_on' },
  { page: 'researchShortlist', label: 'Research Shortlist', icon: 'star' },
  { page: 'researchMethodology', label: 'Financial Methodology', icon: 'menu_book' },
  { page: 'researchMandates', label: 'Investment Mandates', icon: 'assignment' },
  { page: 'researchCollections', label: 'Research Collections', icon: 'folder_special' },
  { page: 'researchDocuments', label: 'Research Documents', icon: 'description' },
  { page: 'researchDataQuality', label: 'Research Data Quality', icon: 'fact_check' },
  { page: 'researchSettings', label: 'Research Settings', icon: 'tune' },
];

const MobileSidebar: React.FC<MobileSidebarProps> = ({
  isOpen,
  onClose,
  activePage,
  setActivePage,
  workspaceMode,
  onSwitchWorkspace,
}) => {
  const navItems = workspaceMode === 'research' ? researchNavItems : personalNavItems;
  const handleLinkClick = (page: Page) => {
    setActivePage(page);
    onClose();
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-[#1C1D1F]/55 backdrop-blur-sm transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 left-0 z-50 flex h-full w-72 flex-col border-r-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-[#F7F5F0] dark:bg-[#141416] p-5 transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full shadow-none pointer-events-none invisible'
        }`}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? 'true' : undefined}
        aria-hidden={!isOpen}
        aria-labelledby="sidebar-title"
      >
        <div className="flex items-center justify-between border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/60 pb-4">
          <h2 id="sidebar-title" className="font-serif text-3xl font-bold tracking-[-0.03em] leading-none text-[#1C1D1F] dark:text-[#F3EFE6]">
            Fin<em className="font-semibold text-[#9A3412] dark:text-[#EA580C]">Sight</em>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-none border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 p-1 text-[#1C1D1F] dark:text-[#F3EFE6] hover:bg-[#1C1D1F] hover:text-[#F7F5F0]"
          >
            <XMarkIcon className="h-5 w-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <div className="mt-4">
          <WorkspaceSwitcher
            workspaceMode={workspaceMode}
            onSwitchWorkspace={(mode) => {
              onSwitchWorkspace(mode);
              onClose();
            }}
          />
        </div>
        <p className={`mt-4 mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${workspaceMode === 'research' ? 'text-[#0F4C81] dark:text-sky-400' : 'text-[#9A3412] dark:text-[#EA580C]'}`}>
          {workspaceMode === 'research' ? 'FinSight Research' : 'Index of Registers'}
        </p>
        <nav className="flex-1 overflow-y-auto">
          <ul className="space-y-1">
            {navItems.map(({ page, label }) => {
              const isActive = activePage === page;
              return (
                <li key={page}>
                  <button
                    type="button"
                    onClick={() => handleLinkClick(page)}
                    className={`w-full flex items-center gap-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'text-[#1C1D1F] dark:text-[#F3EFE6] font-bold'
                        : 'text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`font-mono text-xs text-[#9A3412] dark:text-[#EA580C] ${isActive ? 'opacity-100' : 'opacity-0'}`}
                    >
                      →
                    </span>
                    <span className="font-serif text-xl leading-snug">{label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </>
  );
};

export default MobileSidebar;
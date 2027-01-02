import React from 'react';
import type { Page, WorkspaceMode } from '../types';
import WorkspaceSwitcher from './research/WorkspaceSwitcher';

interface SidebarProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isDemoSandbox?: boolean;
  isResearchDemoMode?: boolean;
  watchlistCount?: number;
  researchStrategyCount?: number;
  fxUsdToInr?: number | null;
}

interface SidebarSection {
  title: string;
  items: { page: Page; label: string; icon: string; badge?: string }[];
}

const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  setActivePage,
  workspaceMode,
  onSwitchWorkspace,
  collapsed,
  onToggleCollapse,
  isDemoSandbox = false,
  isResearchDemoMode = false,
  watchlistCount = 0,
  researchStrategyCount = 0,
  fxUsdToInr = null,
}) => {
  const personalSections: SidebarSection[] = [
    {
      title: 'Overview',
      items: [
        { page: 'homepage', label: 'Broadside Home', icon: 'article' },
        { page: 'dashboard', label: 'Executive Dashboard', icon: 'space_dashboard' },
      ],
    },
    {
      title: 'Portfolio & Watchlists',
      items: [
        { page: 'investments', label: 'Portfolio', icon: 'pie_chart' },
        {
          page: 'watchlist',
          label: 'Watchlists',
          icon: 'visibility',
          badge: watchlistCount > 0 ? String(watchlistCount) : undefined,
        },
        { page: 'realityCheck', label: 'Reality Check', icon: 'query_stats' },
        { page: 'trajectory3d', label: '3D Trajectory', icon: 'view_in_ar' },
        { page: 'ai', label: 'FinSight AI', icon: 'auto_awesome' },
      ],
    },
    {
      title: 'Personal Finance',
      items: [
        { page: 'inflation', label: 'Inflation & Budgets', icon: 'trending_up' },
        { page: 'tools', label: 'Financial Tools', icon: 'calculate' },
      ],
    },
    {
      title: 'Governance & Identity',
      items: [
        { page: 'dataQuality', label: 'Data Quality', icon: 'verified_user' },
        { page: 'kyc', label: 'KYC & Google Forms', icon: 'badge' },
        { page: 'account', label: 'Account', icon: 'manage_accounts' },
      ],
    },
  ];

  const researchSections: SidebarSection[] = [
    {
      title: 'Workspace',
      items: [
        { page: 'homepage', label: 'Broadside Home', icon: 'article' },
        { page: 'researchShowcase', label: 'Public Research Showcase', icon: 'public' },
        { page: 'researchOverview', label: 'Research Overview', icon: 'analytics' },
      ],
    },
    {
      title: 'Universe & Evidence',
      items: [
        {
          page: 'fundUniverse',
          label: 'Fund Universe',
          icon: 'travel_explore',
          badge: researchStrategyCount > 0 ? String(researchStrategyCount) : undefined,
        },
        { page: 'researchEvidence', label: 'Evidence Tracker', icon: 'checklist' },
        { page: 'researchMandates', label: 'Investment Mandates', icon: 'assignment' },
        { page: 'researchCollections', label: 'Research Collections', icon: 'folder_special' },
        { page: 'researchDocuments', label: 'Research Documents', icon: 'description' },
      ],
    },
    {
      title: 'Screening & Phase 3',
      items: [
        { page: 'quantitativeScreener', label: 'Quantitative Screener', icon: 'filter_alt' },
        { page: 'screeningResults', label: 'Screening Results', icon: 'bar_chart' },
        { page: 'fundComparison', label: 'Fund Comparison', icon: 'compare_arrows' },
        { page: 'sensitivityAnalysis', label: 'Sensitivity Analysis', icon: 'grid_on' },
        { page: 'researchShortlist', label: 'Research Shortlist', icon: 'star' },
        { page: 'researchFindings', label: 'Findings & DDQs', icon: 'rate_review' },
        { page: 'researchReport', label: 'Report & Workbook', icon: 'summarize' },
        { page: 'researchMethodology', label: 'Financial Methodology', icon: 'menu_book' },
      ],
    },
    {
      title: 'Governance',
      items: [
        { page: 'researchDataQuality', label: 'Research Data Quality', icon: 'fact_check' },
        { page: 'dataQuality', label: 'Central Providers', icon: 'verified_user' },
        { page: 'researchSettings', label: 'Research Settings', icon: 'tune' },
      ],
    },
  ];

  const sections = workspaceMode === 'research' ? researchSections : personalSections;

  return (
    <aside
      aria-label="Workspace sidebar"
      className={`hidden md:flex flex-col shrink-0 border-r border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 bg-[#F7F5F0] dark:bg-[#141416] transition-[width] duration-200 print:hidden ${
        collapsed ? 'w-[72px]' : 'w-64'
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 px-4">
        <button
          type="button"
          onClick={() => setActivePage('homepage')}
          className="flex items-baseline gap-1 overflow-hidden text-left"
          aria-label="Go to FinSight Home"
        >
          {collapsed ? (
            <span className="font-serif text-2xl font-bold tracking-tight text-[#1C1D1F] dark:text-[#F3EFE6]">
              F<em className="text-[#9A3412] dark:text-[#EA580C]">S</em>
            </span>
          ) : (
            <span className="font-serif text-[2rem] font-bold tracking-[-0.03em] leading-none text-[#1C1D1F] dark:text-[#F3EFE6] whitespace-nowrap">
              Fin<em className="font-semibold text-[#9A3412] dark:text-[#EA580C]">Sight</em>
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-none p-1.5 text-[#5A5D64] hover:bg-[#EFECE5] hover:text-[#1C1D1F] dark:text-[#A8A29E] dark:hover:bg-[#232428] dark:hover:text-[#F3EFE6]"
        >
          <span className="material-symbols-outlined text-[19px]">
            {collapsed ? 'dock_to_right' : 'dock_to_left'}
          </span>
        </button>
      </div>

      {!collapsed && (
        <div className="px-4 pt-4">
          <WorkspaceSwitcher
            workspaceMode={workspaceMode}
            onSwitchWorkspace={onSwitchWorkspace}
          />
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-5 custom-scrollbar">
        {!collapsed && (
          <p className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] border-b border-[#1C1D1F]/10 dark:border-[#F3EFE6]/10 pb-2 ${workspaceMode === 'research' ? 'text-[#0F4C81] dark:text-sky-400' : 'text-[#9A3412] dark:text-[#EA580C]'}`}>
            {workspaceMode === 'research'
              ? activePage === 'researchShowcase'
                ? 'PUBLIC RESEARCH — READ ONLY'
                : isResearchDemoMode
                  ? 'RESEARCH SANDBOX — TEMPORARY'
                  : 'PRIVATE ANALYST WORKSPACE'
              : 'Index of Registers'}
          </p>
        )}

        {sections.map((section) => (
          <div key={section.title}>
            {!collapsed && (
              <p className="mb-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#5A5D64] dark:text-[#A8A29E]">
                {section.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = activePage === item.page;
                return (
                  <li key={item.page}>
                    <button
                      type="button"
                      onClick={() => setActivePage(item.page)}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 py-1.5 text-left transition-colors rounded-none ${
                        isActive
                          ? 'text-[#1C1D1F] dark:text-[#F3EFE6] font-bold'
                          : 'text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]'
                      } ${collapsed ? 'justify-center px-0' : 'px-1.5'}`}
                    >
                      {collapsed ? (
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            isActive ? 'text-[#9A3412] dark:text-[#EA580C]' : ''
                          }`}
                        >
                          {item.icon}
                        </span>
                      ) : (
                        <>
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="font-mono text-xs text-[#9A3412] dark:text-[#EA580C] shrink-0"
                            >
                              →
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="font-mono text-xs opacity-0 shrink-0"
                            >
                              →
                            </span>
                          )}
                          <span className="font-serif text-[1.12rem] leading-snug truncate flex-1">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#1C1D1F] dark:text-[#F3EFE6]">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 p-4 space-y-2.5">
          {isDemoSandbox && (
            <div className="rounded-none border border-[#9A3412] dark:border-[#EA580C] bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-3 py-2 text-[#7C2D12] dark:text-[#FDBA74]">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                Demo Sandbox Active
              </p>
              <p className="mt-0.5 font-sans text-[11px] opacity-90">
                Isolated from real portfolio.
              </p>
            </div>
          )}
          <div className="font-mono text-[10px] leading-relaxed text-[#5A5D64] dark:text-[#A8A29E] uppercase tracking-[0.06em] tabular-nums">
            <p>MODE: {isDemoSandbox ? 'SANDBOX' : 'LIVE ENGINE'}</p>
            <p>
              SPOT PARITY: {fxUsdToInr ? `₹${fxUsdToInr.toFixed(2)}` : 'UNSYNCED'}
            </p>
            <p>CLEARING: SEBI AMFI</p>
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;

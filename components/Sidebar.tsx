import React from 'react';
import type { Page } from '../types';

interface SidebarProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isDemoSandbox?: boolean;
  watchlistCount?: number;
}

interface SidebarSection {
  title: string;
  items: { page: Page; label: string; icon: string; badge?: string }[];
}

const FINSIGHT_CIRCULAR_LOGO_BASE64 = `data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiMwQjE0MjYiLz4KPHBhdGggZD0iTTEzIDI2SDE4VjM2SDEzVjI2WiIgZmlsbD0iIzI1NjNFQiIvPgo8cGF0aCBkPSJNMjEgMjBIMjZWMzZIMjFWMjBaIiBmaWxsPSIjM0I4MkY2Ii8+CjxwYXRoIGQ9Ik0yOSAxMkgzNFYzNkgyOVYxMloiIGZpbGw9IiMwNTk2NjkiLz4KPC9zdmc+`;

const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  setActivePage,
  collapsed,
  onToggleCollapse,
  isDemoSandbox = false,
  watchlistCount = 0,
}) => {
  const sections: SidebarSection[] = [
    {
      title: 'Overview',
      items: [
        { page: 'dashboard', label: 'Dashboard', icon: 'space_dashboard' },
      ],
    },
    {
      title: 'Portfolio & Research',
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

  return (
    <aside
      aria-label="Workspace sidebar"
      className={`hidden md:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1426] transition-[width] duration-200 print:hidden ${
        collapsed ? 'w-[72px]' : 'w-64'
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-800 px-3.5">
        <button
          type="button"
          onClick={() => setActivePage('homepage')}
          className="flex items-center gap-2.5 overflow-hidden text-left"
          aria-label="Go to FinSight Home"
        >
          <img src={FINSIGHT_CIRCULAR_LOGO_BASE64} alt="FinSight" className="h-8 w-8 shrink-0" />
          {!collapsed && (
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Fin<span className="text-[#2563EB] dark:text-[#3B82F6]">Sight</span>
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <span className="material-symbols-outlined text-[20px]">
            {collapsed ? 'dock_to_right' : 'dock_to_left'}
          </span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5 custom-scrollbar">
        {sections.map((section) => (
          <div key={section.title}>
            {!collapsed && (
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {section.title}
              </p>
            )}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const isActive = activePage === item.page;
                return (
                  <li key={item.page}>
                    <button
                      type="button"
                      onClick={() => setActivePage(item.page)}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#162238] dark:hover:text-white'
                      } ${collapsed ? 'justify-center' : ''}`}
                    >
                      <span className="material-symbols-outlined text-[20px] shrink-0">
                        {item.icon}
                      </span>
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          {item.badge && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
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
        <div className="border-t border-slate-200 dark:border-slate-800 p-3">
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              isDemoSandbox
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-[#111B2E] dark:text-slate-400'
            }`}
          >
            <p className="font-semibold">
              {isDemoSandbox ? 'Demo Sandbox Active' : 'Verified Engine'}
            </p>
            <p className="mt-0.5 text-[11px] opacity-90">
              {isDemoSandbox
                ? 'Isolated from real portfolio.'
                : 'Deterministic calculations active.'}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;

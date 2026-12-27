import React from 'react';
import type { Page } from '../types';
import { XMarkIcon } from './Icons';

interface MobileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activePage: Page;
  setActivePage: (page: Page) => void;
}

const FINSIGHT_CIRCULAR_LOGO_BASE64 = `data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiMwQjE0MjYiLz4KPHBhdGggZD0iTTEzIDI2SDE4VjM2SDEzVjI2WiIgZmlsbD0iIzI1NjNFQiIvPgo8cGF0aCBkPSJNMjEgMjBIMjZWMzZIMjFWMjBaIiBmaWxsPSIjM0I4MkY2Ii8+CjxwYXRoIGQ9Ik0yOSAxMkgzNFYzNkgyOVYxMloiIGZpbGw9IiMwNTk2NjkiLz4KPC9zdmc+`;

const navItems: { page: Page; label: string; icon: string }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: 'space_dashboard' },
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

const MobileSidebar: React.FC<MobileSidebarProps> = ({
  isOpen,
  onClose,
  activePage,
  setActivePage,
}) => {
  const handleLinkClick = (page: Page) => {
    setActivePage(page);
    onClose();
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 left-0 z-50 flex h-full w-72 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1426] p-4 shadow-xl transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sidebar-title"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <img src={FINSIGHT_CIRCULAR_LOGO_BASE64} alt="FinSight logo" className="h-8 w-8" />
            <h2 id="sidebar-title" className="text-lg font-bold text-slate-900 dark:text-white">
              Fin<span className="text-[#2563EB] dark:text-[#3B82F6]">Sight</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <XMarkIcon className="h-6 w-6" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto mt-4">
          <ul className="space-y-1">
            {navItems.map(({ page, label, icon }) => {
              const isActive = activePage === page;
              return (
                <li key={page}>
                  <button
                    type="button"
                    onClick={() => handleLinkClick(page)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors ${
                      isActive
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#162238] font-medium'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">{icon}</span>
                    <span>{label}</span>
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
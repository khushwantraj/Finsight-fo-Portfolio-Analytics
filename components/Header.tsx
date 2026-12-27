import React, { useState } from 'react';
import type { Page, SupportedCurrency, ThemePreference, User } from '../types';
import MobileSidebar from './MobileSidebar';
import Breadcrumbs from './Breadcrumbs';

interface HeaderProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
  user: User;
  currency: SupportedCurrency;
  fxUsdToInr?: number | null;
  isDemoSandbox?: boolean;
  toggleCurrency: () => void;
  theme: ThemePreference;
  onCycleTheme: () => void;
  onOpenCommandPalette: () => void;
  isAuthenticated?: boolean;
  onSignIn?: () => void;
  showSidebarChrome?: boolean;
}

const FINSIGHT_CIRCULAR_LOGO_BASE64 = `data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiMwQjE0MjYiLz4KPHBhdGggZD0iTTEzIDI2SDE4VjM2SDEzVjI2WiIgZmlsbD0iIzI1NjNFQiIvPgo8cGF0aCBkPSJNMjEgMjBIMjZWMzZIMjFWMjBaIiBmaWxsPSIjM0I4MkY2Ii8+CjxwYXRoIGQ9Ik0yOSAxMkgzNFYzNkgyOVYxMloiIGZpbGw9IiMwNTk2NjkiLz4KPC9zdmc+`;

const THEME_ICON: Record<ThemePreference, string> = {
  light: 'light_mode',
  dark: 'dark_mode',
  system: 'contrast',
};

const Header: React.FC<HeaderProps> = ({
  activePage,
  setActivePage,
  user,
  currency,
  fxUsdToInr,
  isDemoSandbox = false,
  toggleCurrency,
  theme,
  onCycleTheme,
  onOpenCommandPalette,
  isAuthenticated = false,
  onSignIn,
  showSidebarChrome = false,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const avatarUrl =
    user.picture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=2563EB&color=fff&bold=true`;

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1426]/95 px-3 sm:px-5 backdrop-blur-sm print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="md:hidden rounded-md p-2 -ml-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Open main menu"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>

          {(!showSidebarChrome || activePage === 'homepage') && (
            <button
              type="button"
              onClick={() => setActivePage('homepage')}
              className="flex items-center gap-2 text-slate-900 dark:text-white rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
              data-preserve="true"
            >
              <img src={FINSIGHT_CIRCULAR_LOGO_BASE64} alt="FinSight logo" className="h-8 w-8" />
              <span className="text-lg font-bold tracking-tight">
                Fin<span className="text-[#2563EB] dark:text-[#3B82F6]">Sight</span>
              </span>
            </button>
          )}

          {showSidebarChrome && activePage !== 'homepage' && (
            <Breadcrumbs activePage={activePage} setActivePage={setActivePage} />
          )}

          {isDemoSandbox && (
            <span className="hidden xl:inline-flex items-center rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
              DEMO SANDBOX
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Global Search and Command Palette"
            className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111B2E] px-2.5 sm:px-3 h-9 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">search</span>
            <span className="hidden sm:inline">Search workspace...</span>
            <kbd className="hidden md:inline-block rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1426] px-1.5 py-0.5 font-mono text-[10px]">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleCurrency}
            aria-label={`Switch currency (currently ${currency})`}
            title={
              fxUsdToInr
                ? `ECB Spot: ₹${fxUsdToInr.toFixed(2)} / $1`
                : 'ECB USD/INR rate unsynced — click to retry sync before converting to USD'
            }
            className="flex h-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111B2E] px-2.5 font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {currency === 'INR' ? '₹ INR' : '$ USD'}
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`Switch theme (currently ${theme})`}
            title={`Theme: ${theme} (click to cycle Light / Dark / System)`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111B2E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">{THEME_ICON[theme]}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('dataQuality')}
            aria-label="Data Quality Status"
            title="Open Data Quality Centre"
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111B2E] text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
          </button>

          {activePage === 'homepage' && (
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className="hidden sm:flex h-9 items-center justify-center rounded-lg bg-[#2563EB] hover:bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors"
            >
              Open Workspace
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              isAuthenticated
                ? setActivePage('account')
                : onSignIn
                  ? onSignIn()
                  : setActivePage('account')
            }
            className="hidden sm:flex h-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#162238] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {isAuthenticated ? 'Account' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setActivePage('account')}
            aria-label={`Open account profile for ${user.name}`}
            className="h-9 w-9 shrink-0 rounded-full border border-slate-200 dark:border-slate-700 bg-cover bg-center"
            style={{ backgroundImage: `url("${avatarUrl}")` }}
          />
        </div>
      </header>

      <MobileSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activePage={activePage}
        setActivePage={setActivePage}
      />
    </>
  );
};

export default Header;
import React, { useState } from 'react';
import type { Page, SupportedCurrency, ThemePreference, User, WorkspaceMode } from '../types';
import type { ResearchCurrency } from '../types/research';
import MobileSidebar from './MobileSidebar';
import Breadcrumbs from './Breadcrumbs';
import WorkspaceSwitcher from './research/WorkspaceSwitcher';

interface HeaderProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  user: User;
  currency: SupportedCurrency;
  researchCurrency?: ResearchCurrency;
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

const THEME_ICON: Record<ThemePreference, string> = {
  light: 'light_mode',
  dark: 'dark_mode',
  system: 'contrast',
};

const Header: React.FC<HeaderProps> = ({
  activePage,
  setActivePage,
  workspaceMode,
  onSwitchWorkspace,
  user,
  currency,
  researchCurrency = 'GBP',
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
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=9A3412&color=F7F5F0&bold=true`;

  return (
    <>
      <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 bg-[#F7F5F0]/95 dark:bg-[#141416]/95 px-3 sm:px-6 lg:px-8 backdrop-blur-sm print:hidden">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="md:hidden rounded-none border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 p-1.5 text-[#1C1D1F] dark:text-[#F3EFE6] hover:bg-[#1C1D1F] hover:text-[#F7F5F0] dark:hover:bg-[#F3EFE6] dark:hover:text-[#141416]"
            aria-label="Open main menu"
          >
            <span className="material-symbols-outlined text-[20px]">menu</span>
          </button>

          {(!showSidebarChrome || activePage === 'homepage') && (
            <button
              type="button"
              onClick={() => setActivePage('homepage')}
              className="flex items-baseline gap-3 text-[#1C1D1F] dark:text-[#F3EFE6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412] shrink-0"
              data-preserve="true"
            >
              <span className="font-serif text-3xl sm:text-[2.15rem] font-bold tracking-[-0.03em] leading-none">
                Fin<em className="font-semibold text-[#9A3412] dark:text-[#EA580C]">Sight</em>
              </span>
              <span className="hidden xl:inline font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5D64] dark:text-[#A8A29E]">
                Quarterly Intelligence // Indian Capital &amp; Inflation Reserve
              </span>
            </button>
          )}

          {showSidebarChrome && activePage !== 'homepage' && (
            <Breadcrumbs activePage={activePage} setActivePage={setActivePage} />
          )}

          {isDemoSandbox && (
            <span className="hidden xl:inline-flex items-center rounded-none border border-[#9A3412] dark:border-[#EA580C] bg-[#FFF7ED] dark:bg-[#EA580C]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#9A3412] dark:text-[#FDBA74]">
              Demo Sandbox
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden xl:flex items-center">
            <WorkspaceSwitcher
              workspaceMode={workspaceMode}
              onSwitchWorkspace={onSwitchWorkspace}
              compact
            />
          </div>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Global Search and Command Palette"
            className="flex items-center gap-2 rounded-none border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 sm:px-3 h-9 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E] hover:border-[#1C1D1F] dark:hover:border-[#F3EFE6] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6] transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">search</span>
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden md:inline-block rounded-none border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 bg-[#F7F5F0] dark:bg-[#141416] px-1.5 py-0.5 font-mono text-[9px] tracking-normal text-[#1C1D1F] dark:text-[#F3EFE6]">
              Ctrl+K
            </kbd>
          </button>

          {workspaceMode === 'research' ? (
            <button
              type="button"
              onClick={() => setActivePage('researchSettings')}
              title="Research reporting currency is managed independently from Personal currency"
              className="flex h-9 items-center justify-center rounded-none border border-[#0F4C81]/60 dark:border-sky-400/60 bg-sky-50 dark:bg-sky-950/40 px-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F4C81] dark:text-sky-200"
            >
              {researchCurrency}
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleCurrency}
              aria-label={`Switch currency (currently ${currency})`}
              title={
                fxUsdToInr
                  ? `ECB Spot: ₹${fxUsdToInr.toFixed(2)} / $1`
                  : 'ECB USD/INR rate unsynced — click to retry sync before converting to USD'
              }
              className="flex h-9 items-center justify-center rounded-none border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] px-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.06em] tabular-nums text-[#1C1D1F] dark:text-[#F3EFE6] hover:border-[#1C1D1F] dark:hover:border-[#F3EFE6] hover:bg-[#EFECE5] dark:hover:bg-[#232428] transition-colors"
            >
              {currency === 'INR' ? '₹ INR' : '$ USD'}
            </button>
          )}

          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`Switch theme (currently ${theme})`}
            title={`Theme: ${theme} (click to cycle Light / Dark / System)`}
            className="flex h-9 w-9 items-center justify-center rounded-none border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] text-[#1C1D1F] dark:text-[#F3EFE6] hover:border-[#1C1D1F] dark:hover:border-[#F3EFE6] hover:bg-[#EFECE5] dark:hover:bg-[#232428] transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">{THEME_ICON[theme]}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('dataQuality')}
            aria-label="Data Quality Status"
            title="Open Data Quality Centre"
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-none border border-[#1C1D1F]/40 dark:border-[#F3EFE6]/30 bg-white dark:bg-[#1C1D20] text-[#9A3412] dark:text-[#EA580C] hover:border-[#9A3412] hover:bg-[#FFF7ED] dark:hover:bg-[#EA580C]/15 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
          </button>

          {activePage === 'homepage' && (
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className="hidden sm:flex h-9 items-center justify-center rounded-none border border-[#9A3412] dark:border-[#EA580C] bg-[#9A3412] dark:bg-[#EA580C] hover:bg-[#7C2D12] dark:hover:bg-[#C2410C] px-3.5 font-mono text-[11px] uppercase tracking-[0.08em] text-white transition-colors"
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
            className="hidden sm:flex h-9 items-center justify-center rounded-none border border-[#1C1D1F] dark:border-[#F3EFE6] bg-[#1C1D1F] dark:bg-[#F3EFE6] px-3.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#F7F5F0] dark:text-[#141416] hover:bg-[#2E3034] dark:hover:bg-white transition-colors"
          >
            {isAuthenticated ? 'Account' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setActivePage('account')}
            aria-label={`Open account profile for ${user.name}`}
            className="h-9 w-9 shrink-0 rounded-none border border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-cover bg-center"
            style={{ backgroundImage: `url("${avatarUrl}")` }}
          />
        </div>
      </header>

      <MobileSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activePage={activePage}
        setActivePage={setActivePage}
        workspaceMode={workspaceMode}
        onSwitchWorkspace={onSwitchWorkspace}
      />
    </>
  );
};

export default Header;
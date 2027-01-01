import React, { useState, useEffect, useMemo, useRef } from 'react';
import type {
  Expense,
  Investment,
  Page,
  SupportedCurrency,
  ThemePreference,
  WatchlistItem,
  WorkspaceMode,
} from '../types';
import type { ResearchWorkspaceState } from '../types/research';
import { buildSearchResults } from '../utils/analyst';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  setActivePage: (page: Page) => void;
  onSwitchWorkspace?: (mode: WorkspaceMode) => void;
  onOpenFundDetail?: (strategyId: string, shareClassId?: string) => void;
  investments: Investment[];
  watchlist: WatchlistItem[];
  expenses: Expense[];
  researchState?: ResearchWorkspaceState;
  isResearchDemoMode?: boolean;
  currency: SupportedCurrency;
  onToggleCurrency: () => void;
  theme: ThemePreference;
  onCycleTheme: () => void;
  onRefreshQuotes: () => void;
}

const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  setActivePage,
  onSwitchWorkspace,
  onOpenFundDetail,
  investments,
  watchlist,
  expenses,
  researchState,
  isResearchDemoMode = false,
  currency,
  onToggleCurrency,
  theme,
  onCycleTheme,
  onRefreshQuotes,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const results = useMemo(
    () =>
      buildSearchResults({
        query,
        investments,
        watchlist,
        expenses,
        researchState,
        isResearchDemoMode,
      }),
    [query, investments, watchlist, expenses, researchState, isResearchDemoMode]
  );

  if (!isOpen) return null;

  const quickActions = [
    ...(onSwitchWorkspace
      ? [
          {
            id: 'act-ws-research',
            label: 'Switch to FinSight Research Workspace',
            icon: 'travel_explore',
            run: () => {
              onSwitchWorkspace('research');
              onClose();
            },
          },
          {
            id: 'act-ws-personal',
            label: 'Switch to FinSight Personal Workspace',
            icon: 'space_dashboard',
            run: () => {
              onSwitchWorkspace('personal');
              onClose();
            },
          },
        ]
      : []),
    {
      id: 'act-currency',
      label: `Switch Personal Currency (${currency === 'INR' ? 'INR → USD' : 'USD → INR'})`,
      icon: 'currency_exchange',
      run: () => {
        onToggleCurrency();
        onClose();
      },
    },
    {
      id: 'act-theme',
      label: `Cycle Theme Mode (Current: ${theme})`,
      icon: 'contrast',
      run: () => {
        onCycleTheme();
        onClose();
      },
    },
    {
      id: 'act-quotes',
      label: 'Refresh Verified Quotes (Alpha Vantage & AMFI)',
      icon: 'sync',
      run: () => {
        onRefreshQuotes();
        onClose();
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 px-4 pt-16 sm:pt-24 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Global Search and Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-none border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 bg-white dark:bg-[#1C1D20] shadow-[8px_8px_0_rgba(28,29,31,0.2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 px-4 py-3">
          <span className="material-symbols-outlined text-[#9A3412] dark:text-[#EA580C]">search</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search views, holdings, AMFI funds, watchlists, expenses, formulas..."
            aria-label="Search FinSight workspace"
            className="w-full bg-transparent text-sm text-[#1C1D1F] dark:text-[#F3EFE6] placeholder:text-[#5A5D64] dark:placeholder:text-[#A8A29E] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-none border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 px-2 py-0.5 text-[10px] font-mono text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 custom-scrollbar">
          <div>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {query.trim() ? 'Matching Records & Views' : 'Navigate Workspace'}
            </p>
            {results.length > 0 ? (
              <div className="space-y-1">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.category === 'Fund' && item.strategyId && onOpenFundDetail) {
                        onOpenFundDetail(item.strategyId, item.shareClassId);
                      } else if (
                        (item.category === 'Research' ||
                          item.category === 'Mandate' ||
                          item.category === 'Collection' ||
                          item.category === 'Document') &&
                        onSwitchWorkspace
                      ) {
                        onSwitchWorkspace('research');
                        setActivePage(item.page);
                      } else {
                        setActivePage(item.page);
                      }
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-none px-3 py-2 text-left hover:bg-[#EFECE5] dark:hover:bg-[#232428] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-serif text-lg font-bold leading-snug text-[#1C1D1F] dark:text-[#F3EFE6] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E] truncate">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-none border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/20 bg-[#F7F5F0] dark:bg-[#141416] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E]">
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-3 py-4 text-center text-xs text-[#5A5D64] dark:text-[#A8A29E]">
                No workspace items matched &ldquo;{query}&rdquo;.
              </p>
            )}
          </div>

          <div className="border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-3">
            <p className="px-2 pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#9A3412] dark:text-[#EA580C]">
              Quick Analyst Commands
            </p>
            <div className="space-y-1">
              {quickActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.run}
                  className="w-full flex items-center gap-3 rounded-none px-3 py-2 text-left text-sm text-[#1C1D1F] dark:text-[#F3EFE6] hover:bg-[#EFECE5] dark:hover:bg-[#232428] transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#9A3412] dark:text-[#EA580C]">
                    {act.icon}
                  </span>
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;

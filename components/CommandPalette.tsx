import React, { useState, useEffect, useMemo, useRef } from 'react';
import type {
  Expense,
  Investment,
  Page,
  SupportedCurrency,
  ThemePreference,
  WatchlistItem,
} from '../types';
import { buildSearchResults } from '../utils/analyst';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  setActivePage: (page: Page) => void;
  investments: Investment[];
  watchlist: WatchlistItem[];
  expenses: Expense[];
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
  investments,
  watchlist,
  expenses,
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
    () => buildSearchResults({ query, investments, watchlist, expenses }),
    [query, investments, watchlist, expenses]
  );

  if (!isOpen) return null;

  const quickActions = [
    {
      id: 'act-currency',
      label: `Switch Display Currency (${currency === 'INR' ? 'INR → USD' : 'USD → INR'})`,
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
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <span className="material-symbols-outlined text-slate-400">search</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search views, holdings, AMFI funds, watchlists, expenses, formulas..."
            aria-label="Search FinSight workspace"
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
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
                      setActivePage(item.page);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#172338] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No workspace items matched &ldquo;{query}&rdquo;.
              </p>
            )}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Analyst Commands
            </p>
            <div className="space-y-1">
              {quickActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.run}
                  className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172338] transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#2563EB] dark:text-[#3B82F6]">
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

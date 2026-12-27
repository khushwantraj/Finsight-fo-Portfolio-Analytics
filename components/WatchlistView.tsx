import React, { useState } from 'react';
import Card from './Card';
import MethodologyTooltip from './MethodologyTooltip';
import type {
  AmfiSchemeSearchItem,
  Investment,
  Page,
  SupportedCurrency,
  WatchlistAssetKind,
  WatchlistItem,
} from '../types';
import { evaluateWatchlistAlert } from '../utils/analyst';
import { formatCurrency } from '../utils/calculations';
import { fetchAmfiSchemeNavSeries, searchAmfiSchemes } from '../services/marketDataService';
import { getLatestStockQuote } from '../services/alphaVantageService';
import { PlusIcon, TrashIcon } from './Icons';

interface WatchlistViewProps {
  watchlist: WatchlistItem[];
  onAddWatchlistItem: (item: Omit<WatchlistItem, 'id'>) => void;
  onUpdateWatchlistItem: (item: WatchlistItem) => void;
  onDeleteWatchlistItem: (itemId: string) => void;
  onConvertToPortfolio: (item: Omit<Investment, 'id'>) => void;
  currency: SupportedCurrency;
  fxUsdToInr: number | null;
  isDemoSandbox?: boolean;
  setActivePage: (page: Page) => void;
}

const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlist,
  onAddWatchlistItem,
  onUpdateWatchlistItem,
  onDeleteWatchlistItem,
  onConvertToPortfolio,
  currency,
  fxUsdToInr,
  isDemoSandbox = false,
  setActivePage,
}) => {
  const [assetKind, setAssetKind] = useState<WatchlistAssetKind>('Mutual Fund');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [schemeCode, setSchemeCode] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [notes, setNotes] = useState('');

  // AMFI live scheme search state
  const [amfiQuery, setAmfiQuery] = useState('');
  const [amfiResults, setAmfiResults] = useState<AmfiSchemeSearchItem[]>([]);
  const [amfiSearching, setAmfiSearching] = useState(false);
  const [amfiError, setAmfiError] = useState<string | null>(null);

  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingTargetId, setEditingTargetId] = useState<string | null>(null);
  const [editTargetValue, setEditTargetValue] = useState('');

  const handleAmfiSearch = async () => {
    setAmfiError(null);
    setAmfiSearching(true);
    const res = await searchAmfiSchemes(amfiQuery);
    setAmfiSearching(false);
    if (!res.ok) {
      setAmfiError(res.error || 'AMFI search failed.');
      setAmfiResults([]);
      return;
    }
    setAmfiResults(res.items);
    if (res.items.length === 0) {
      setAmfiError(`No AMFI schemes found matching "${amfiQuery}".`);
    }
  };

  const handleSelectAmfiScheme = async (scheme: AmfiSchemeSearchItem) => {
    setName(scheme.schemeName);
    setSchemeCode(String(scheme.schemeCode));
    setSymbol(`AMFI:${scheme.schemeCode}`);
    setAssetKind('Mutual Fund');
    setAmfiResults([]);
    setAmfiError(null);

    const navRes = await fetchAmfiSchemeNavSeries(String(scheme.schemeCode));
    if (navRes.ok && navRes.result) {
      setCurrentPrice(String(navRes.result.latestNav));
      setStatusMsg({
        ok: true,
        text: `Fetched verified AMFI NAV ₹${navRes.result.latestNav.toFixed(2)} (${navRes.result.latestDate}) for ${navRes.result.schemeName}.`,
      });
    } else {
      setStatusMsg({
        ok: false,
        text: navRes.error || 'Selected scheme, but live NAV lookup failed.',
      });
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoSandbox) {
      setStatusMsg({ ok: false, text: 'Exit Demo Sandbox to modify your real watchlist.' });
      return;
    }
    const cleanName = name.trim();
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanName || !cleanSymbol) {
      setStatusMsg({ ok: false, text: 'Instrument name and ticker/AMFI code are required.' });
      return;
    }

    const parsedCurrent = currentPrice.trim() ? parseFloat(currentPrice) : null;
    const parsedTarget = targetPrice.trim() ? parseFloat(targetPrice) : null;

    onAddWatchlistItem({
      name: cleanName,
      symbol: cleanSymbol,
      assetKind,
      schemeCode: schemeCode.trim() || undefined,
      currentPrice: parsedCurrent && Number.isFinite(parsedCurrent) && parsedCurrent > 0 ? parsedCurrent : null,
      targetPrice: parsedTarget && Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : null,
      currency: 'INR',
      priceSource:
        assetKind === 'Mutual Fund' && cleanSymbol.startsWith('AMFI:')
          ? 'AMFI Mutual Fund API'
          : parsedCurrent
            ? 'Manual Entry'
            : 'Unverified',
      lastUpdated: parsedCurrent ? new Date().toISOString() : null,
      notes: notes.trim() || undefined,
    });

    setName('');
    setSymbol('');
    setSchemeCode('');
    setCurrentPrice('');
    setTargetPrice('');
    setNotes('');
    setAmfiQuery('');
    setStatusMsg({ ok: true, text: `Added ${cleanName} (${cleanSymbol}) to your watchlist.` });
  };

  const handleRefreshRow = async (item: WatchlistItem) => {
    setRefreshingId(item.id);
    setStatusMsg(null);
    if (item.symbol.startsWith('AMFI:') || item.schemeCode) {
      const code = item.schemeCode || item.symbol.replace(/^AMFI:/i, '');
      const res = await fetchAmfiSchemeNavSeries(code);
      setRefreshingId(null);
      if (res.ok && res.result) {
        onUpdateWatchlistItem({
          ...item,
          currentPrice: res.result.latestNav,
          priceSource: 'AMFI Mutual Fund API',
          lastUpdated: new Date().toISOString(),
        });
        setStatusMsg({
          ok: true,
          text: `Synced ${item.name} NAV to ₹${res.result.latestNav.toFixed(2)} (${res.result.latestDate}).`,
        });
      } else {
        setStatusMsg({ ok: false, text: res.error || 'AMFI NAV refresh failed.' });
      }
      return;
    }

    const quote = await getLatestStockQuote(item.symbol);
    setRefreshingId(null);
    if (quote.price !== null && quote.price > 0 && !quote.error) {
      onUpdateWatchlistItem({
        ...item,
        currentPrice: quote.price,
        priceSource: 'Alpha Vantage',
        lastUpdated: new Date().toISOString(),
      });
      setStatusMsg({
        ok: true,
        text: `Synced ${item.symbol} to ₹${quote.price.toLocaleString('en-IN')} (${quote.tradingDay || 'latest'}).`,
      });
    } else {
      setStatusMsg({ ok: false, text: quote.error || `Unable to sync ${item.symbol}.` });
    }
  };

  const handlePromoteToPortfolio = (item: WatchlistItem) => {
    if (isDemoSandbox) return;
    const price = item.currentPrice && item.currentPrice > 0 ? item.currentPrice : item.targetPrice || 100;
    onConvertToPortfolio({
      name: item.name,
      type: item.assetKind === 'Mutual Fund' ? 'Mutual Funds' : 'Stocks',
      symbol: item.symbol,
      quantity: 1,
      purchasePrice: price,
      currentPrice: price,
      purchaseDate: new Date().toISOString().split('T')[0],
      lastRefreshed: item.lastUpdated || new Date().toISOString(),
      priceSource:
        item.priceSource === 'AMFI Mutual Fund API' || item.priceSource === 'Alpha Vantage'
          ? item.priceSource
          : 'Manual Entry',
    });
    setStatusMsg({
      ok: true,
      text: `Added 1 unit of ${item.name} to your Portfolio (edit quantity & purchase cost in Portfolio).`,
    });
  };

  const entryZoneCount = watchlist.filter(
    (w) => evaluateWatchlistAlert(w).status === 'below_target'
  ).length;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Customizable Watchlists
            </h2>
            <MethodologyTooltip
              title="Watchlist Entry Alerts"
              formula="Delta % = ((Current Verified Price - Target Entry Price) / Target Price) × 100"
              source="AMFI Mutual Fund API (api.mfapi.in) & Alpha Vantage GLOBAL_QUOTE"
              limitation="Quotes only refresh from verified providers; missing API keys never substitute synthetic prices."
            />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Monitor Indian Mutual Funds (AMFI) and equities against target entry prices before allocating capital.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('investments')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors self-start sm:self-auto"
        >
          View Portfolio Holdings →
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs ${
            statusMsg.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="ml-3 font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tracked Instruments</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {watchlist.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">In Entry Zone (&le; Target)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#059669] dark:text-emerald-400">
            {entryZoneCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">AMFI Mutual Funds Linked</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#2563EB] dark:text-blue-400">
            {watchlist.filter((w) => w.symbol.startsWith('AMFI:')).length}
          </p>
        </Card>
      </div>

      {/* Add to Watchlist + Live AMFI Search */}
      <Card>
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          Add Equity or Indian Mutual Fund to Watchlist
        </h3>

        {/* AMFI Search Bar */}
        <div className="mb-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] p-4">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
            Live AMFI Scheme Lookup (api.mfapi.in — Zero API Key Required)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={amfiQuery}
              onChange={(e) => setAmfiQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAmfiSearch();
                }
              }}
              placeholder="Search Indian mutual funds (e.g., Parag Parikh Flexi Cap, Nifty 50 Index, HDFC)"
              aria-label="Search AMFI mutual fund schemes"
              className="form-input flex-1"
            />
            <button
              type="button"
              onClick={() => void handleAmfiSearch()}
              disabled={amfiSearching}
              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {amfiSearching ? 'Searching AMFI...' : 'Search AMFI Schemes'}
            </button>
          </div>
          {amfiError && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{amfiError}</p>
          )}
          {amfiResults.length > 0 && (
            <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-slate-800">
              {amfiResults.map((scheme) => (
                <button
                  key={scheme.schemeCode}
                  type="button"
                  onClick={() => void handleSelectAmfiScheme(scheme)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-[#172338] transition-colors"
                >
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {scheme.schemeName}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-[#2563EB] dark:text-blue-400">
                    AMFI:{scheme.schemeCode}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleAddItem} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="wl-kind" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Asset Class
            </label>
            <select
              id="wl-kind"
              value={assetKind}
              onChange={(e) => setAssetKind(e.target.value as WatchlistAssetKind)}
              className="form-select w-full"
            >
              <option value="Mutual Fund">Mutual Fund</option>
              <option value="Equity/ETF">Equity/ETF</option>
              <option value="Index">Index</option>
              <option value="Commodity">Commodity</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="wl-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Instrument Name
            </label>
            <input
              id="wl-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Parag Parikh Flexi Cap Direct"
              className="form-input w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="wl-symbol" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Ticker / AMFI Code
            </label>
            <input
              id="wl-symbol"
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="AMFI:122639 or TCS.BSE"
              className="form-input w-full font-mono"
              required
            />
          </div>
          <div>
            <label htmlFor="wl-target" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Target Entry (INR)
            </label>
            <input
              id="wl-target"
              type="number"
              min="0"
              step="any"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="Optional target"
              className="form-input w-full tabular-nums"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={isDemoSandbox}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 transition-colors h-[38px]"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Track</span>
            </button>
          </div>
        </form>
      </Card>

      {/* Watchlist Table */}
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th className="p-4">Instrument</th>
              <th className="p-4">Source</th>
              <th className="p-4 text-right">Current Price</th>
              <th className="p-4 text-right">Target Entry</th>
              <th className="p-4">Signal</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {watchlist.length > 0 ? (
              watchlist.map((item) => {
                const alert = evaluateWatchlistAlert(item);
                const badgeClass =
                  alert.status === 'below_target'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/40'
                    : alert.status === 'above_target'
                      ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40'
                      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

                return (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-[#172338]/60">
                    <td className="p-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{item.name}</p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {item.symbol} · {item.assetKind}
                      </p>
                    </td>
                    <td className="p-4">
                      <span className="inline-block rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {item.priceSource}
                      </span>
                    </td>
                    <td className="p-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {item.currentPrice !== null
                        ? formatCurrency(item.currentPrice, currency, fxUsdToInr)
                        : '—'}
                    </td>
                    <td className="p-4 text-right font-mono tabular-nums">
                      {editingTargetId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            value={editTargetValue}
                            onChange={(e) => setEditTargetValue(e.target.value)}
                            aria-label={`Edit target entry for ${item.name}`}
                            className="form-input w-24 py-1 text-right text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = parseFloat(editTargetValue);
                              onUpdateWatchlistItem({
                                ...item,
                                targetPrice: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
                              });
                              setEditingTargetId(null);
                            }}
                            className="rounded bg-[#059669] px-2 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTargetId(item.id);
                            setEditTargetValue(item.targetPrice ? String(item.targetPrice) : '');
                          }}
                          className="text-slate-700 dark:text-slate-300 hover:underline"
                          title="Click to edit target entry price"
                        >
                          {item.targetPrice !== null
                            ? formatCurrency(item.targetPrice, currency, fxUsdToInr)
                            : 'Set Target'}
                        </button>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${badgeClass}`}>
                        {alert.label}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRefreshRow(item)}
                          disabled={refreshingId === item.id}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
                        >
                          {refreshingId === item.id ? 'Syncing...' : 'Sync NAV'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePromoteToPortfolio(item)}
                          disabled={isDemoSandbox}
                          className="rounded bg-[#059669] hover:bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Add to Portfolio
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWatchlistItem(item.id)}
                          disabled={isDemoSandbox}
                          aria-label={`Remove ${item.name} from watchlist`}
                          className="p-1 text-slate-400 hover:text-[#DC2626] disabled:opacity-40"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No watchlist instruments tracked yet. Search any Indian AMFI Mutual Fund above or add an equity ticker to monitor entry levels.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export default WatchlistView;

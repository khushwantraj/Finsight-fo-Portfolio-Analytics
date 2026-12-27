export interface QuoteResult {
  symbol: string;
  price: number | null;
  tradingDay: string | null;
  source: string;
  rateLimited: boolean;
  notConfigured: boolean;
  error: string | null;
  fetchedAt: string;
}

/**
 * Fetches the latest stock quote for a given symbol through FinSight's server proxy
 * so Alpha Vantage API credentials remain server-side and rate limits are tracked accurately.
 */
export const getLatestStockQuote = async (symbol: string): Promise<QuoteResult> => {
  const fetchedAt = new Date().toISOString();
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol) {
    return {
      symbol: cleanSymbol,
      price: null,
      tradingDay: null,
      source: 'Alpha Vantage GLOBAL_QUOTE',
      rateLimited: false,
      notConfigured: false,
      error: 'Ticker symbol is empty.',
      fetchedAt,
    };
  }

  try {
    const response = await fetch(`/api/market/quote?symbol=${encodeURIComponent(cleanSymbol)}`);
    const data = await response.json();

    if (response.status === 503 && data?.notConfigured) {
      return {
        symbol: cleanSymbol,
        price: null,
        tradingDay: null,
        source: 'Alpha Vantage GLOBAL_QUOTE',
        rateLimited: false,
        notConfigured: true,
        error: data.error || 'ALPHA_VANTAGE_API_KEY is not configured on the server.',
        fetchedAt,
      };
    }

    if (response.status === 429 || data?.rateLimited) {
      return {
        symbol: cleanSymbol,
        price: null,
        tradingDay: null,
        source: 'Alpha Vantage GLOBAL_QUOTE',
        rateLimited: true,
        notConfigured: false,
        error: data?.error || 'Alpha Vantage API rate limit reached.',
        fetchedAt,
      };
    }

    if (!response.ok) {
      return {
        symbol: cleanSymbol,
        price: null,
        tradingDay: null,
        source: 'Alpha Vantage GLOBAL_QUOTE',
        rateLimited: false,
        notConfigured: false,
        error: data?.error || `Upstream quote error (HTTP ${response.status}).`,
        fetchedAt,
      };
    }

    return {
      symbol: cleanSymbol,
      price: typeof data.price === 'number' ? data.price : null,
      tradingDay: data.tradingDay || data.latestTradingDay || null,
      source: 'Alpha Vantage GLOBAL_QUOTE',
      rateLimited: false,
      notConfigured: false,
      error: typeof data.price === 'number' ? null : 'Quote payload missing price.',
      fetchedAt,
    };
  } catch (error) {
    return {
      symbol: cleanSymbol,
      price: null,
      tradingDay: null,
      source: 'Alpha Vantage GLOBAL_QUOTE',
      rateLimited: false,
      notConfigured: false,
      error: error instanceof Error ? error.message : 'Network error calling quote proxy.',
      fetchedAt,
    };
  }
};

export const getLatestStockPrice = async (symbol: string): Promise<number | null> => {
  const result = await getLatestStockQuote(symbol);
  return result.price;
};
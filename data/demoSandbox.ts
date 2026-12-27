import type { Expense, Investment, User, VerifiedPricePoint } from '../types';
import { ExpenseCategory } from '../types';

/**
 * ISOLATED DEMO SANDBOX DATASET
 * Strictly separated from real user portfolios, localStorage workspace keys,
 * and Firebase Firestore production documents. Never merged into user data
 * and never substituted silently when an external provider fails.
 */
export const DEMO_SANDBOX_USER: User = {
  id: 'demo-sandbox-session',
  name: 'Demo Portfolio (Isolated)',
  email: 'sandbox@finsight.demo',
  subscription: 'premium',
  referralCode: 'DEMOSANDBOX',
  referrals: [],
  picture: 'https://ui-avatars.com/api/?name=Demo+Sandbox&background=D97706&color=fff&bold=true',
  incomeTaxRate: 20,
  monthlyIncome: 120000,
  city: 'Bangalore',
};

export const DEMO_SANDBOX_EXPENSES: Expense[] = [
  { id: 'demo-exp-1', date: '2026-12-01', name: 'Housing', category: ExpenseCategory.HOUSING, amount: 34000 },
  { id: 'demo-exp-2', date: '2026-12-01', name: 'Food', category: ExpenseCategory.FOOD, amount: 18500 },
  { id: 'demo-exp-3', date: '2026-12-01', name: 'Transportation', category: ExpenseCategory.TRANSPORTATION, amount: 7200 },
  { id: 'demo-exp-4', date: '2026-12-01', name: 'Bills/Utilities', category: ExpenseCategory.BILLS_UTILITIES, amount: 4800 },
  { id: 'demo-exp-5', date: '2026-12-01', name: 'Healthcare', category: ExpenseCategory.HEALTHCARE, amount: 3500 },
];

export const DEMO_SANDBOX_INVESTMENTS: Investment[] = [
  {
    id: 'demo-inv-1',
    name: 'Nifty 50 Index Fund (Demo)',
    type: 'Mutual Funds',
    symbol: 'NIFTY50.DEMO',
    quantity: 250,
    purchasePrice: 1850,
    currentPrice: 2240,
    purchaseDate: '2025-01-15',
    priceSource: 'Demo Sandbox',
    lastRefreshed: '2026-12-15T00:00:00Z',
  },
  {
    id: 'demo-inv-2',
    name: 'Reliance Industries (Demo)',
    type: 'Stocks',
    symbol: 'RELIANCE.DEMO',
    quantity: 120,
    purchasePrice: 1240,
    currentPrice: 1410,
    purchaseDate: '2025-04-10',
    priceSource: 'Demo Sandbox',
    lastRefreshed: '2026-12-15T00:00:00Z',
  },
  {
    id: 'demo-inv-3',
    name: 'Sovereign Gold Bond (Demo)',
    type: 'Gold',
    symbol: 'SGB.DEMO',
    quantity: 30,
    purchasePrice: 6150,
    currentPrice: 7450,
    purchaseDate: '2024-06-01',
    priceSource: 'Demo Sandbox',
    lastRefreshed: '2026-12-15T00:00:00Z',
  },
];

export const DEMO_SANDBOX_PRICE_HISTORY: VerifiedPricePoint[] = [
  // NIFTY50.DEMO quarterly observed sample points (explicitly labeled Demo Sandbox)
  { symbol: 'NIFTY50.DEMO', date: '2025-01-15', closePrice: 1850, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2025-04-15', closePrice: 1920, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2025-07-15', closePrice: 2015, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2025-10-15', closePrice: 1980, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2026-01-15', closePrice: 2090, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2026-04-15', closePrice: 2145, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2026-07-15', closePrice: 2195, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'NIFTY50.DEMO', date: '2026-12-15', closePrice: 2240, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },

  // RELIANCE.DEMO sample points
  { symbol: 'RELIANCE.DEMO', date: '2025-04-15', closePrice: 1240, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2025-07-15', closePrice: 1295, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2025-10-15', closePrice: 1260, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2026-01-15', closePrice: 1330, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2026-04-15', closePrice: 1365, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2026-07-15', closePrice: 1388, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'RELIANCE.DEMO', date: '2026-12-15', closePrice: 1410, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },

  // SGB.DEMO sample points
  { symbol: 'SGB.DEMO', date: '2025-01-15', closePrice: 6400, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2025-04-15', closePrice: 6620, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2025-07-15', closePrice: 6810, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2025-10-15', closePrice: 6950, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2026-01-15', closePrice: 7100, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2026-04-15', closePrice: 7240, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2026-07-15', closePrice: 7340, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
  { symbol: 'SGB.DEMO', date: '2026-12-15', closePrice: 7450, currency: 'INR', source: 'Demo Sandbox Sample', importedAt: '2026-12-15T00:00:00Z' },
];

import { ExpenseCategory, type KycProfile, type SupportedCurrency, type WatchlistAssetKind } from '../types';

export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9_\-]+$/;
export const MASKED_PAN_REGEX = /^[A-Z]{3}\*{3}[0-9]{3}[A-Z]$/;

export const MAX_ID_LENGTH = 128;
export const MAX_NAME_LENGTH = 120;
export const MAX_PROFILE_NAME_LENGTH = 100;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_PICTURE_URL_LENGTH = 512;
export const MAX_REFERRAL_CODE_LENGTH = 32;
export const MAX_INVESTMENT_TYPE_LENGTH = 64;
export const MAX_SYMBOL_LENGTH = 32;
export const MAX_LAST_REFRESHED_LENGTH = 64;
export const MAX_NOTES_LENGTH = 300;
export const MAX_SOURCE_LENGTH = 80;
export const MAX_FORM_ID_LENGTH = 128;
export const MAX_INVESTMENT_CATEGORIES = 30;
export const MAX_BUDGET_KEYS = 20;
export const MAX_AMOUNT = 1_000_000_000;

export const ALLOWED_CITIES = ['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Other'] as const;
export type AllowedCity = (typeof ALLOWED_CITIES)[number];

export const ALLOWED_WATCHLIST_KINDS: readonly WatchlistAssetKind[] = [
  'Equity/ETF',
  'Mutual Fund',
  'Index',
  'Commodity',
  'Other',
];

export const ALLOWED_CURRENCIES: readonly SupportedCurrency[] = ['INR', 'USD'];

export const ALLOWED_EXPENSE_CATEGORIES: readonly string[] = Object.values(ExpenseCategory);

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= MAX_ID_LENGTH && ID_REGEX.test(id);
}

export function isValidDateString(val: string): boolean {
  return typeof val === 'string' && val.length === 10 && DATE_REGEX.test(val);
}

export function isValidEmail(val: string): boolean {
  return typeof val === 'string' && val.length >= 3 && val.length <= MAX_EMAIL_LENGTH && EMAIL_REGEX.test(val);
}

export function isValidExpenseCategory(val: string): val is ExpenseCategory {
  return typeof val === 'string' && ALLOWED_EXPENSE_CATEGORIES.includes(val);
}

export function isValidCity(val: string): val is AllowedCity {
  return typeof val === 'string' && (ALLOWED_CITIES as readonly string[]).includes(val);
}

export function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeString(value: unknown, maxLength: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.slice(0, maxLength);
}

export function sanitizeReferralCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, MAX_REFERRAL_CODE_LENGTH);
  return cleaned.length >= 4 ? cleaned : 'FINSIGHT';
}

export function sanitizeBudgets(
  budgets: Partial<Record<ExpenseCategory, number>>
): Record<string, number> {
  const result: Record<string, number> = {};
  const entries = Object.entries(budgets).slice(0, MAX_BUDGET_KEYS);
  for (const [key, val] of entries) {
    if (isValidExpenseCategory(key) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
      result[key] = clampNumber(val, 0, MAX_AMOUNT, 0);
    }
  }
  return result;
}

export function sanitizeInvestmentCategories(categories: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of categories) {
    const cleaned = sanitizeString(raw, MAX_INVESTMENT_TYPE_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= MAX_INVESTMENT_CATEGORIES) break;
  }
  return result;
}

export function validateExpensePayload(payload: {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  amount: number;
  date: string;
}): { ok: boolean; error?: string } {
  if (!isValidFirestoreId(payload.id)) return { ok: false, error: 'Invalid expense ID.' };
  if (!isValidFirestoreId(payload.ownerId)) return { ok: false, error: 'Invalid owner ID.' };
  const name = payload.name.trim();
  if (!name || name.length > MAX_NAME_LENGTH) return { ok: false, error: 'Expense name must be 1 to 120 characters.' };
  if (!isValidExpenseCategory(payload.category)) return { ok: false, error: 'Invalid expense category.' };
  if (typeof payload.amount !== 'number' || !Number.isFinite(payload.amount) || payload.amount < 0 || payload.amount > MAX_AMOUNT) {
    return { ok: false, error: 'Expense amount must be between 0 and 1,000,000,000.' };
  }
  if (!isValidDateString(payload.date)) return { ok: false, error: 'Expense date must be YYYY-MM-DD.' };
  return { ok: true };
}

export function validateInvestmentPayload(payload: {
  id: string;
  ownerId: string;
  name: string;
  type: string;
  symbol?: string;
  quantity: number;
  purchasePrice: number;
  currentPrice: number;
  purchaseDate: string;
  lastRefreshed?: string;
}): { ok: boolean; error?: string } {
  if (!isValidFirestoreId(payload.id)) return { ok: false, error: 'Invalid investment ID.' };
  if (!isValidFirestoreId(payload.ownerId)) return { ok: false, error: 'Invalid owner ID.' };
  const name = payload.name.trim();
  if (!name || name.length > MAX_NAME_LENGTH) return { ok: false, error: 'Investment name must be 1 to 120 characters.' };
  const type = payload.type.trim();
  if (!type || type.length > MAX_INVESTMENT_TYPE_LENGTH) return { ok: false, error: 'Investment type must be 1 to 64 characters.' };
  if (payload.symbol !== undefined && payload.symbol.length > MAX_SYMBOL_LENGTH) {
    return { ok: false, error: 'Ticker symbol must be 32 characters or fewer.' };
  }
  for (const [label, num] of [
    ['Quantity', payload.quantity],
    ['Purchase price', payload.purchasePrice],
    ['Current price', payload.currentPrice],
  ] as const) {
    if (typeof num !== 'number' || !Number.isFinite(num) || num < 0 || num > MAX_AMOUNT) {
      return { ok: false, error: `${label} must be between 0 and 1,000,000,000.` };
    }
  }
  if (!isValidDateString(payload.purchaseDate)) return { ok: false, error: 'Purchase date must be YYYY-MM-DD.' };
  if (payload.lastRefreshed !== undefined && payload.lastRefreshed.length > MAX_LAST_REFRESHED_LENGTH) {
    return { ok: false, error: 'Last refreshed timestamp exceeds 64 characters.' };
  }
  return { ok: true };
}

export function validateWatchlistPayload(payload: {
  id: string;
  ownerId: string;
  name: string;
  symbol: string;
  assetKind: string;
  schemeCode?: string;
  currentPrice: number | null;
  targetPrice: number | null;
  currency: string;
  notes?: string;
}): { ok: boolean; error?: string } {
  if (!isValidFirestoreId(payload.id)) return { ok: false, error: 'Invalid watchlist ID.' };
  if (!isValidFirestoreId(payload.ownerId)) return { ok: false, error: 'Invalid owner ID.' };
  const name = payload.name.trim();
  if (!name || name.length > MAX_NAME_LENGTH) return { ok: false, error: 'Watchlist name must be 1 to 120 characters.' };
  const symbol = payload.symbol.trim();
  if (!symbol || symbol.length > MAX_SYMBOL_LENGTH) return { ok: false, error: 'Symbol must be 1 to 32 characters.' };
  if (!ALLOWED_WATCHLIST_KINDS.includes(payload.assetKind as WatchlistAssetKind)) {
    return { ok: false, error: 'Unsupported watchlist asset kind.' };
  }
  if (payload.schemeCode !== undefined && payload.schemeCode.length > 24) {
    return { ok: false, error: 'AMFI scheme code exceeds 24 characters.' };
  }
  if (!ALLOWED_CURRENCIES.includes(payload.currency as SupportedCurrency)) {
    return { ok: false, error: 'Unsupported currency.' };
  }
  if (
    payload.currentPrice !== null &&
    (typeof payload.currentPrice !== 'number' || !Number.isFinite(payload.currentPrice) || payload.currentPrice < 0 || payload.currentPrice > MAX_AMOUNT)
  ) {
    return { ok: false, error: 'Current price must be null or between 0 and 1,000,000,000.' };
  }
  if (
    payload.targetPrice !== null &&
    (typeof payload.targetPrice !== 'number' || !Number.isFinite(payload.targetPrice) || payload.targetPrice < 0 || payload.targetPrice > MAX_AMOUNT)
  ) {
    return { ok: false, error: 'Target price must be null or between 0 and 1,000,000,000.' };
  }
  if (payload.notes !== undefined && payload.notes.length > MAX_NOTES_LENGTH) {
    return { ok: false, error: 'Notes must be 300 characters or fewer.' };
  }
  return { ok: true };
}

export function validateVerifiedPricePayload(payload: {
  id: string;
  ownerId: string;
  symbol: string;
  date: string;
  closePrice: number;
  currency: string;
  source: string;
}): { ok: boolean; error?: string } {
  if (!isValidFirestoreId(payload.id)) return { ok: false, error: 'Invalid price ID.' };
  if (!isValidFirestoreId(payload.ownerId)) return { ok: false, error: 'Invalid owner ID.' };
  const symbol = payload.symbol.trim();
  if (!symbol || symbol.length > MAX_SYMBOL_LENGTH) return { ok: false, error: 'Symbol must be 1 to 32 characters.' };
  if (!isValidDateString(payload.date)) return { ok: false, error: 'Date must be YYYY-MM-DD.' };
  if (typeof payload.closePrice !== 'number' || !Number.isFinite(payload.closePrice) || payload.closePrice <= 0 || payload.closePrice > MAX_AMOUNT) {
    return { ok: false, error: 'Close price must be > 0 and <= 1,000,000,000.' };
  }
  if (!ALLOWED_CURRENCIES.includes(payload.currency as SupportedCurrency)) {
    return { ok: false, error: 'Currency must be INR or USD.' };
  }
  if (!payload.source.trim() || payload.source.length > MAX_SOURCE_LENGTH) {
    return { ok: false, error: 'Source must be 1 to 80 characters.' };
  }
  return { ok: true };
}

export function validateImportedInflationPayload(payload: {
  id: string;
  ownerId: string;
  category: string;
  yoyRatePct: number;
  source: string;
  observationDate: string;
}): { ok: boolean; error?: string } {
  if (!isValidFirestoreId(payload.id)) return { ok: false, error: 'Invalid inflation ID.' };
  if (!isValidFirestoreId(payload.ownerId)) return { ok: false, error: 'Invalid owner ID.' };
  if (!payload.category.trim() || payload.category.length > 64) {
    return { ok: false, error: 'Category must be 1 to 64 characters.' };
  }
  if (typeof payload.yoyRatePct !== 'number' || !Number.isFinite(payload.yoyRatePct) || payload.yoyRatePct < -50 || payload.yoyRatePct > 200) {
    return { ok: false, error: 'YoY rate must be between -50% and 200%.' };
  }
  if (!payload.source.trim() || payload.source.length > MAX_SOURCE_LENGTH) {
    return { ok: false, error: 'Source must be 1 to 80 characters.' };
  }
  if (!isValidDateString(payload.observationDate)) {
    return { ok: false, error: 'Observation date must be YYYY-MM-DD.' };
  }
  return { ok: true };
}

export function sanitizeKycProfile(kyc: KycProfile): Record<string, unknown> {
  const cleanPan = kyc.panMasked && MASKED_PAN_REGEX.test(kyc.panMasked) ? kyc.panMasked : undefined;
  return {
    status: kyc.status,
    ...(cleanPan ? { panMasked: cleanPan } : {}),
    residencyCity: isValidCity(kyc.residencyCity) ? kyc.residencyCity : 'Other',
    annualIncomeBracket: kyc.annualIncomeBracket,
    horizonYears: Math.round(clampNumber(kyc.horizonYears, 1, 50, 5)),
    drawdownTolerance: kyc.drawdownTolerance,
    riskScore: Math.round(clampNumber(kyc.riskScore, 0, 100, 50)),
    riskTier: kyc.riskTier,
    acknowledgedDisclosures: Boolean(kyc.acknowledgedDisclosures),
    ...(kyc.linkedFormId ? { linkedFormId: sanitizeString(kyc.linkedFormId, MAX_FORM_ID_LENGTH) } : {}),
    ...(kyc.linkedFormUrl ? { linkedFormUrl: sanitizeString(kyc.linkedFormUrl, 512) } : {}),
    updatedAt: sanitizeString(kyc.updatedAt, 64) || new Date().toISOString(),
  };
}

import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ALLOWED_CURRENCIES,
  ALLOWED_WATCHLIST_KINDS,
  clampNumber,
  isValidCity,
  isValidDateString,
  isValidEmail,
  isValidExpenseCategory,
  isValidFirestoreId,
  MAX_AMOUNT,
  MAX_LAST_REFRESHED_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PICTURE_URL_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  MAX_SOURCE_LENGTH,
  MAX_SYMBOL_LENGTH,
  sanitizeBudgets,
  sanitizeInvestmentCategories,
  sanitizeKycProfile,
  sanitizeReferralCode,
  sanitizeString,
  validateExpensePayload,
  validateImportedInflationPayload,
  validateInvestmentPayload,
  validateVerifiedPricePayload,
  validateWatchlistPayload,
} from '../lib/firestoreValidation';
import { DEFAULT_INVESTMENT_TYPES } from '../constants';
import type {
  Expense,
  ExpenseCategory,
  ImportedInflationRate,
  Investment,
  KycProfile,
  User,
  VerifiedPricePoint,
  WatchlistItem,
} from '../types';

export interface CloudWorkspace {
  profile: User;
  expenses: Expense[];
  investments: Investment[];
  investmentCategories: string[];
  budgets: Partial<Record<ExpenseCategory, number>>;
  watchlist: WatchlistItem[];
  verifiedPrices: VerifiedPricePoint[];
  importedInflation: ImportedInflationRate[];
}

function buildReferralCode(uid: string): string {
  return sanitizeReferralCode(`FS-${uid.slice(0, 8)}`);
}

export function buildVerifiedPriceDocId(symbol: string, date: string): string {
  const cleanSym = symbol.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '_').slice(0, 32);
  const cleanDate = date.replace(/[^0-9\-]/g, '').slice(0, 10);
  return `${cleanSym}_${cleanDate}`;
}

export function buildInflationDocId(category: string): string {
  return category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'other';
}

function normalizeUserDoc(
  uid: string,
  data: Record<string, unknown>,
  fallbackUser: FirebaseUser
): User {
  const email =
    typeof data.email === 'string' && isValidEmail(data.email)
      ? data.email
      : fallbackUser.email || 'user@example.com';
  const name =
    sanitizeString(data.name, MAX_PROFILE_NAME_LENGTH) ||
    sanitizeString(fallbackUser.displayName, MAX_PROFILE_NAME_LENGTH) ||
    email.split('@')[0];
  const picture =
    typeof data.picture === 'string' && data.picture.length <= MAX_PICTURE_URL_LENGTH
      ? data.picture
      : fallbackUser.photoURL || undefined;
  const city =
    typeof data.city === 'string' && isValidCity(data.city) ? data.city : undefined;
  const kycProfile =
    data.kycProfile && typeof data.kycProfile === 'object'
      ? (data.kycProfile as KycProfile)
      : undefined;

  return {
    id: uid,
    email,
    name,
    picture,
    subscription: 'premium',
    referralCode:
      typeof data.referralCode === 'string'
        ? sanitizeReferralCode(data.referralCode)
        : buildReferralCode(uid),
    referrals: [],
    incomeTaxRate: clampNumber(data.incomeTaxRate, 0, 100, 20),
    monthlyIncome: clampNumber(data.monthlyIncome, 0, MAX_AMOUNT, 0),
    ...(city ? { city } : {}),
    ...(kycProfile ? { kycProfile } : {}),
  };
}

export async function ensureAndLoadWorkspace(firebaseUser: FirebaseUser): Promise<CloudWorkspace> {
  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let profileData: Record<string, unknown>;
  if (!profileSnap.exists()) {
    const email = firebaseUser.email || '';
    const name =
      sanitizeString(firebaseUser.displayName, MAX_PROFILE_NAME_LENGTH) ||
      sanitizeString(email.split('@')[0], MAX_PROFILE_NAME_LENGTH) ||
      'FinSight User';
    const picture = firebaseUser.photoURL
      ? firebaseUser.photoURL.slice(0, MAX_PICTURE_URL_LENGTH)
      : undefined;
    const defaultCategories = sanitizeInvestmentCategories(DEFAULT_INVESTMENT_TYPES);
    const initialDoc: Record<string, unknown> = {
      uid,
      name,
      email,
      ...(picture ? { picture } : {}),
      referralCode: buildReferralCode(uid),
      incomeTaxRate: 20,
      monthlyIncome: 0,
      investmentCategories: defaultCategories,
      budgets: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, initialDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    profileData = { ...initialDoc };
  } else {
    profileData = profileSnap.data() as Record<string, unknown>;
  }

  const [expensesSnap, investmentsSnap, watchlistSnap, pricesSnap, inflationSnap] = await Promise.all([
    getDocs(query(collection(db, 'users', uid, 'expenses'), where('ownerId', '==', uid), limit(200))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/expenses`)
    ),
    getDocs(query(collection(db, 'users', uid, 'investments'), where('ownerId', '==', uid), limit(200))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/investments`)
    ),
    getDocs(query(collection(db, 'users', uid, 'watchlists'), where('ownerId', '==', uid), limit(100))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/watchlists`)
    ),
    getDocs(query(collection(db, 'users', uid, 'verifiedPrices'), where('ownerId', '==', uid), limit(300))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/verifiedPrices`)
    ),
    getDocs(query(collection(db, 'users', uid, 'importedInflation'), where('ownerId', '==', uid), limit(50))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/importedInflation`)
    ),
  ]);

  const expenses: Expense[] = expensesSnap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      if (typeof raw.category !== 'string' || !isValidExpenseCategory(raw.category)) {
        return null;
      }
      return {
        id: d.id,
        date: typeof raw.date === 'string' ? raw.date : new Date().toISOString().split('T')[0],
        name: sanitizeString(raw.name, MAX_NAME_LENGTH, 'Expense'),
        category: raw.category,
        amount: clampNumber(raw.amount, 0, MAX_AMOUNT, 0),
      };
    })
    .filter((item): item is Expense => item !== null)
    .sort((a, b) => b.date.localeCompare(a.date));

  const investments: Investment[] = investmentsSnap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      name: sanitizeString(raw.name, MAX_NAME_LENGTH, 'Investment'),
      type: sanitizeString(raw.type, 64, 'Other'),
      ...(typeof raw.symbol === 'string' && raw.symbol
        ? { symbol: raw.symbol.slice(0, MAX_SYMBOL_LENGTH) }
        : {}),
      quantity: clampNumber(raw.quantity, 0, MAX_AMOUNT, 0),
      purchasePrice: clampNumber(raw.purchasePrice, 0, MAX_AMOUNT, 0),
      currentPrice: clampNumber(raw.currentPrice, 0, MAX_AMOUNT, 0),
      purchaseDate:
        typeof raw.purchaseDate === 'string'
          ? raw.purchaseDate
          : new Date().toISOString().split('T')[0],
      ...(typeof raw.lastRefreshed === 'string' && raw.lastRefreshed
        ? { lastRefreshed: raw.lastRefreshed.slice(0, MAX_LAST_REFRESHED_LENGTH) }
        : {}),
    };
  });

  const watchlist: WatchlistItem[] = watchlistSnap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    const kind = ALLOWED_WATCHLIST_KINDS.includes(raw.assetKind as any)
      ? (raw.assetKind as WatchlistItem['assetKind'])
      : 'Equity/ETF';
    const curr = ALLOWED_CURRENCIES.includes(raw.currency as any)
      ? (raw.currency as WatchlistItem['currency'])
      : 'INR';
    return {
      id: d.id,
      name: sanitizeString(raw.name, MAX_NAME_LENGTH, 'Instrument'),
      symbol: sanitizeString(raw.symbol, MAX_SYMBOL_LENGTH, 'N/A'),
      assetKind: kind,
      ...(typeof raw.schemeCode === 'string' && raw.schemeCode ? { schemeCode: raw.schemeCode } : {}),
      currentPrice:
        typeof raw.currentPrice === 'number' && Number.isFinite(raw.currentPrice) ? raw.currentPrice : null,
      targetPrice:
        typeof raw.targetPrice === 'number' && Number.isFinite(raw.targetPrice) ? raw.targetPrice : null,
      currency: curr,
      priceSource:
        (typeof raw.priceSource === 'string' ? raw.priceSource : 'Manual Entry') as WatchlistItem['priceSource'],
      lastUpdated: typeof raw.lastUpdated === 'string' ? raw.lastUpdated : null,
      ...(typeof raw.notes === 'string' && raw.notes ? { notes: raw.notes } : {}),
    };
  });

  const verifiedPrices: VerifiedPricePoint[] = pricesSnap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const date = typeof raw.date === 'string' && isValidDateString(raw.date) ? raw.date : '';
      const closePrice = typeof raw.closePrice === 'number' ? raw.closePrice : 0;
      if (!date || closePrice <= 0) return null;
      return {
        symbol: sanitizeString(raw.symbol, MAX_SYMBOL_LENGTH, ''),
        date,
        closePrice,
        currency: ALLOWED_CURRENCIES.includes(raw.currency as any) ? (raw.currency as 'INR' | 'USD') : 'INR',
        source: sanitizeString(raw.source, MAX_SOURCE_LENGTH, 'CSV Import'),
        importedAt: sanitizeString(raw.importedAt, 64, new Date().toISOString()),
      };
    })
    .filter((item): item is VerifiedPricePoint => item !== null && Boolean(item.symbol))
    .sort((a, b) => a.date.localeCompare(b.date));

  const importedInflation: ImportedInflationRate[] = inflationSnap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const date =
        typeof raw.observationDate === 'string' && isValidDateString(raw.observationDate)
          ? raw.observationDate
          : '';
      if (!date || typeof raw.yoyRatePct !== 'number') return null;
      return {
        category: sanitizeString(raw.category, 64, 'Other'),
        yoyRatePct: clampNumber(raw.yoyRatePct, -50, 200, 0),
        source: sanitizeString(raw.source, MAX_SOURCE_LENGTH, 'User CSV Import'),
        observationDate: date,
      };
    })
    .filter((item): item is ImportedInflationRate => item !== null);

  const rawCategories = Array.isArray(profileData.investmentCategories)
    ? profileData.investmentCategories.filter((c): c is string => typeof c === 'string')
    : DEFAULT_INVESTMENT_TYPES;
  const investmentCategories = sanitizeInvestmentCategories(rawCategories);

  const rawBudgets =
    profileData.budgets && typeof profileData.budgets === 'object'
      ? (profileData.budgets as Partial<Record<ExpenseCategory, number>>)
      : {};
  const budgets = sanitizeBudgets(rawBudgets) as Partial<Record<ExpenseCategory, number>>;

  return {
    profile: normalizeUserDoc(uid, profileData, firebaseUser),
    expenses,
    investments,
    investmentCategories:
      investmentCategories.length > 0 ? investmentCategories : DEFAULT_INVESTMENT_TYPES,
    budgets,
    watchlist,
    verifiedPrices,
    importedInflation,
  };
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<Pick<User, 'name' | 'email' | 'picture' | 'incomeTaxRate' | 'monthlyIncome' | 'city'>>
): Promise<void> {
  const path = `users/${uid}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (fields.name !== undefined) {
    const cleaned = sanitizeString(fields.name, MAX_PROFILE_NAME_LENGTH);
    if (cleaned) updatePayload.name = cleaned;
  }
  if (fields.email !== undefined && isValidEmail(fields.email)) {
    updatePayload.email = fields.email;
  }
  if (fields.picture !== undefined) {
    updatePayload.picture = fields.picture.slice(0, MAX_PICTURE_URL_LENGTH);
  }
  if (fields.incomeTaxRate !== undefined) {
    updatePayload.incomeTaxRate = clampNumber(fields.incomeTaxRate, 0, 100, 0);
  }
  if (fields.monthlyIncome !== undefined) {
    updatePayload.monthlyIncome = clampNumber(fields.monthlyIncome, 0, MAX_AMOUNT, 0);
  }
  if (fields.city !== undefined && isValidCity(fields.city)) {
    updatePayload.city = fields.city;
  }

  try {
    await updateDoc(doc(db, 'users', uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveKycProfile(uid: string, kyc: KycProfile): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      kycProfile: sanitizeKycProfile(kyc),
      city: isValidCity(kyc.residencyCity) ? kyc.residencyCity : 'Other',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveInvestmentCategories(
  uid: string,
  categories: string[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      investmentCategories: sanitizeInvestmentCategories(categories),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameInvestmentCategoryInCloud(
  uid: string,
  newCategories: string[],
  affectedInvestmentIds: string[],
  newCategoryName: string
): Promise<void> {
  const cleanCategory = sanitizeString(newCategoryName, 64);
  if (!cleanCategory) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    investmentCategories: sanitizeInvestmentCategories(newCategories),
    updatedAt: serverTimestamp(),
  });

  for (const investmentId of affectedInvestmentIds) {
    if (!isValidFirestoreId(investmentId)) continue;
    batch.update(doc(db, 'users', uid, 'investments', investmentId), {
      type: cleanCategory,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveBudgets(
  uid: string,
  budgets: Partial<Record<ExpenseCategory, number>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      budgets: sanitizeBudgets(budgets),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createExpenseDoc(uid: string, expense: Expense): Promise<void> {
  const cleanExpense = {
    id: expense.id,
    ownerId: uid,
    name: sanitizeString(expense.name, MAX_NAME_LENGTH),
    category: expense.category,
    amount: clampNumber(expense.amount, 0, MAX_AMOUNT, 0),
    date: expense.date,
  };
  const check = validateExpensePayload(cleanExpense);
  if (!check.ok) throw new Error(check.error);
  const path = `users/${uid}/expenses/${expense.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'expenses', expense.id), {
      ...cleanExpense,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpenseDoc(uid: string, expense: Expense): Promise<void> {
  const cleanExpense = {
    id: expense.id,
    ownerId: uid,
    name: sanitizeString(expense.name, MAX_NAME_LENGTH),
    category: expense.category,
    amount: clampNumber(expense.amount, 0, MAX_AMOUNT, 0),
    date: expense.date,
  };
  const check = validateExpensePayload(cleanExpense);
  if (!check.ok) throw new Error(check.error);
  const path = `users/${uid}/expenses/${expense.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'expenses', expense.id), {
      name: cleanExpense.name,
      category: cleanExpense.category,
      amount: cleanExpense.amount,
      date: cleanExpense.date,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseDoc(uid: string, expenseId: string): Promise<void> {
  if (!isValidFirestoreId(expenseId)) return;
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createInvestmentDoc(uid: string, investment: Investment): Promise<void> {
  const symbol = investment.symbol
    ? sanitizeString(investment.symbol, MAX_SYMBOL_LENGTH)
    : undefined;
  const lastRefreshed = investment.lastRefreshed
    ? sanitizeString(investment.lastRefreshed, MAX_LAST_REFRESHED_LENGTH)
    : undefined;
  const payload = {
    id: investment.id,
    ownerId: uid,
    name: sanitizeString(investment.name, MAX_NAME_LENGTH),
    type: sanitizeString(investment.type, 64),
    ...(symbol ? { symbol } : {}),
    quantity: clampNumber(investment.quantity, 0, MAX_AMOUNT, 0),
    purchasePrice: clampNumber(investment.purchasePrice, 0, MAX_AMOUNT, 0),
    currentPrice: clampNumber(investment.currentPrice, 0, MAX_AMOUNT, 0),
    purchaseDate: investment.purchaseDate,
    ...(lastRefreshed ? { lastRefreshed } : {}),
  };
  const check = validateInvestmentPayload(payload);
  if (!check.ok) throw new Error(check.error);
  const path = `users/${uid}/investments/${investment.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'investments', investment.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInvestmentDoc(uid: string, investment: Investment): Promise<void> {
  const symbol = investment.symbol
    ? sanitizeString(investment.symbol, MAX_SYMBOL_LENGTH)
    : undefined;
  const lastRefreshed = investment.lastRefreshed
    ? sanitizeString(investment.lastRefreshed, MAX_LAST_REFRESHED_LENGTH)
    : undefined;
  const payload = {
    id: investment.id,
    ownerId: uid,
    name: sanitizeString(investment.name, MAX_NAME_LENGTH),
    type: sanitizeString(investment.type, 64),
    ...(symbol ? { symbol } : {}),
    quantity: clampNumber(investment.quantity, 0, MAX_AMOUNT, 0),
    purchasePrice: clampNumber(investment.purchasePrice, 0, MAX_AMOUNT, 0),
    currentPrice: clampNumber(investment.currentPrice, 0, MAX_AMOUNT, 0),
    purchaseDate: investment.purchaseDate,
    ...(lastRefreshed ? { lastRefreshed } : {}),
  };
  const check = validateInvestmentPayload(payload);
  if (!check.ok) throw new Error(check.error);
  const path = `users/${uid}/investments/${investment.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'investments', investment.id), {
      name: payload.name,
      type: payload.type,
      ...(symbol !== undefined ? { symbol } : {}),
      quantity: payload.quantity,
      purchasePrice: payload.purchasePrice,
      currentPrice: payload.currentPrice,
      purchaseDate: payload.purchaseDate,
      ...(lastRefreshed !== undefined ? { lastRefreshed } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvestmentDoc(uid: string, investmentId: string): Promise<void> {
  if (!isValidFirestoreId(investmentId)) return;
  const path = `users/${uid}/investments/${investmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'investments', investmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWatchlistItemDoc(uid: string, item: WatchlistItem, isNew = false): Promise<void> {
  const payload = {
    id: item.id,
    ownerId: uid,
    name: sanitizeString(item.name, MAX_NAME_LENGTH),
    symbol: sanitizeString(item.symbol, MAX_SYMBOL_LENGTH).toUpperCase(),
    assetKind: item.assetKind,
    ...(item.schemeCode ? { schemeCode: sanitizeString(item.schemeCode, 24) } : {}),
    currentPrice: item.currentPrice,
    targetPrice: item.targetPrice,
    currency: item.currency,
    priceSource: sanitizeString(item.priceSource, 64, 'Manual Entry'),
    ...(item.lastUpdated ? { lastUpdated: sanitizeString(item.lastUpdated, 64) } : {}),
    ...(item.notes ? { notes: sanitizeString(item.notes, MAX_NOTES_LENGTH) } : {}),
  };
  const check = validateWatchlistPayload(payload);
  if (!check.ok) throw new Error(check.error);

  const path = `users/${uid}/watchlists/${item.id}`;
  const ref = doc(db, 'users', uid, 'watchlists', item.id);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        symbol: payload.symbol,
        assetKind: payload.assetKind,
        ...(payload.schemeCode !== undefined ? { schemeCode: payload.schemeCode } : {}),
        currentPrice: payload.currentPrice,
        targetPrice: payload.targetPrice,
        currency: payload.currency,
        priceSource: payload.priceSource,
        ...(payload.lastUpdated !== undefined ? { lastUpdated: payload.lastUpdated } : {}),
        ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteWatchlistItemDoc(uid: string, itemId: string): Promise<void> {
  if (!isValidFirestoreId(itemId)) return;
  const path = `users/${uid}/watchlists/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlists', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveVerifiedPricesBatch(uid: string, rows: VerifiedPricePoint[]): Promise<void> {
  const safeRows = rows.slice(0, 60);
  if (safeRows.length === 0) return;

  const batch = writeBatch(db);
  for (const row of safeRows) {
    const id = buildVerifiedPriceDocId(row.symbol, row.date);
    const clean = {
      id,
      ownerId: uid,
      symbol: sanitizeString(row.symbol, MAX_SYMBOL_LENGTH).toUpperCase(),
      date: row.date,
      closePrice: clampNumber(row.closePrice, 0, MAX_AMOUNT, 0),
      currency: row.currency,
      source: sanitizeString(row.source, MAX_SOURCE_LENGTH, 'CSV Import'),
      importedAt: sanitizeString(row.importedAt, 64, new Date().toISOString()),
    };
    if (!validateVerifiedPricePayload(clean).ok) continue;
    batch.set(doc(db, 'users', uid, 'verifiedPrices', id), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/verifiedPrices`);
  }
}

export async function saveImportedInflationBatch(uid: string, rows: ImportedInflationRate[]): Promise<void> {
  const safeRows = rows.slice(0, 25);
  if (safeRows.length === 0) return;

  const batch = writeBatch(db);
  for (const row of safeRows) {
    const id = buildInflationDocId(row.category);
    const clean = {
      id,
      ownerId: uid,
      category: sanitizeString(row.category, 64),
      yoyRatePct: clampNumber(row.yoyRatePct, -50, 200, 0),
      source: sanitizeString(row.source, MAX_SOURCE_LENGTH, 'User CSV Import'),
      observationDate: row.observationDate,
    };
    if (!validateImportedInflationPayload(clean).ok) continue;
    batch.set(doc(db, 'users', uid, 'importedInflation', id), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/importedInflation`);
  }
}

export async function importLocalWorkspaceToCloud(
  uid: string,
  localExpenses: Expense[],
  localInvestments: Investment[],
  localBudgets: Partial<Record<ExpenseCategory, number>>,
  localCategories: string[]
): Promise<{ importedExpenses: number; importedInvestments: number }> {
  const safeExpenses = localExpenses.slice(0, 10);
  const safeInvestments = localInvestments.slice(0, 10);
  if (Object.keys(sanitizeBudgets(localBudgets)).length > 0) {
    await saveBudgets(uid, localBudgets);
  }

  if (localCategories.length > 0) {
    await saveInvestmentCategories(uid, localCategories);
  }

  const batch = writeBatch(db);

  let importedExpenses = 0;
  for (const exp of safeExpenses) {
    const clean = {
      id: isValidFirestoreId(exp.id) ? exp.id : `exp-${Date.now()}-${importedExpenses}`,
      ownerId: uid,
      name: sanitizeString(exp.name, MAX_NAME_LENGTH),
      category: exp.category,
      amount: clampNumber(exp.amount, 0, MAX_AMOUNT, 0),
      date: exp.date,
    };
    if (!validateExpensePayload(clean).ok) continue;
    batch.set(doc(db, 'users', uid, 'expenses', clean.id), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    importedExpenses++;
  }

  let importedInvestments = 0;
  for (const inv of safeInvestments) {
    const cleanSymbol = inv.symbol ? sanitizeString(inv.symbol, MAX_SYMBOL_LENGTH) : undefined;
    const clean = {
      id: isValidFirestoreId(inv.id) ? inv.id : `inv-${Date.now()}-${importedInvestments}`,
      ownerId: uid,
      name: sanitizeString(inv.name, MAX_NAME_LENGTH),
      type: sanitizeString(inv.type, 64),
      ...(cleanSymbol ? { symbol: cleanSymbol } : {}),
      quantity: clampNumber(inv.quantity, 0, MAX_AMOUNT, 0),
      purchasePrice: clampNumber(inv.purchasePrice, 0, MAX_AMOUNT, 0),
      currentPrice: clampNumber(inv.currentPrice, 0, MAX_AMOUNT, 0),
      purchaseDate: inv.purchaseDate,
    };
    if (!validateInvestmentPayload(clean).ok) continue;
    batch.set(doc(db, 'users', uid, 'investments', clean.id), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    importedInvestments++;
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  return { importedExpenses, importedInvestments };
}

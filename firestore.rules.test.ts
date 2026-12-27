import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isValidFirestoreId,
  isValidDateString,
  isValidEmail,
  sanitizeBudgets,
  sanitizeInvestmentCategories,
  sanitizeKycProfile,
  validateExpensePayload,
  validateImportedInflationPayload,
  validateInvestmentPayload,
  validateVerifiedPricePayload,
  validateWatchlistPayload,
  MAX_INVESTMENT_CATEGORIES,
} from './lib/firestoreValidation';
import { ExpenseCategory } from './types';

test('firestore.rules enforces zero-trust default deny and eight pillars across all collections', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match\s*\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidUserProfile\(/);
  assert.match(rules, /function isValidExpense\(/);
  assert.match(rules, /function isValidInvestment\(/);
  assert.match(rules, /function isValidWatchlistItem\(/);
  assert.match(rules, /function isValidVerifiedPrice\(/);
  assert.match(rules, /function isValidImportedInflation\(/);
  assert.match(rules, /function isValidKycProfile\(/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /data\.email == request\.auth\.token\.email/);
  assert.match(rules, /parentUserExists\(userId\)/);
  assert.match(rules, /allow list: if false;/);
  assert.match(rules, /allow list: if isOwner\(userId\) && existing\(\)\.ownerId == request\.auth\.uid;/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen: path ID poisoning is rejected', () => {
  assert.equal(isValidFirestoreId('exp-123_abc'), true);
  assert.equal(isValidFirestoreId('bad id with spaces'), false);
  assert.equal(isValidFirestoreId('a'.repeat(129)), false);
  assert.equal(isValidFirestoreId('../users/other'), false);
  assert.equal(isValidFirestoreId(''), false);
});

test('Dirty Dozen: expense validation rejects negative amounts, bad dates, and invalid categories', () => {
  assert.equal(
    validateExpensePayload({
      id: 'exp-1',
      ownerId: 'uid-1',
      name: 'Groceries',
      category: ExpenseCategory.FOOD,
      amount: 1200,
      date: '2026-12-21',
    }).ok,
    true
  );
  assert.equal(
    validateExpensePayload({
      id: 'exp-1',
      ownerId: 'uid-1',
      name: 'Negative',
      category: ExpenseCategory.FOOD,
      amount: -50,
      date: '2026-12-21',
    }).ok,
    false
  );
  assert.equal(
    validateExpensePayload({
      id: 'exp-1',
      ownerId: 'uid-1',
      name: 'Bad date',
      category: ExpenseCategory.FOOD,
      amount: 100,
      date: '21-12-2026',
    }).ok,
    false
  );
  assert.equal(
    validateExpensePayload({
      id: 'exp-1',
      ownerId: 'uid-1',
      name: 'Bad cat',
      category: 'CryptoGambling',
      amount: 100,
      date: '2026-12-21',
    }).ok,
    false
  );
});

test('Dirty Dozen: investment, watchlist, verifiedPrice & importedInflation validation reject bad inputs', () => {
  assert.equal(
    validateInvestmentPayload({
      id: 'inv-1',
      ownerId: 'uid-1',
      name: 'NIFTY 50 Index',
      type: 'Mutual Funds',
      symbol: 'NIFTYBEES.NSE',
      quantity: 10,
      purchasePrice: 250,
      currentPrice: 270,
      purchaseDate: '2026-01-15',
    }).ok,
    true
  );
  assert.equal(
    validateInvestmentPayload({
      id: 'inv-1',
      ownerId: 'uid-1',
      name: 'x'.repeat(121),
      type: 'Stocks',
      quantity: 1,
      purchasePrice: 1,
      currentPrice: 1,
      purchaseDate: '2026-01-15',
    }).ok,
    false
  );
  assert.equal(
    validateWatchlistPayload({
      id: 'wl-1',
      ownerId: 'uid-1',
      name: 'Parag Parikh Flexi Cap',
      symbol: 'AMFI:122639',
      assetKind: 'Mutual Fund',
      schemeCode: '122639',
      currentPrice: 82.45,
      targetPrice: 78.0,
      currency: 'INR',
      notes: 'Long term core holding',
    }).ok,
    true
  );
  assert.equal(
    validateWatchlistPayload({
      id: 'wl-1',
      ownerId: 'uid-1',
      name: 'Bad Asset',
      symbol: 'XYZ',
      assetKind: 'DerivativeLeverage',
      currentPrice: -10,
      targetPrice: 100,
      currency: 'INR',
    }).ok,
    false
  );
  assert.equal(
    validateVerifiedPricePayload({
      id: 'RELIANCE_2026-12-21',
      ownerId: 'uid-1',
      symbol: 'RELIANCE.BSE',
      date: '2026-12-21',
      closePrice: 0,
      currency: 'INR',
      source: 'CSV Import',
    }).ok,
    false
  );
  assert.equal(
    validateImportedInflationPayload({
      id: 'housing',
      ownerId: 'uid-1',
      category: 'Housing',
      yoyRatePct: 500,
      source: 'MoSPI CSV',
      observationDate: '2026-12-01',
    }).ok,
    false
  );
});

test('sanitizeKycProfile strips unmasked PAN strings and bounds values', () => {
  const cleaned = sanitizeKycProfile({
    status: 'verified_ready',
    panMasked: 'ABCDE1234F', // Raw PAN intentionally passed -> must be stripped
    residencyCity: 'Bangalore',
    annualIncomeBracket: '15L-30L',
    horizonYears: 120,
    drawdownTolerance: 'High',
    riskScore: 140,
    riskTier: 'Aggressive',
    acknowledgedDisclosures: true,
    updatedAt: '2026-12-21T00:00:00Z',
  });
  assert.equal('panMasked' in cleaned, false);
  assert.equal(cleaned.horizonYears, 50);
  assert.equal(cleaned.riskScore, 100);
});

test('sanitizeInvestmentCategories caps at 30 unique entries and sanitizeBudgets filters invalid keys', () => {
  const many = Array.from({ length: 40 }, (_, i) => `Asset ${i}`);
  const cleaned = sanitizeInvestmentCategories([...many, 'asset 0', '']);
  assert.equal(cleaned.length, MAX_INVESTMENT_CATEGORIES);

  const budgets = sanitizeBudgets({
    [ExpenseCategory.FOOD]: 8000,
    [ExpenseCategory.HOUSING]: -100,
    ['InvalidKey' as ExpenseCategory]: 500,
  });
  assert.deepEqual(budgets, { [ExpenseCategory.FOOD]: 8000 });
});

test('date and email validators enforce blueprint patterns', () => {
  assert.equal(isValidDateString('2026-12-21'), true);
  assert.equal(isValidDateString('2026/12/21'), false);
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

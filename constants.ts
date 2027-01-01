import type { User } from './types';
import { ExpenseCategory, TruflationCategory } from './types';

export const GUEST_DEFAULT_USER: User = {
  id: 'guest-local',
  name: 'Guest Investor',
  email: 'guest@local.session',
  subscription: 'premium',
  referralCode: 'FINSIGHT',
  referrals: [],
  picture: `https://ui-avatars.com/api/?name=Guest+Investor&background=9A3412&color=F7F5F0&bold=true`,
  incomeTaxRate: 20,
  monthlyIncome: 0,
};

export const DEFAULT_INVESTMENT_TYPES: string[] = [
  'Stocks',
  'Mutual Funds',
  'Real Estate',
  'Gold',
  'Bonds',
];

export const EXPENSE_TO_TRUFLATION_MAP: Record<ExpenseCategory, TruflationCategory | TruflationCategory[]> = {
  [ExpenseCategory.HOUSING]: [TruflationCategory.RENT, TruflationCategory.UTILITIES],
  [ExpenseCategory.FOOD]: [
    TruflationCategory.DAIRY, 
    TruflationCategory.MEATS, 
    TruflationCategory.FRUITS_VEGETABLES, 
    TruflationCategory.FOOD_AWAY_FROM_HOME
  ],
  [ExpenseCategory.TRANSPORTATION]: [
    TruflationCategory.VEHICLE_PURCHASES,
    TruflationCategory.FUELS_LUBRICANTS,
    TruflationCategory.PUBLIC_TRANSPORT
  ],
  [ExpenseCategory.HEALTHCARE]: TruflationCategory.HEALTH,
  [ExpenseCategory.ENTERTAINMENT]: [TruflationCategory.RECREATION, TruflationCategory.ALCOHOLIC_BEVERAGES],
  [ExpenseCategory.SHOPPING]: TruflationCategory.CLOTHING_FOOTWEAR,
  [ExpenseCategory.EDUCATION]: TruflationCategory.EDUCATION,
  [ExpenseCategory.BILLS_UTILITIES]: TruflationCategory.UTILITIES,
  [ExpenseCategory.OTHER]: TruflationCategory.MISCELLANEOUS,
  // Fix: Keep old categories to avoid breaking unused components until they are deleted
  [ExpenseCategory.FOOD_GROCERIES]: [
    TruflationCategory.DAIRY,
    TruflationCategory.MEATS,
    TruflationCategory.FRUITS_VEGETABLES
  ],
  [ExpenseCategory.RENT_HOUSING]: TruflationCategory.RENT,
  [ExpenseCategory.TRAVEL]: TruflationCategory.PUBLIC_TRANSPORT,
  [ExpenseCategory.EATING_OUT]: TruflationCategory.FOOD_AWAY_FROM_HOME,
  [ExpenseCategory.HEALTH_WELLNESS]: TruflationCategory.HEALTH,
};

export const FINSIGHT_LOGO_BASE64 = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';
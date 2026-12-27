import { TruflationCategory } from '../types';

export const TRUFLATION_PROXY_METADATA = {
  provider: 'Static Reference Inflation Proxy (Built-in)',
  isLiveApi: false,
  snapshotDate: '2026-04-01',
  note: 'Static reference category estimates retained solely as a fallback when no MoSPI/World Bank or user CSV CPI table is imported.',
};

// Static reference category rates (NOT a live Truflation API connection).
const STATIC_CATEGORY_PROXY_RATES: Record<TruflationCategory, number> = {
    [TruflationCategory.FOOD_BEVERAGES]: 6.8,
    [TruflationCategory.DAIRY]: 5.5,
    [TruflationCategory.MEATS]: 4.2,
    [TruflationCategory.FRUITS_VEGETABLES]: 8.1,
    [TruflationCategory.ALCOHOLIC_BEVERAGES]: 3.5,
    [TruflationCategory.FOOD_AWAY_FROM_HOME]: 7.2,
    [TruflationCategory.HOUSING]: 4.5,
    [TruflationCategory.RENT]: 4.8,
    [TruflationCategory.UTILITIES]: 3.9,
    [TruflationCategory.TRANSPORT]: 5.1,
    [TruflationCategory.VEHICLE_PURCHASES]: 2.5,
    [TruflationCategory.FUELS_LUBRICANTS]: -2.1,
    [TruflationCategory.PUBLIC_TRANSPORT]: 6.3,
    [TruflationCategory.CLOTHING_FOOTWEAR]: 4.0,
    [TruflationCategory.HEALTH]: 5.8,
    [TruflationCategory.EDUCATION]: 6.5,
    [TruflationCategory.COMMUNICATION]: 1.2,
    [TruflationCategory.RECREATION]: 4.9,
    [TruflationCategory.MISCELLANEOUS]: 3.7,
};

// Static city-specific proxy rates (Not live MoSPI CPI-Urban feed)
const STATIC_CITY_PROXY_MULTIPLIERS: Record<string, Record<TruflationCategory, number>> = {
    'Delhi': {
        ...STATIC_CATEGORY_PROXY_RATES,
        [TruflationCategory.HOUSING]: 5.2,
        [TruflationCategory.RENT]: 5.5,
        [TruflationCategory.TRANSPORT]: 4.8,
        [TruflationCategory.FOOD_AWAY_FROM_HOME]: 7.5,
    },
    'Mumbai': {
        ...STATIC_CATEGORY_PROXY_RATES,
        [TruflationCategory.HOUSING]: 6.5,
        [TruflationCategory.RENT]: 7.0,
        [TruflationCategory.TRANSPORT]: 5.5,
        [TruflationCategory.FOOD_AWAY_FROM_HOME]: 8.0,
        [TruflationCategory.EDUCATION]: 7.2,
    },
    'Bangalore': {
        ...STATIC_CATEGORY_PROXY_RATES,
        [TruflationCategory.HOUSING]: 6.0,
        [TruflationCategory.RENT]: 6.8,
        [TruflationCategory.TRANSPORT]: 5.8,
        [TruflationCategory.FOOD_AWAY_FROM_HOME]: 7.8,
        [TruflationCategory.EDUCATION]: 7.0,
    },
    'Kolkata': {
        ...STATIC_CATEGORY_PROXY_RATES,
        [TruflationCategory.HOUSING]: 3.8,
        [TruflationCategory.RENT]: 4.0,
        [TruflationCategory.TRANSPORT]: 4.5,
        [TruflationCategory.FOOD_AWAY_FROM_HOME]: 6.5,
    },
};

const STATIC_NATIONAL_CPI_PROXY = 5.1;

const STATIC_CITY_OVERALL_PROXY: Record<string, number> = {
    'Delhi': 5.4,
    'Mumbai': 6.1,
    'Bangalore': 5.9,
    'Kolkata': 4.6,
};

export const getCityAverageInflation = (city?: string): number | null => {
    if (city && STATIC_CITY_OVERALL_PROXY[city]) {
        return STATIC_CITY_OVERALL_PROXY[city];
    }
    return null;
};

export const getTruflationInflationRates = (city?: string): Readonly<Record<TruflationCategory, number>> => {
  if (city && STATIC_CITY_PROXY_MULTIPLIERS[city]) {
      return { ...STATIC_CITY_PROXY_MULTIPLIERS[city] };
  }
  return { ...STATIC_CATEGORY_PROXY_RATES };
};

export const getNationalAverageInflation = (): number => {
    return STATIC_NATIONAL_CPI_PROXY;
};

import React, { useMemo } from 'react';
import type { Expense } from '../types';
import { ExpenseCategory } from '../types';
import { formatCurrency } from '../utils/calculations';

interface ExpenseChartProps {
  expenses: Expense[];
}

const COLORS = [
  '#3B82F6', // primary
  '#22C55E', // positive
  '#F59E0B', // neutral
  '#EF4444', // negative
  '#8B5CF6', // primary-accent
  '#EC4899', // pink-500
  '#14B8A6', // teal-500
  '#6366F1', // indigo-500
];

const ExpenseChart: React.FC<ExpenseChartProps> = ({ expenses }) => {
  const categoryTotals = useMemo(() => {
    const totals: { [key in ExpenseCategory]?: number } = {};
    for (const expense of expenses) {
      totals[expense.category] = (totals[expense.category] || 0) + expense.amount;
    }
    return Object.entries(totals)
      .map(([category, amount]) => ({ category: category as ExpenseCategory, amount: amount as number }))
      .filter(item => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  const totalExpenses = useMemo(() => categoryTotals.reduce((sum, item) => sum + item.amount, 0), [categoryTotals]);

  if (totalExpenses === 0) {
    return (
      <div className="text-center py-10">
        <p className="text-brand-muted">Enter some expenses to see your spending breakdown.</p>
      </div>
    );
  }

  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  let accumulatedAngle = 0;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative w-48 h-48 sm:w-56 sm:h-56 flex-shrink-0">
        <svg viewBox="0 0 100 100" className="transform -rotate-90">
          {categoryTotals.map(({ amount }, index) => {
            const percentage = (amount / totalExpenses);
            const rotation = accumulatedAngle * 360;
            accumulatedAngle += percentage;

            return (
              <circle
                key={index}
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke={COLORS[index % COLORS.length]}
                strokeWidth="10"
                strokeDasharray={`${percentage * circumference} ${circumference}`}
                style={{ transform: `rotate(${rotation}deg)`, transformOrigin: '50% 50%' }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs text-slate-500 dark:text-slate-400">Total Monthly</span>
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{formatCurrency(totalExpenses)}</span>
        </div>
      </div>
      <div className="w-full max-w-xs">
        <ul className="space-y-2">
          {categoryTotals.map(({ category, amount }, index) => {
            const percentage = (amount / totalExpenses) * 100;
            return (
              <li key={category} className="flex items-center justify-between text-xs">
                <div className="flex items-center">
                  <span
                    className="w-3 h-3 rounded-full mr-3"
                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                  ></span>
                  <span className="text-slate-600 dark:text-slate-400">{category}</span>
                </div>
                <div className="font-semibold font-mono tabular-nums text-right text-slate-900 dark:text-white">
                  {percentage.toFixed(1)}%
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default ExpenseChart;

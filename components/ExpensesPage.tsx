

import React, { useState, useMemo, useEffect } from 'react';
import type { Expense, AiMode } from '../types';
import { ExpenseCategory } from '../types';
import Card from './Card';
import ExpenseChart from './ExpenseChart';
import { 
    HomeIcon, LightBulbIcon, ShoppingCartIcon, TruckIcon, ReceiptPercentIcon, ShoppingBagIcon, 
    HeartIcon, TicketIcon, BuildingLibraryIcon, QuestionMarkCircleIcon, SparklesIcon
} from './Icons';


interface ExpensesPageProps {
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;
  income: number;
  updateIncome: (income: number) => void;
  navigateToAiAdvisor: (mode: AiMode) => void;
}

const ExpenseCategoryInput: React.FC<{
  category: ExpenseCategory;
  description: string;
  icon: React.ReactNode;
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;
}> = ({ category, description, icon, expenses, addExpense, updateExpense, deleteExpense }) => {
  
  const consolidatedExpense = useMemo(() => 
    expenses.find(e => e.category === category && e.name === `Monthly Total: ${category}`),
    [expenses, category]
  );

  const [amount, setAmount] = useState(consolidatedExpense?.amount.toString() || '');

  useEffect(() => {
    setAmount(consolidatedExpense?.amount.toString() || '');
  }, [consolidatedExpense]);

  const handleBlur = () => {
    const value = parseFloat(amount);
    
    if (!isNaN(value) && value > 0) {
      if (consolidatedExpense) {
        if (consolidatedExpense.amount !== value) {
          updateExpense({ ...consolidatedExpense, amount: value });
        }
      } else {
        addExpense({ name: `Monthly Total: ${category}`, amount: value, category });
      }
    } else {
      if (consolidatedExpense) {
        deleteExpense(consolidatedExpense.id);
      }
      setAmount(''); // Clear input if invalid or zero
    }
  };

  return (
    <div className="bg-gray-50 p-4 rounded-lg flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center space-x-3 mb-2">
          {icon}
          <h4 className="font-semibold text-brand-dark">{category}</h4>
        </div>
        <p className="text-xs text-brand-muted">{description}</p>
      </div>
      <div className="relative mt-4">
        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-brand-muted">₹</span>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          className="pl-7 pr-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-brand-primary focus:border-brand-primary w-full"
          placeholder="0"
          aria-label={`${category} amount`}
        />
      </div>
    </div>
  );
};

const ExpensesPage: React.FC<ExpensesPageProps> = (props) => {
  const { income, updateIncome, navigateToAiAdvisor } = props;

  const [localIncome, setLocalIncome] = useState(income > 0 ? income.toString() : '');

  useEffect(() => {
    setLocalIncome(income > 0 ? income.toString() : '');
  }, [income]);

  const handleIncomeUpdate = () => {
    const newIncome = parseFloat(localIncome);
    if (!isNaN(newIncome) && newIncome >= 0) {
      updateIncome(newIncome);
    } else if (localIncome.trim() === '') {
      updateIncome(0);
    }
    else {
      setLocalIncome(income > 0 ? income.toString() : ''); // Reset if invalid
    }
  };

  const essentialCategories = [
    { category: ExpenseCategory.RENT_HOUSING, description: 'Rent, Mortgage, Property Tax & Maintenance, Hotels', icon: <HomeIcon className="h-6 w-6 text-indigo-500" /> },
    { category: ExpenseCategory.BILLS_UTILITIES, description: 'Gas, Electricity, Fuel Oil & Water', icon: <LightBulbIcon className="h-6 w-6 text-yellow-500" /> },
    { category: ExpenseCategory.FOOD_GROCERIES, description: 'Food & Non-Alcoholic Beverages', icon: <ShoppingCartIcon className="h-6 w-6 text-green-500" /> },
    { category: ExpenseCategory.TRAVEL, description: 'Vehicle Purchases, Gasoline, Other expenses, Public Transport, Air Transport', icon: <TruckIcon className="h-6 w-6 text-blue-500" /> },
  ];

  const discretionaryCategories = [
     { category: ExpenseCategory.EATING_OUT, description: 'Restaurants, Cafes, and other food services', icon: <ReceiptPercentIcon className="h-6 w-6 text-red-500" /> },
     { category: ExpenseCategory.SHOPPING, description: 'Clothing, Footwear, and other retail goods', icon: <ShoppingBagIcon className="h-6 w-6 text-pink-500" /> },
     { category: ExpenseCategory.HEALTH_WELLNESS, description: 'Healthcare services, Gym, and wellness products', icon: <HeartIcon className="h-6 w-6 text-rose-500" /> },
     { category: ExpenseCategory.ENTERTAINMENT, description: 'Movies, Events, Subscriptions, and Leisure', icon: <TicketIcon className="h-6 w-6 text-purple-500" /> },
     { category: ExpenseCategory.EDUCATION, description: 'Tuition, Books, Courses, and Supplies', icon: <BuildingLibraryIcon className="h-6 w-6 text-cyan-500" /> },
     { category: ExpenseCategory.OTHER, description: 'Any other miscellaneous spending', icon: <QuestionMarkCircleIcon className="h-6 w-6 text-gray-500" /> },
  ];
  

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-brand-dark">Monthly Expenses</h2>
          <p className="text-brand-muted mt-1">Enter your total monthly spending for each category. This will be used to calculate your personal inflation.</p>
        </div>
        <div className="relative mt-4 md:mt-0">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-brand-muted">₹</span>
            <input
                type="number"
                value={localIncome}
                onChange={(e) => setLocalIncome(e.target.value)}
                onBlur={handleIncomeUpdate}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                className="pl-7 pr-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-brand-primary focus:border-brand-primary w-56"
                aria-label="Monthly Income"
                placeholder="Your Monthly Income"
            />
        </div>
      </div>
      
       <Card>
          <h3 className="text-xl font-semibold mb-4">Spending Breakdown</h3>
          <ExpenseChart expenses={props.expenses} />
        </Card>

       <Card className="bg-indigo-50 border-indigo-200 border">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-brand-dark">Feeling the Pinch?</h3>
              <p className="text-brand-muted mt-1 text-sm">
                Let our AI analyze your spending and find personalized ways to save money. It's quick, easy, and might uncover savings you hadn't thought of.
              </p>
            </div>
            <button
              onClick={() => navigateToAiAdvisor('expense')}
              className="w-full md:w-auto bg-brand-primary text-white font-bold py-2.5 px-6 rounded-lg flex items-center justify-center hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <SparklesIcon className="h-5 w-5 mr-2" />
              <span>Analyze My Expenses</span>
            </button>
          </div>
        </Card>

      <div className="space-y-6">
        <h3 className="text-xl font-semibold">Essential Expenses (Monthly)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {essentialCategories.map(catInfo => <ExpenseCategoryInput key={catInfo.category} {...catInfo} {...props} />)}
        </div>
      </div>
      
       <div className="space-y-6">
        <h3 className="text-xl font-semibold">Discretionary Expenses (Monthly)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {discretionaryCategories.map(catInfo => <ExpenseCategoryInput key={catInfo.category} {...catInfo} {...props} />)}
        </div>
      </div>
    </div>
  );
};

export default ExpensesPage;

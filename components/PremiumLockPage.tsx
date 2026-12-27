
import React from 'react';
import Card from './Card';
import { LockClosedIcon, SparklesIcon } from './Icons';
import { Page } from '../types';

interface PremiumLockPageProps {
    setActivePage: (page: Page) => void;
}

const PremiumLockPage: React.FC<PremiumLockPageProps> = ({ setActivePage }) => {
  return (
    <div className="flex items-center justify-center p-4">
      <Card className="max-w-lg w-full text-center">
        <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-amber-100 dark:bg-amber-900/40">
          <LockClosedIcon className="h-8 w-8 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">Premium Feature Locked</h2>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Access to the AI Advisor and advanced Investment Portfolio tracking is an exclusive feature for our premium subscribers.
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={() => setActivePage('account')}
            className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-[#2563EB] hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
          >
            <SparklesIcon className="h-5 w-5 mr-2" />
            Manage Subscription
          </button>
        </div>
         <div className="mt-4">
            <button
                onClick={() => setActivePage('dashboard')}
                className="text-sm font-medium text-[#2563EB] dark:text-[#3B82F6] hover:underline"
            >
                Go back to Dashboard
            </button>
        </div>
      </Card>
    </div>
  );
};

export default PremiumLockPage;


import React, { useState, useEffect } from 'react';
import type { Page, User } from '../types';
import Card from './Card';
import {
  UserCircleIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  ArrowRightOnRectangleIcon,
} from './Icons';

interface AccountPageProps {
  user: User;
  updateUser: (updatedFields: Partial<User>) => void;
  isAuthenticated?: boolean;
  authLoading?: boolean;
  onSignIn?: () => void;
  onSignOut?: () => void;
  hasLocalDataToImport?: boolean;
  onImportLocalData?: () => void;
  setActivePage?: (page: Page) => void;
  isGoogleFormsConnected?: boolean;
}

const AccountPage: React.FC<AccountPageProps> = ({
  user,
  updateUser,
  isAuthenticated = false,
  authLoading = false,
  onSignIn,
  onSignOut,
  hasLocalDataToImport = false,
  onImportLocalData,
  setActivePage,
  isGoogleFormsConnected = false,
}) => {
  const [copySuccess, setCopySuccess] = useState(false);
  const [taxRate, setTaxRate] = useState(user.incomeTaxRate.toString());
  const [monthlyIncome, setMonthlyIncome] = useState((user.monthlyIncome || 0).toString());

  useEffect(() => {
    setTaxRate(user.incomeTaxRate.toString());
    setMonthlyIncome((user.monthlyIncome || 0).toString());
  }, [user.id, user.incomeTaxRate, user.monthlyIncome]);

  const handleCopy = () => {
    navigator.clipboard.writeText(user.referralCode).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleTaxRateBlur = () => {
    const newRate = parseFloat(taxRate);
    if (!isNaN(newRate) && newRate >= 0 && newRate <= 100) {
      if (user.incomeTaxRate !== newRate) updateUser({ incomeTaxRate: newRate });
    } else {
      setTaxRate(user.incomeTaxRate.toString());
    }
  };

  const handleMonthlyIncomeBlur = () => {
    const newIncome = parseFloat(monthlyIncome);
    if (!isNaN(newIncome) && newIncome >= 0) {
      if (user.monthlyIncome !== newIncome) updateUser({ monthlyIncome: newIncome });
    } else {
      setMonthlyIncome((user.monthlyIncome || 0).toString());
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Account &amp; Security
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage your profile, KYC verification status, cloud sync, and referrals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isAuthenticated && hasLocalDataToImport && onImportLocalData && (
            <button
              type="button"
              disabled={authLoading}
              onClick={onImportLocalData}
              className="rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Import Local Records
            </button>
          )}
          {isAuthenticated ? (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignOut}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <ArrowRightOnRectangleIcon className="h-4 w-4" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {authLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <h3 className="text-base font-bold mb-4 text-slate-900 dark:text-white">
              Profile Information
            </h3>
            <div className="space-y-4">
              <div className="flex items-center">
                <UserCircleIcon className="h-6 w-6 text-slate-400 mr-3" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Name</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.name}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{user.email}</p>
              </div>
              <div>
                <label htmlFor="monthly-income" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Monthly Income (Post-Tax INR)
                </label>
                <input
                  type="number"
                  id="monthly-income"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  onBlur={handleMonthlyIncomeBlur}
                  className="form-input mt-1 w-full tabular-nums"
                  placeholder="e.g., 75000"
                  min="0"
                />
              </div>
              <div>
                <label htmlFor="tax-rate" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Avg. Income Tax Rate (%)
                </label>
                <input
                  type="number"
                  id="tax-rate"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  onBlur={handleTaxRateBlur}
                  className="form-input mt-1 w-full tabular-nums"
                  placeholder="e.g., 20"
                  min="0"
                  max="100"
                />
              </div>
            </div>
          </Card>

          <Card>
            <h3 className="text-base font-bold mb-3 text-slate-900 dark:text-white">
              KYC &amp; Google Forms Readiness
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Suitability Tier</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {user.kycProfile?.riskTier || 'Not configured'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">PAN Mask</span>
                <span className="font-mono text-slate-900 dark:text-white">
                  {user.kycProfile?.panMasked || 'None'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Google Forms OAuth</span>
                <span className={isGoogleFormsConnected ? 'text-[#059669] font-semibold' : 'text-slate-500'}>
                  {isGoogleFormsConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              {setActivePage && (
                <button
                  type="button"
                  onClick={() => setActivePage('kyc')}
                  className="w-full mt-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Open KYC &amp; Google Forms
                </button>
              )}
            </div>
          </Card>

          <Card>
            <h3 className="text-base font-bold mb-3 text-slate-900 dark:text-white">Subscription</h3>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Current Plan</p>
                <p className="font-bold text-base text-[#2563EB] dark:text-[#3B82F6] capitalize">
                  {user.subscription}
                </p>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card>
            <h3 className="text-base font-bold mb-2 text-slate-900 dark:text-white">Referral Program</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Share your FinSight invite code to unlock workspace collaboration rewards.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-3">
              <input
                type="text"
                readOnly
                value={user.referralCode}
                aria-label="Your referral code"
                className="form-input flex-grow w-full font-mono text-center sm:text-left"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="w-full sm:w-auto flex items-center justify-center rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                {copySuccess ? (
                  <CheckIcon className="h-4 w-4 mr-1.5 text-emerald-300" />
                ) : (
                  <ClipboardDocumentIcon className="h-4 w-4 mr-1.5" />
                )}
                <span>{copySuccess ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>
          </Card>

          <Card className="p-0 overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Referral History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-[#0B1426] border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="p-3 font-semibold">Referred User</th>
                    <th className="p-3 font-semibold">Date</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Reward</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {user.referrals.length > 0 ? (
                    user.referrals.map((ref) => (
                      <tr key={ref.id} className="hover:bg-slate-50 dark:hover:bg-[#172338]/60">
                        <td className="p-3 font-medium text-slate-900 dark:text-slate-200">
                          {ref.referredUserName}
                        </td>
                        <td className="p-3 text-slate-500 dark:text-slate-400 font-mono text-xs">
                          {ref.date}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                              ref.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {ref.status}
                          </span>
                        </td>
                        <td className="p-3 font-medium text-[#059669] dark:text-emerald-400">
                          {ref.reward}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="text-center p-6 text-xs text-slate-500 dark:text-slate-400">
                        You haven&apos;t referred anyone yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AccountPage;

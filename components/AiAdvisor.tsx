
import React, { useState, useCallback, useEffect } from 'react';
import type {
  Investment,
  Expense,
  PersonalFinanceData,
  AiExpenseSuggestion,
  AiPortfolioSuggestion,
  GroundingSource,
  AiMode,
  SupportedCurrency,
} from '../types';
import { ExpenseCategory } from '../types';
import {
  getExpenseReductionSuggestions,
  getPortfolioSuggestions,
  getQuickAnswer,
  getDeepAnswer,
  getGroundedAnswer,
  type GeminiCallMeta,
} from '../services/geminiService';
import Card from './Card';
import { SparklesIcon, BoltIcon, CpuChipIcon, MagnifyingGlassIcon, BanknotesIcon } from './Icons';
import Spinner from './Spinner';
import { formatCurrency } from '../utils/calculations';

interface AiAdvisorProps {
  expenses: Expense[];
  investments: Investment[];
  data?: PersonalFinanceData;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
  geminiMeta?: GeminiCallMeta;
  initialMode?: AiMode | null;
  clearInitialMode?: () => void;
}

const analysisCategories = [
    ExpenseCategory.HOUSING,
    ExpenseCategory.FOOD,
    ExpenseCategory.TRANSPORTATION,
    ExpenseCategory.BILLS_UTILITIES,
    ExpenseCategory.HEALTHCARE,
    ExpenseCategory.ENTERTAINMENT,
    ExpenseCategory.SHOPPING,
    ExpenseCategory.EDUCATION,
    ExpenseCategory.OTHER,
];

const AiAdvisor: React.FC<AiAdvisorProps> = ({
  expenses,
  investments,
  data,
  currency = 'INR',
  fxUsdToInr = null,
  geminiMeta,
  initialMode,
  clearInitialMode,
}) => {
  const [mode, setMode] = useState<AiMode>(initialMode || 'expense');
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState<string | AiExpenseSuggestion[] | AiPortfolioSuggestion[] | null>(null);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('');

  useEffect(() => {
    if (initialMode) {
        setMode(initialMode);
        if (initialMode === 'expense' || initialMode === 'portfolio') {
          handleGenerate(initialMode);
        }
        clearInitialMode?.();
    }
  }, [initialMode, clearInitialMode]);

  const handleGenerate = useCallback(async (currentMode?: AiMode) => {
    const modeToUse = currentMode || mode;
    if (isLoading) return;
    if ((modeToUse === 'quick' || modeToUse === 'deep' || modeToUse === 'grounded') && !query) return;

    setIsLoading(true);
    setError(null);
    setResponse(null);
    setSources([]);

    const contextSummary = data
      ? `Net Worth: ${formatCurrency(data.netWorth, currency, fxUsdToInr)}, Monthly Expenses: ${formatCurrency(
          data.totalExpenses,
          currency,
          fxUsdToInr
        )}, Personal Inflation: ${data.personalInflation.toFixed(2)}%, Nominal CAGR: ${data.investmentCAGR.toFixed(
          2
        )}%, Savings Rate: ${data.savingsRate.toFixed(1)}%`
      : undefined;

    try {
      let result: any;
      switch (modeToUse) {
        case 'expense':
          if (expenses.length === 0) {
            setError("Please add some expenses first in the 'Inflation Calculator' tab.");
            setIsLoading(false);
            return;
          }
          result = await getExpenseReductionSuggestions(expenses, expenseCategoryFilter || null, data, geminiMeta);
          break;
        case 'portfolio':
           if (investments.length === 0) {
            setError("Please add some investments first in the 'Portfolio' tab.");
            setIsLoading(false);
            return;
          }
          result = await getPortfolioSuggestions(investments, data, geminiMeta);
          break;
        case 'quick':
          result = await getQuickAnswer(query, contextSummary, geminiMeta);
          break;
        case 'deep':
          result = await getDeepAnswer(query, contextSummary, geminiMeta);
          break;
        case 'grounded':
          const groundedResult = await getGroundedAnswer(query, contextSummary, geminiMeta);
          result = groundedResult.text;
          setSources(groundedResult.sources);
          break;
      }
       if (result === null) {
          setError('Could not get a response from Gemini. Verify GEMINI_API_KEY configuration in Data Quality Centre and try again.');
        } else {
          setResponse(result);
        }
    } catch (err) {
      setError('An error occurred. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [mode, query, expenses, investments, data, currency, fxUsdToInr, geminiMeta, isLoading, expenseCategoryFilter]);

  const renderResponse = () => {
    if (!response) return null;

    if (mode === 'expense' && Array.isArray(response)) {
      return (
        <div className="space-y-3">
          {(response as AiExpenseSuggestion[]).sort((a,b) => b.priority - a.priority).map((item, index) => (
            <Card key={index} className="bg-slate-50 dark:bg-[#172338]">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{item.suggestion}</p>
              {item.rationale && <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">{item.rationale}</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm mt-2 text-slate-500 dark:text-slate-400">
                <span>Category: <span className="font-medium text-slate-800 dark:text-slate-200">{item.category}</span></span>
                <span>Priority: <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">{item.priority}/5</span></span>
              </div>
            </Card>
          ))}
        </div>
      );
    }

    if (mode === 'portfolio' && Array.isArray(response)) {
      return (
        <div className="space-y-3">
          {(response as AiPortfolioSuggestion[]).map((item, index) => (
            <Card key={index} className="bg-slate-50 dark:bg-[#172338]">
              <p className="font-semibold text-[#2563EB] dark:text-[#3B82F6]">{item.area}: <span className="text-slate-900 dark:text-slate-100">{item.suggestion}</span></p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.reasoning}</p>
              <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Risk Level: {item.risk_level}</p>
            </Card>
          ))}
        </div>
      );
    }
    
    return <div className="prose prose-sm dark:prose-invert max-w-none text-slate-800 dark:text-slate-200" dangerouslySetInnerHTML={{__html: (response as string).replace(/\n/g, '<br />')}} />;
  };

  const ModeButton = ({ id, icon, label, description }: { id: AiMode, icon: React.ReactNode, label: string, description: string }) => (
    <button
      onClick={() => setMode(id)}
      className={`w-full p-4 text-left rounded-lg transition-colors border ${
        mode === id
          ? 'bg-blue-50 border-[#2563EB] dark:bg-blue-950/30 dark:border-[#3B82F6]'
          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 dark:bg-[#172338] dark:hover:bg-slate-800 dark:border-slate-700'
      }`}
    >
      <div className="flex items-center space-x-3">
        {icon}
        <span className="font-semibold text-slate-900 dark:text-white">{label}</span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</p>
    </button>
  );

  return (
    <div className="space-y-6">
       <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">FinSight Research Assistant</h2>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Qualitative insights powered by Gemini, strictly grounded in FinSight&apos;s deterministic calculation engine.</p>
      </div>

      <Card>
        <div className="flex flex-col space-y-3">
          <div>
            <ModeButton id="expense" icon={<BanknotesIcon className="h-5 w-5 text-positive"/>} label="Reduce Expenses" description="Analyze spending for savings opportunities."/>
            {mode === 'expense' && (
              <div className="mt-3 px-4">
                  <label htmlFor="category-filter" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Focus analysis on (optional):
                  </label>
                  <select
                    id="category-filter"
                    value={expenseCategoryFilter}
                    onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-[#0B1426] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="">All Categories</option>
                    {analysisCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
              </div>
            )}
          </div>
          <ModeButton id="portfolio" icon={<SparklesIcon className="h-5 w-5 text-indigo-500 dark:text-indigo-400"/>} label="Analyze Portfolio" description="Get insights on diversification and risk."/>
          <ModeButton id="quick" icon={<BoltIcon className="h-5 w-5 text-amber-500 dark:text-yellow-400"/>} label="Quick Answer" description="Fast responses for general financial queries."/>
          <ModeButton id="deep" icon={<CpuChipIcon className="h-5 w-5 text-blue-600 dark:text-blue-400"/>} label="Deep Analysis" description="In-depth analysis for complex questions."/>
          <ModeButton id="grounded" icon={<MagnifyingGlassIcon className="h-5 w-5 text-red-600 dark:text-red-400"/>} label="Web Search" description="Get answers based on current events."/>
        </div>

        {['quick', 'deep', 'grounded'].includes(mode) && (
          <div className="mt-4">
             <label htmlFor="ai-query" className="sr-only">Your financial question</label>
            <input
              id="ai-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask a financial question..."
              className="w-full p-2 bg-white dark:bg-[#0B1426] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
        )}
        
        <button
          onClick={() => handleGenerate()}
          disabled={isLoading}
          className="mt-4 w-full bg-[#2563EB] text-white font-bold py-2.5 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-400 dark:disabled:bg-slate-600 hover:bg-blue-700 transition-colors"
        >
          {isLoading ? <Spinner /> : <SparklesIcon className="h-5 w-5 mr-2" />}
          <span>
            {mode === 'expense' || mode === 'portfolio' ? `Generate Analysis` : `Get Answer`}
          </span>
        </button>
      </Card>

      {(isLoading || response || error) && (
        <Card>
          <h3 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">AI Response</h3>
          {isLoading && <div className="flex justify-center p-8"><Spinner /></div>}
          {error && <p className="text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 p-3 rounded-md text-sm">{error}</p>}
          {response && renderResponse()}
          {sources.length > 0 && (
             <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                <h4 className="text-sm font-semibold mb-2 text-slate-700 dark:text-slate-300">Sources:</h4>
                <ul className="list-disc list-inside space-y-1">
                    {sources.map((source, index) => (
                        <li key={index} className="text-xs">
                            <a href={source.uri} target="_blank" rel="noopener noreferrer" className="text-[#2563EB] dark:text-blue-400 hover:underline">
                                {source.title || source.uri}
                            </a>
                        </li>
                    ))}
                </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

export default AiAdvisor;

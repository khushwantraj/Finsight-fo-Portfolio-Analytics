import React from 'react';
import type { ResearchWorkspaceState } from '../../types/research';
import { DEFAULT_FRESHNESS_POLICY } from '../../utils/research/researchQuality';

interface FinancialMethodologyViewProps {
  state: ResearchWorkspaceState;
}

const SECTIONS: Array<{ num: string; title: string; items: string[] }> = [
  {
    num: '01',
    title: 'Annualisation & Day-Count Conventions',
    items: [
      'Periodic return annualisation factors: Daily = 252 trading periods, Weekly = 52, Monthly = 12, Quarterly = 4.',
      'Elapsed years for exact trailing CAGR uses calendar days divided by 365.25.',
      'Trailing horizons (3Y / 5Y / 10Y) require full elapsed observation history; shorter series strictly display N/A and are never extrapolated.',
      'Rolling return windows (1Y / 3Y / 5Y) validate actual elapsed dates rather than trusting array index counts alone.',
    ],
  },
  {
    num: '02',
    title: 'Return & Drawdown Formulas',
    items: [
      'Exact CAGR: ((V_end / V_start)^(1 / years) - 1) * 100.',
      'Price-only AMFI NAV series exclude dividend reinvestments unless confirmed growth/accumulation units; price-only series are never labelled total return.',
      'Maximum drawdown reports both signed negative % (e.g. -25.00%) and positive magnitude % (25.00%), along with peak date/value, trough date/value, recovery date, time underwater, and unrecovered flag.',
    ],
  },
  {
    num: '03',
    title: 'Risk, Tail Risk & Higher Moments',
    items: [
      'Volatility uses sample standard deviation (n - 1 denominator) scaled by sqrt(annualisation factor).',
      'Downside deviation and semi-variance evaluate shortfalls against the Minimum Acceptable Return (periodic risk-free rate, or 0 if unset) across all observations.',
      'Historical Value at Risk (VaR) and Conditional VaR (CVaR) require a minimum of 20 observations for 95% confidence and 60 observations for 99% confidence.',
      'Skewness and excess kurtosis are reported only when finite and with at least 4 valid return periods.',
    ],
  },
  {
    num: '04',
    title: 'Risk-Adjusted Ratios & Risk-Free Rate Rule',
    items: [
      'FinSight never silently assumes a 0% risk-free rate. When the risk-free rate is blank/unset, Sharpe Ratio, Treynor Ratio, M-Squared, and Jensen’s Alpha strictly return N/A.',
      'Sharpe Ratio: (mean excess return / std dev of excess return) * sqrt(annualisation factor).',
      'Sortino Ratio: annualised excess return divided by annualised downside deviation.',
      'Calmar Ratio: since-inception CAGR divided by maximum drawdown magnitude.',
      'Omega Ratio: sum of gains above threshold divided by sum of losses below threshold.',
    ],
  },
  {
    num: '05',
    title: 'Benchmark-Relative Analytics & Proxy Disclosure',
    items: [
      'Fund and benchmark return series are strictly date-aligned using inner joins on ISO dates — never truncated independently by length.',
      'Requires a minimum of 6 paired return observations to compute Beta, Correlation, Tracking Error, Information Ratio, Capture Ratios, and Jensen’s Alpha.',
      'If benchmark variance is zero, Beta and Treynor Ratio return N/A rather than NaN/Infinity.',
      'Proxy benchmarks (when official licensed total-return indices are unavailable) are visibly labelled [Proxy] everywhere they appear.',
    ],
  },
  {
    num: '06',
    title: 'Historical FX Conversion & Double-Conversion Guard',
    items: [
      'Cross-currency conversion applies strictly dated historical FX observations with zero future look-ahead.',
      'Quotation convention: { base, quote, rate } represents 1 base = rate quote. Reciprocal pairs are automatically inverted when needed.',
      'If source currency equals reporting currency, the series passes through untouched (double-conversion guard).',
      'Today’s spot FX rate is never applied retroactively across historical NAV observations.',
    ],
  },
  {
    num: '07',
    title: 'Fee Handling, Missing Data & Deduplication',
    items: [
      'NAV returns are already net of ongoing charges; OCF/TER is never deducted a second time from net NAV.',
      'Missing ongoing charges (OCF/TER) strictly display N/A — never 0.00% — and default to insufficient_data in screening rules.',
      'Quantitative screening runs at Level 1 (Fund Strategy) selecting one representative share class per strategy (preferring Direct Growth) to eliminate share-class double-counting.',
      'Peer-group percentile rankings use tie-consistent mid-ranks and are automatically suppressed when fewer than 5 valid strategies exist.',
    ],
  },
];

const FinancialMethodologyView: React.FC<FinancialMethodologyViewProps> = ({ state }) => {
  const policy = state.freshnessPolicy || DEFAULT_FRESHNESS_POLICY;
  return (
    <div className="space-y-6">
      <header className="border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F4C81] dark:text-sky-400">
          Transparent Formula Reference // Screening Engine v2.0.0
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-none mt-1">
          Financial Methodology &amp; Governance
        </h1>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SECTIONS.map((s) => (
          <article key={s.num} className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#9A3412] dark:text-[#EA580C]">
              Section {s.num}
            </p>
            <h2 className="font-serif text-xl font-bold">{s.title}</h2>
            <ul className="space-y-1.5 list-disc pl-4 text-[#5A5D64] dark:text-[#A8A29E] leading-relaxed">
              {s.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
        ))}

        <article className="border border-[#1C1D1F]/20 bg-white dark:bg-[#1C1D20] p-4 space-y-2 text-xs">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#9A3412] dark:text-[#EA580C]">
            Section 08
          </p>
          <h2 className="font-serif text-xl font-bold">Active Freshness Policy</h2>
          <dl className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
            <div><dt className="text-[#5A5D64]">Current</dt><dd className="font-bold">≤ {policy.maxCurrentBusinessDays} bus. days</dd></div>
            <div><dt className="text-[#5A5D64]">Delayed</dt><dd className="font-bold">≤ {policy.maxDelayedBusinessDays} bus. days</dd></div>
            <div><dt className="text-[#5A5D64]">Stale</dt><dd className="font-bold">≤ {policy.maxStaleBusinessDays} bus. days</dd></div>
            <div><dt className="text-[#5A5D64]">FX Max Age</dt><dd className="font-bold">≤ {policy.maxFxAgeBusinessDays} bus. days</dd></div>
          </dl>
          <p className="text-[11px] text-[#5A5D64] pt-1 border-t border-[#1C1D1F]/10">
            {policy.holidayCalendarNote}
          </p>
          <p className="text-[11px] text-[#5A5D64]">
            Configured Risk-Free Rate: <strong>{state.riskFreeRatePct != null ? `${state.riskFreeRatePct.toFixed(2)}%` : 'Unset (N/A)'}</strong>
            {state.riskFreeRateSource ? ` — ${state.riskFreeRateSource}` : ''}
          </p>
        </article>
      </div>
    </div>
  );
};

export default FinancialMethodologyView;

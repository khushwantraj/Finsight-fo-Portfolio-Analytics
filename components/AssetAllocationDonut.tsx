import React, { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Investment, SupportedCurrency } from '../types';
import { formatCurrency } from '../utils/calculations';
import {
  computeAssetClassAllocation,
  type AssetClassSlice,
} from '../utils/portfolioAnalytics';
import Card from './Card';
import MethodologyTooltip from './MethodologyTooltip';

interface AssetAllocationDonutProps {
  investments: Investment[];
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
  onSelectAssetClass?: (slice: AssetClassSlice) => void;
}

const AssetAllocationDonut: React.FC<AssetAllocationDonutProps> = ({
  investments,
  currency = 'INR',
  fxUsdToInr = null,
  onSelectAssetClass,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const allocation = useMemo(() => computeAssetClassAllocation(investments), [investments]);

  const activeSlices = useMemo(
    () => allocation.slices.filter((slice) => slice.valueInr > 0),
    [allocation.slices]
  );

  const focusedSlice = hoveredKey
    ? allocation.slices.find((slice) => slice.key === hoveredKey) || null
    : null;

  const isClickable = Boolean(onSelectAssetClass);

  return (
    <Card className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="font-serif text-2xl font-bold leading-tight text-[#1C1D1F] dark:text-[#F3EFE6]">
              Asset Allocation (Equity, Debt, Gold &amp; Mutual Funds)
            </h3>
            <MethodologyTooltip
              title="Asset Class Distribution"
              formula="Asset Share % = (Σ Asset Class Current Value / Total Portfolio Value) × 100"
              source="Live & Imported Portfolio Holdings Valuation"
              limitation="Holdings outside Equity, Debt, Gold, and Mutual Funds (e.g., Real Estate or Crypto) roll into an Other slice when present."
            />
          </div>
          <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E] mt-0.5">
            Hover slices or select an asset class to inspect exposure and jump to underlying holdings.
          </p>
        </div>
        {allocation.totalHoldings > 0 && (
          <span className="font-mono tabular-nums text-[11px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E]">
            {allocation.totalHoldings} active holding{allocation.totalHoldings === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {allocation.totalValueInr <= 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-none border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/15 bg-[#F7F5F0] dark:bg-[#141416] p-6 text-center">
          <p className="font-serif text-xl font-bold text-[#1C1D1F] dark:text-[#F3EFE6]">
            No Holdings to Allocate Yet
          </p>
          <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E] max-w-md">
            Add Equity, Debt, Gold, or Mutual Fund holdings to render your dynamic portfolio distribution.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Interactive Donut Ring */}
          <div className="relative h-64 w-full lg:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={activeSlices}
                  dataKey="valueInr"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="62%"
                  outerRadius="86%"
                  paddingAngle={activeSlices.length > 1 ? 2 : 0}
                  stroke="none"
                  onMouseEnter={(_, index) => {
                    const target = activeSlices[index];
                    if (target) setHoveredKey(target.key);
                  }}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={(entry) => {
                    if (onSelectAssetClass && entry?.payload) {
                      onSelectAssetClass(entry.payload as AssetClassSlice);
                    }
                  }}
                  style={{ cursor: isClickable ? 'pointer' : 'default' }}
                >
                  {activeSlices.map((slice) => {
                    const isDimmed = hoveredKey !== null && hoveredKey !== slice.key;
                    return (
                      <Cell
                        key={slice.key}
                        fill={slice.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const slice = payload[0].payload as AssetClassSlice;
                    const gainPositive = slice.gainInr >= 0;
                    return (
                      <div className="rounded-none border border-[#1C1D1F] bg-[#1C1D1F] px-3 py-2 text-xs text-[#F7F5F0] shadow-[3px_3px_0_rgba(154,52,18,0.65)]">
                        <div className="flex items-center gap-2 font-semibold">
                          <span
                            className="inline-block h-2.5 w-2.5"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span>{slice.label}</span>
                        </div>
                        <div className="mt-1 space-y-0.5 font-mono tabular-nums">
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Value:</span>
                            <span className="font-semibold">
                              {formatCurrency(slice.valueInr, currency, fxUsdToInr)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Weight:</span>
                            <span>{slice.sharePct.toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Unrealized P&amp;L:</span>
                            <span
                              className={gainPositive ? 'text-emerald-400' : 'text-red-400'}
                            >
                              {gainPositive ? '+' : ''}
                              {formatCurrency(slice.gainInr, currency, fxUsdToInr)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Center Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#5A5D64] dark:text-[#A8A29E]">
                {focusedSlice ? focusedSlice.label : 'Total Portfolio'}
              </span>
              <span className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#1C1D1F] dark:text-[#F3EFE6]">
                {formatCurrency(
                  focusedSlice ? focusedSlice.valueInr : allocation.totalValueInr,
                  currency,
                  fxUsdToInr
                )}
              </span>
              <span className="mt-0.5 text-xs font-mono tabular-nums text-[#5A5D64] dark:text-[#A8A29E]">
                {focusedSlice
                  ? `${focusedSlice.sharePct.toFixed(1)}% share`
                  : `${activeSlices.length} active class${activeSlices.length === 1 ? '' : 'es'}`}
              </span>
            </div>
          </div>

          {/* Interactive Breakdown Legend */}
          <div className="lg:col-span-7 space-y-2.5">
            {allocation.slices.map((slice) => {
              const isHovered = hoveredKey === slice.key;
              const isEmpty = slice.valueInr <= 0;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(slice.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => {
                    if (!isEmpty && onSelectAssetClass) {
                      onSelectAssetClass(slice);
                    }
                  }}
                  disabled={isEmpty && !isClickable}
                  className={`w-full rounded-none border px-3.5 py-2.5 text-left transition-colors ${
                    isHovered
                      ? 'border-[#1C1D1F] bg-[#EFECE5]/80 dark:border-[#F3EFE6]/60 dark:bg-[#232428]'
                      : 'border-[#1C1D1F]/15 bg-[#F7F5F0]/75 dark:border-[#F3EFE6]/15 dark:bg-[#141416]'
                  } ${isEmpty ? 'opacity-65 cursor-default' : isClickable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="font-serif text-lg font-bold leading-none text-[#1C1D1F] dark:text-[#F3EFE6] truncate">
                        {slice.label}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[#5A5D64] dark:text-[#A8A29E] shrink-0">
                        ({slice.holdingCount})
                      </span>
                    </div>
                    <div className="flex items-baseline gap-3 shrink-0 font-mono tabular-nums">
                      <span className="text-xs text-[#5A5D64] dark:text-[#D6D3CD]">
                        {formatCurrency(slice.valueInr, currency, fxUsdToInr)}
                      </span>
                      <span className="w-12 text-right text-sm font-bold text-[#1C1D1F] dark:text-[#F3EFE6]">
                        {slice.sharePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#1C1D1F]/10 dark:bg-[#F3EFE6]/12">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, slice.sharePct))}%`,
                        backgroundColor: slice.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};

export default AssetAllocationDonut;

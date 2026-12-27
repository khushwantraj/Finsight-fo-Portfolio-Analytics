import React, { useEffect, useRef, useState, useMemo } from 'react';
import type { SupportedCurrency } from '../types';
import { formatAxisCurrency, formatCurrency } from '../utils/calculations';

interface ChartDataPoint {
  date: Date;
  nominalValue: number;
  realValue: number;
}

interface PortfolioGrowthChartProps {
  data: ChartDataPoint[];
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
}

const PortfolioGrowthChart: React.FC<PortfolioGrowthChartProps> = ({
  data,
  currency,
  fxUsdToInr,
}) => {
  const nominalPathRef = useRef<SVGPathElement>(null);
  const realPathRef = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [animationState, setAnimationState] = useState({
    nominalLength: 0,
    realLength: 0,
    isAnimating: false,
  });

  const [hoveredData, setHoveredData] = useState<ChartDataPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (nominalPathRef.current && realPathRef.current && data.length > 1) {
      const nominalLength = nominalPathRef.current.getTotalLength();
      const realLength = realPathRef.current.getTotalLength();
      setAnimationState({ nominalLength, realLength, isAnimating: false });
      const timer = setTimeout(() => {
        setAnimationState({ nominalLength, realLength, isAnimating: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [data]);

  const { xMin, xMax, yMax, xScale, yScale } = useMemo(() => {
    if (!data || data.length < 2) {
      return { xMin: 0, xMax: 0, yMax: 0, xScale: () => 0, yScale: () => 0 };
    }
    const PADDING = { top: 20, right: 20, bottom: 40, left: 70 };
    const WIDTH = 600;
    const HEIGHT = 300;
    const xMin = data[0].date.getTime();
    const xMax = data[data.length - 1].date.getTime();
    const yMax = Math.max(...data.map((d) => Math.max(d.nominalValue, d.realValue)), 1);
    const xSpan = Math.max(xMax - xMin, 1);
    const xScale = (time: number) =>
      PADDING.left + ((time - xMin) / xSpan) * (WIDTH - PADDING.left - PADDING.right);
    const yScale = (value: number) =>
      HEIGHT - PADDING.bottom - (value / yMax) * (HEIGHT - PADDING.top - PADDING.bottom);

    return { xMin, xMax, yMax, xScale, yScale };
  }, [data]);

  const handleMouseMove = (
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ) => {
    if (!svgRef.current || data.length < 2) return;
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const WIDTH = 600;
    const PADDING = { top: 20, right: 20, bottom: 40, left: 70 };
    const x = (clientX - rect.left) * (WIDTH / rect.width);
    const chartWidth = WIDTH - PADDING.left - PADDING.right;
    const time = xMin + ((x - PADDING.left) / chartWidth) * (xMax - xMin);

    const closest = data.reduce((prev, curr) =>
      Math.abs(curr.date.getTime() - time) < Math.abs(prev.date.getTime() - time) ? curr : prev
    );

    setHoveredData(closest);
    setTooltipPos({
      x: xScale(closest.date.getTime()),
      y: yScale(Math.max(closest.nominalValue, closest.realValue)),
    });
  };

  if (!data || data.length < 2) {
    return (
      <div className="h-80 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Not enough data to display chart.
      </div>
    );
  }

  const PADDING = { top: 20, right: 20, bottom: 40, left: 70 };
  const WIDTH = 600;
  const HEIGHT = 300;

  const generatePath = (valueSelector: (d: ChartDataPoint) => number) =>
    data
      .map((d, i) => {
        const x = xScale(d.date.getTime());
        const y = yScale(valueSelector(d));
        return i === 0 ? `M ${x},${y}` : `L ${x},${y}`;
      })
      .join(' ');

  const nominalPath = generatePath((d) => d.nominalValue);
  const realPath = generatePath((d) => d.realValue);

  const yAxisLabels = () => {
    const labels = [];
    const numTicks = 5;
    for (let i = 0; i <= numTicks; i++) {
      const value = (yMax / numTicks) * i;
      labels.push(
        <g key={i} transform={`translate(0, ${yScale(value)})`}>
          <line
            x1={PADDING.left - 5}
            y1="0"
            x2={WIDTH - PADDING.right}
            y2="0"
            stroke="#64748B"
            strokeOpacity="0.25"
            strokeWidth="0.7"
          />
          <text x={PADDING.left - 10} y="4" textAnchor="end" fill="#64748B" fontSize="10">
            {formatAxisCurrency(value, currency, fxUsdToInr)}
          </text>
        </g>
      );
    }
    return labels;
  };

  const xAxisLabels = () => {
    const labels = [];
    const startYear = data[0].date.getFullYear();
    const endYear = data[data.length - 1].date.getFullYear();
    if (startYear === endYear) {
      const step = Math.max(1, Math.floor(data.length / 4));
      for (let i = 0; i < data.length; i += step) {
        const pt = data[i];
        labels.push(
          <text
            key={i}
            x={xScale(pt.date.getTime())}
            y={HEIGHT - PADDING.bottom + 15}
            textAnchor="middle"
            fill="#64748B"
            fontSize="10"
          >
            {pt.date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
          </text>
        );
      }
      return labels;
    }

    const yearRange = Math.max(endYear - startYear, 1);
    const numTicks = Math.max(1, Math.min(yearRange, 5));
    for (let i = 0; i <= numTicks; i++) {
      const year = startYear + Math.round((yearRange / numTicks) * i);
      const date = new Date(year, 0, 1);
      if (date.getTime() < xMin || date.getTime() > xMax) continue;
      labels.push(
        <text
          key={year}
          x={xScale(date.getTime())}
          y={HEIGHT - PADDING.bottom + 15}
          textAnchor="middle"
          fill="#64748B"
          fontSize="10"
        >
          {year}
        </text>
      );
    }
    return labels;
  };

  return (
    <div
      className="w-full relative cursor-crosshair touch-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoveredData(null)}
      onTouchMove={handleMouseMove}
    >
      <style>{`.chart-line { transition: stroke-dashoffset 1.1s cubic-bezier(0.4, 0, 0.2, 1); }`}</style>
      <svg ref={svgRef} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full h-auto select-none">
        <line
          x1={PADDING.left}
          y1={PADDING.top}
          x2={PADDING.left}
          y2={HEIGHT - PADDING.bottom}
          stroke="#64748B"
          strokeOpacity="0.4"
        />
        <line
          x1={PADDING.left}
          y1={HEIGHT - PADDING.bottom}
          x2={WIDTH - PADDING.right}
          y2={HEIGHT - PADDING.bottom}
          stroke="#64748B"
          strokeOpacity="0.4"
        />

        {yAxisLabels()}
        {xAxisLabels()}

        <path
          ref={realPathRef}
          d={realPath}
          fill="none"
          stroke="#059669"
          strokeWidth="2.2"
          className="chart-line"
          style={{
            strokeDasharray: animationState.realLength,
            strokeDashoffset: animationState.isAnimating ? 0 : animationState.realLength,
          }}
        />
        <path
          ref={nominalPathRef}
          d={nominalPath}
          fill="none"
          stroke="#2563EB"
          strokeWidth="2.2"
          className="chart-line"
          style={{
            strokeDasharray: animationState.nominalLength,
            strokeDashoffset: animationState.isAnimating ? 0 : animationState.nominalLength,
          }}
        />

        {hoveredData && (
          <g>
            <line
              x1={xScale(hoveredData.date.getTime())}
              y1={PADDING.top}
              x2={xScale(hoveredData.date.getTime())}
              y2={HEIGHT - PADDING.bottom}
              stroke="#64748B"
              strokeWidth="1"
              strokeDasharray="4 2"
            />
            <circle
              cx={xScale(hoveredData.date.getTime())}
              cy={yScale(hoveredData.nominalValue)}
              r="4.5"
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <circle
              cx={xScale(hoveredData.date.getTime())}
              cy={yScale(hoveredData.realValue)}
              r="4.5"
              fill="#059669"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {hoveredData && (
        <div
          className="absolute z-10 pointer-events-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1426] p-3 text-xs shadow-lg"
          style={{
            left: `${(tooltipPos.x / WIDTH) * 100}%`,
            top: '8%',
            transform: tooltipPos.x > WIDTH / 2 ? 'translateX(-105%)' : 'translateX(5%)',
          }}
        >
          <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {hoveredData.date.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
          </p>
          <div className="flex items-center gap-2 mb-1">
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
            <span className="text-slate-600 dark:text-slate-300">Nominal:</span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(hoveredData.nominalValue, currency, fxUsdToInr)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#059669]" />
            <span className="text-slate-600 dark:text-slate-300">Real:</span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(hoveredData.realValue, currency, fxUsdToInr)}
            </span>
          </div>
        </div>
      )}

      <div className="flex justify-center items-center gap-6 mt-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
          <span className="text-slate-600 dark:text-slate-300">Nominal Value</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
          <span className="text-slate-600 dark:text-slate-300">Real Value (Inflation-Adjusted)</span>
        </div>
      </div>
    </div>
  );
};

export default PortfolioGrowthChart;
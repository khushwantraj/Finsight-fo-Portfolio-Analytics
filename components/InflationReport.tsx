
import React from 'react';
import type { PersonalFinanceData } from '../types';
import Card from './Card';
import { formatCurrency } from '../utils/calculations';
import { BanknotesIcon, ArrowUpIcon, ArrowTrendingUpIcon } from './Icons';

interface InflationReportProps {
  data: PersonalFinanceData;
}

const ProjectionCard: React.FC<{title: string, amount: number, description: string, icon: React.ReactNode}> = ({ title, amount, description, icon }) => (
    <div className="flex-1 bg-gray-50 p-4 rounded-lg">
        <div className="flex items-start">
            {icon}
            <div className="ml-3">
                <p className="text-sm font-medium text-brand-muted">{title}</p>
                <p className="text-xl font-bold text-brand-dark mt-1">{formatCurrency(amount)}</p>
                <p className="text-xs text-brand-muted mt-1">{description}</p>
            </div>
        </div>
    </div>
);

const InflationReport: React.FC<InflationReportProps> = ({ data }) => {
    const nationalRate = data.nationalAverageInflation;
    const difference = nationalRate !== null ? data.personalInflation - nationalRate : 0;
    const isBeatingAverage = nationalRate !== null ? difference < 0 : false;
    
    let comparisonText;
    if (nationalRate === null) {
        comparisonText = "National benchmark CPI is currently unsynced.";
    } else if (Math.abs(difference) < 0.01) {
        comparisonText = "Your inflation rate is right in line with the national average.";
    } else if (difference > 0) {
        comparisonText = `Your cost of living is rising ${difference.toFixed(2)}% faster than the national average.`;
    } else {
        comparisonText = `You're beating the national average inflation by ${Math.abs(difference).toFixed(2)}%!`;
    }

    const maxChartValue = Math.max(data.personalInflation, nationalRate ?? 0, 1) * 1.25;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-brand-dark">Personal Inflation Report</h2>
        <p className="text-brand-muted mt-1">An annual comparison of your spending categories and future projections.</p>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
            <div className="text-center">
                <p className="text-lg text-brand-muted">Your Personal Inflation Rate (YoY)</p>
                <p className={`text-5xl font-extrabold mt-2 ${!isBeatingAverage ? 'text-red-600' : 'text-green-600'}`}>
                {data.personalInflation.toFixed(2)}%
                </p>
                <p className="mt-2 text-brand-muted text-sm">This is how much more expensive your personal lifestyle has become.</p>
            </div>
            <div className="mt-6 pt-4 border-t">
                <h4 className="text-center font-semibold text-brand-dark mb-4">Comparison with National Average (CPI)</h4>
                <div className="flex justify-around items-end h-28 gap-4 px-4">
                    <div className="flex flex-col items-center w-1/3 h-full">
                        <div className="w-full bg-gray-200 rounded-t-lg flex-grow flex items-end">
                            <div 
                                className={`w-full ${!isBeatingAverage ? 'bg-red-400' : 'bg-green-400'} rounded-t-md transition-all duration-500`}
                                style={{ height: `${(data.personalInflation / maxChartValue) * 100}%` }}
                            ></div>
                        </div>
                        <p className="text-sm font-bold mt-2">{data.personalInflation.toFixed(2)}%</p>
                        <p className="text-xs text-brand-muted text-center">Your Rate</p>
                    </div>
                    <div className="flex flex-col items-center w-1/3 h-full">
                        <div className="w-full bg-gray-200 rounded-t-lg flex-grow flex items-end">
                            <div 
                                className="w-full bg-brand-muted rounded-t-md transition-all duration-500"
                                style={{ height: `${((nationalRate ?? 0) / maxChartValue) * 100}%` }}
                            ></div>
                        </div>
                        <p className="text-sm font-bold mt-2">{nationalRate !== null ? `${nationalRate.toFixed(2)}%` : 'N/A'}</p>
                        <p className="text-xs text-brand-muted text-center">National Avg.</p>
                    </div>
                </div>
                <p className={`text-center text-sm mt-4 font-medium p-2 rounded-md ${!isBeatingAverage ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                    {comparisonText}
                </p>
            </div>
        </Card>
        <Card>
            <h3 className="text-xl font-semibold mb-3">Lifestyle Cost Projections</h3>
            <div className="space-y-3">
                <ProjectionCard 
                    title="Maintain Lifestyle"
                    amount={data.projections.maintain}
                    description="Current monthly cost to maintain your lifestyle."
                    icon={<BanknotesIcon className="h-6 w-6 text-blue-500" />}
                />
                <ProjectionCard 
                    title="Next Year's Cost"
                    amount={data.projections.nextMonth * 12}
                    description="Estimated annual cost, adjusted for your inflation."
                    icon={<ArrowTrendingUpIcon className="h-6 w-6 text-red-500" />}
                />
                 <ProjectionCard 
                    title="Improve Lifestyle"
                    amount={data.projections.improve}
                    description="Target for a 10% lifestyle upgrade, post-inflation."
                    icon={<ArrowUpIcon className="h-6 w-6 text-green-500" />}
                />
            </div>
        </Card>
      </div>


      <Card>
        <h3 className="text-xl font-semibold mb-4">Breakdown by Category</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="p-3 text-sm font-semibold tracking-wide">Category</th>
                <th className="p-3 text-sm font-semibold tracking-wide text-right">Total Spend (This Month)</th>
                <th className="p-3 text-sm font-semibold tracking-wide text-right">Inflation Rate (YoY)</th>
              </tr>
            </thead>
            <tbody>
              {data.categoryInflation.filter(c => c.totalSpend > 0).sort((a,b) => b.totalSpend - a.totalSpend).map(({ category, totalSpend, inflation }) => (
                <tr key={category} className="border-b hover:bg-gray-50">
                  <td className="p-3 font-medium">{category}</td>
                  <td className="p-3 text-right">{formatCurrency(totalSpend)}</td>
                  <td className={`p-3 text-right font-semibold ${inflation > data.personalInflation ? 'text-red-500' : 'text-green-500'}`}>
                    {inflation.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default InflationReport;

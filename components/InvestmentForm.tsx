import React, { useState, useEffect } from 'react';
import type { AmfiSchemeSearchItem, Investment, VerifiedPricePoint } from '../types';
import { fetchAmfiSchemeNavSeries, searchAmfiSchemes } from '../services/marketDataService';
import { XMarkIcon } from './Icons';

interface InvestmentFormProps {
  onClose: () => void;
  addInvestment: (investment: Omit<Investment, 'id'>) => Investment;
  updateInvestment: (investment: Investment) => void;
  onImportHistoricalPrices?: (rows: VerifiedPricePoint[]) => void;
  investmentToEdit?: Investment | null;
  investmentType: string;
  onSuccess: (investmentId: string) => void;
}

interface FormState {
  name: string;
  symbol: string;
  quantity: string;
  purchasePrice: string;
  currentPrice: string;
  purchaseDate: string;
}

interface FormErrors {
  name?: string;
  symbol?: string;
  quantity?: string;
  purchasePrice?: string;
  currentPrice?: string;
  purchaseDate?: string;
}

const FormInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }
> = ({ label, id, error, ...props }) => (
  <div>
    <label htmlFor={id} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
      {label}
    </label>
    <input
      id={id}
      className={`form-input w-full ${error ? 'border-[#DC2626] dark:border-red-500' : ''}`}
      {...props}
    />
    {error && <p className="mt-1 text-xs text-[#DC2626] dark:text-red-400">{error}</p>}
  </div>
);

const InvestmentForm: React.FC<InvestmentFormProps> = ({
  onClose,
  addInvestment,
  updateInvestment,
  onImportHistoricalPrices,
  investmentToEdit,
  investmentType,
  onSuccess,
}) => {
  const [formData, setFormData] = useState<FormState>({
    name: '',
    symbol: '',
    quantity: '',
    purchasePrice: '',
    currentPrice: '',
    purchaseDate: new Date().toISOString().split('T')[0],
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitted, setIsSubmitted] = useState(false);

  // AMFI Mutual Fund Search state
  const [amfiQuery, setAmfiQuery] = useState('');
  const [amfiResults, setAmfiResults] = useState<AmfiSchemeSearchItem[]>([]);
  const [amfiSearching, setAmfiSearching] = useState(false);
  const [amfiStatus, setAmfiStatus] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<Investment['priceSource']>(
    investmentToEdit?.priceSource || 'Manual Entry'
  );

  const isMutualFund = investmentType.toLowerCase().includes('mutual');

  useEffect(() => {
    if (investmentToEdit) {
      setFormData({
        name: investmentToEdit.name,
        symbol: investmentToEdit.symbol || '',
        quantity: investmentToEdit.quantity.toString(),
        purchasePrice: investmentToEdit.purchasePrice.toString(),
        currentPrice: investmentToEdit.currentPrice.toString(),
        purchaseDate: investmentToEdit.purchaseDate,
      });
      setSelectedSource(investmentToEdit.priceSource || 'Manual Entry');
    }
  }, [investmentToEdit]);

  const handleAmfiSearch = async () => {
    setAmfiStatus(null);
    setAmfiSearching(true);
    const res = await searchAmfiSchemes(amfiQuery);
    setAmfiSearching(false);
    if (!res.ok) {
      setAmfiStatus(res.error || 'AMFI search failed.');
      setAmfiResults([]);
      return;
    }
    setAmfiResults(res.items);
    if (res.items.length === 0) {
      setAmfiStatus(`No AMFI schemes found for "${amfiQuery}".`);
    }
  };

  const handlePickAmfiScheme = async (scheme: AmfiSchemeSearchItem) => {
    setAmfiResults([]);
    setAmfiStatus(`Fetching verified NAV for ${scheme.schemeName}...`);
    const navRes = await fetchAmfiSchemeNavSeries(String(scheme.schemeCode));
    if (navRes.ok && navRes.result) {
      setFormData((prev) => ({
        ...prev,
        name: navRes.result!.schemeName,
        symbol: `AMFI:${navRes.result!.schemeCode}`,
        currentPrice: String(navRes.result!.latestNav),
        purchasePrice: prev.purchasePrice || String(navRes.result!.latestNav),
      }));
      setSelectedSource('AMFI Mutual Fund API');
      onImportHistoricalPrices?.(navRes.result.points);
      setAmfiStatus(
        `Verified NAV ₹${navRes.result.latestNav.toFixed(2)} (${navRes.result.latestDate}) + ${navRes.result.points.length} historical points imported.`
      );
    } else {
      setFormData((prev) => ({
        ...prev,
        name: scheme.schemeName,
        symbol: `AMFI:${scheme.schemeCode}`,
      }));
      setAmfiStatus(navRes.error || 'Could not fetch latest NAV; enter current NAV manually.');
    }
  };

  const validate = (currentFormData: FormState): boolean => {
    const tempErrors: FormErrors = {};
    if (!currentFormData.name.trim()) tempErrors.name = 'Name is required.';
    if (investmentType === 'Stocks' && !currentFormData.symbol.trim()) {
      tempErrors.symbol = 'Symbol is required.';
    }
    if (!currentFormData.quantity || parseFloat(currentFormData.quantity) <= 0) {
      tempErrors.quantity = 'Must be a positive number.';
    }
    if (currentFormData.purchasePrice === '' || parseFloat(currentFormData.purchasePrice) < 0) {
      tempErrors.purchasePrice = 'Price cannot be negative.';
    }
    if (!currentFormData.currentPrice || parseFloat(currentFormData.currentPrice) <= 0) {
      tempErrors.currentPrice = 'Must be a positive number.';
    }
    if (!currentFormData.purchaseDate) {
      tempErrors.purchaseDate = 'Date is required.';
    } else if (new Date(currentFormData.purchaseDate) > new Date()) {
      tempErrors.purchaseDate = 'Date cannot be in the future.';
    }

    setErrors(tempErrors);
    return Object.keys(tempErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const newFormData = { ...formData, [name]: value };
    setFormData(newFormData);
    if (isSubmitted) validate(newFormData);
  };

  const handleBlur = () => {
    validate(formData);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitted(true);
    if (validate(formData)) {
      const cleanSymbol = formData.symbol.trim().toUpperCase();
      const investmentData: Omit<Investment, 'id'> = {
        name: formData.name.trim(),
        type: investmentType,
        symbol: cleanSymbol || undefined,
        quantity: parseFloat(formData.quantity),
        purchasePrice: parseFloat(formData.purchasePrice),
        currentPrice: parseFloat(formData.currentPrice),
        purchaseDate: formData.purchaseDate,
        priceSource: selectedSource,
        lastRefreshed: new Date().toISOString(),
      };

      if (investmentToEdit) {
        updateInvestment({ ...investmentData, id: investmentToEdit.id });
        onSuccess(investmentToEdit.id);
      } else {
        const newInvestment = addInvestment(investmentData);
        onSuccess(newInvestment.id);
      }
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white" data-preserve="true">
            {investmentToEdit ? 'Edit' : 'Add'} {investmentType}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        {isMutualFund && (
          <div className="mb-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1426] p-3.5 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Search Indian AMFI Mutual Fund (Auto-Fills Code, Verified NAV &amp; History)
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={amfiQuery}
                onChange={(e) => setAmfiQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAmfiSearch();
                  }
                }}
                placeholder="e.g., HDFC Mid-Cap, UTI Nifty 50"
                className="form-input flex-1 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleAmfiSearch()}
                disabled={amfiSearching}
                className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {amfiSearching ? '...' : 'Search'}
              </button>
            </div>
            {amfiStatus && (
              <p className="text-[11px] text-[#059669] dark:text-emerald-300">{amfiStatus}</p>
            )}
            {amfiResults.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-slate-800">
                {amfiResults.map((scheme) => (
                  <button
                    key={scheme.schemeCode}
                    type="button"
                    onClick={() => void handlePickAmfiScheme(scheme)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-[#172338]"
                  >
                    <span className="truncate text-slate-900 dark:text-slate-100">{scheme.schemeName}</span>
                    <span className="shrink-0 font-mono text-[11px] text-[#2563EB] dark:text-blue-400">
                      {scheme.schemeCode}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              label="Instrument Name"
              id="name"
              name="name"
              type="text"
              value={formData.name}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.name}
              placeholder={
                investmentType === 'Stocks'
                  ? 'e.g., Reliance Industries'
                  : isMutualFund
                    ? 'e.g., UTI Nifty 50 Index Direct'
                    : 'e.g., Sovereign Gold Bond'
              }
              required
            />
            <FormInput
              label={isMutualFund ? 'AMFI Code / Symbol' : 'Ticker Symbol'}
              id="symbol"
              name="symbol"
              type="text"
              value={formData.symbol}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.symbol}
              placeholder={isMutualFund ? 'e.g., AMFI:120716' : 'e.g., RELIANCE.BSE'}
              required={investmentType === 'Stocks'}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormInput
              label="Quantity / Units"
              id="quantity"
              name="quantity"
              type="number"
              min="0"
              step="any"
              value={formData.quantity}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.quantity}
              placeholder="e.g., 10"
              required
            />
            <FormInput
              label="Purchase Price (INR ₹)"
              id="purchasePrice"
              name="purchasePrice"
              type="number"
              min="0"
              step="any"
              value={formData.purchasePrice}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.purchasePrice}
              placeholder="per unit"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormInput
              label="Current Price / NAV (INR ₹)"
              id="currentPrice"
              name="currentPrice"
              type="number"
              min="0"
              step="any"
              value={formData.currentPrice}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.currentPrice}
              placeholder="per unit"
              required
            />
            <FormInput
              label="Purchase Date"
              id="purchaseDate"
              name="purchaseDate"
              type="date"
              value={formData.purchaseDate}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.purchaseDate}
              max={new Date().toISOString().split('T')[0]}
              required
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
            >
              {investmentToEdit ? 'Update' : 'Add'} Investment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InvestmentForm;
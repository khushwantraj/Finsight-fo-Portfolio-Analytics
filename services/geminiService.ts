import type {
  Expense,
  Investment,
  PersonalFinanceData,
  AiExpenseSuggestion,
  AiPortfolioSuggestion,
  GroundingSource,
} from '../types';

const expenseReductionSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      suggestion: {
        type: 'string',
        description: 'A specific, qualitative spending optimization suggestion grounded in the supplied expense data.',
      },
      category: { type: 'string', description: 'The expense category this suggestion applies to.' },
      rationale: {
        type: 'string',
        description:
          'Qualitative explanation citing the category share or inflation pressure from the deterministic context without inventing savings amounts.',
      },
      priority: {
        type: 'integer',
        description: 'Priority score from 1 (low) to 5 (high) based on impact and ease of implementation.',
      },
    },
    required: ['suggestion', 'category', 'rationale', 'priority'],
  },
};

const portfolioAnalysisSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      area: {
        type: 'string',
        description: 'The portfolio dimension analyzed (e.g., Concentration, Inflation Drag, Liquidity, Diversification).',
      },
      suggestion: {
        type: 'string',
        description: 'A high-level research observation or risk check (never specific buy/sell advice).',
      },
      reasoning: {
        type: 'string',
        description: 'Explanation anchored strictly in the supplied deterministic metrics.',
      },
      risk_level: {
        type: 'string',
        description: 'The risk level associated with this area: Low, Medium, or High.',
      },
    },
    required: ['area', 'suggestion', 'reasoning', 'risk_level'],
  },
};

export interface GeminiCallMeta {
  onSuccess?: () => void;
  onError?: (message: string, rateLimited?: boolean) => void;
}

const generateJsonWithGemini = async <T,>(
  prompt: string,
  schema: Record<string, unknown>,
  meta?: GeminiCallMeta
): Promise<{ data: T | null; error: string | null }> => {
  try {
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, schema, modelName: 'gemini-helium' }),
    });
    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok) {
      const msg = result.error || `Gemini error (${response.status})`;
      meta?.onError?.(msg, response.status === 429);
      return { data: null, error: msg };
    }
    const jsonText = (result.text ?? '[]').trim();
    const parsed = JSON.parse(jsonText) as T;
    meta?.onSuccess?.();
    return { data: parsed, error: null };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to parse Gemini JSON output.';
    meta?.onError?.(msg, false);
    return { data: null, error: msg };
  }
};

export const getExpenseReductionSuggestions = async (
  expenses: Expense[],
  category?: string | null,
  computedData?: PersonalFinanceData,
  meta?: GeminiCallMeta
): Promise<AiExpenseSuggestion[] | null> => {
  const categoryFilterPrompt = category
    ? `Focus your research commentary ONLY on the '${category}' expense category.`
    : 'Analyze all recorded expense categories.';

  const deterministicSummary = computedData
    ? {
        totalExpensesINR: computedData.totalExpenses,
        postTaxIncomeINR: computedData.postTaxIncome,
        savingsRatePct: Number(computedData.savingsRate.toFixed(2)),
        personalInflationPct: Number(computedData.personalInflation.toFixed(2)),
        categoryBreakdown: computedData.categoryInflation
          .filter((c) => c.totalSpend > 0)
          .map((c) => ({
            category: c.category,
            spendINR: c.totalSpend,
            sharePct:
              computedData.totalExpenses > 0
                ? Number(((c.totalSpend / computedData.totalExpenses) * 100).toFixed(1))
                : 0,
            categoryInflationPct: Number(c.inflation.toFixed(2)),
            source: c.source,
          })),
      }
    : null;

  const prompt = `
    You are acting strictly as a qualitative financial research assistant for an individual in India.
    The deterministic calculation engine has already computed the exact numbers below.
    DO NOT invent rupee savings estimates or recalculate totals. Explain the deterministic observations clearly.
    ${categoryFilterPrompt}
    Return a JSON array matching the schema. Keep tone educational and concise.

    Deterministic Metrics Summary:
    ${JSON.stringify(deterministicSummary, null, 2)}

    Raw Expense Line Items:
    ${JSON.stringify(expenses, null, 2)}
  `;

  const res = await generateJsonWithGemini<AiExpenseSuggestion[]>(prompt, expenseReductionSchema, meta);
  return res.data;
};

export const getPortfolioSuggestions = async (
  investments: Investment[],
  computedData?: PersonalFinanceData,
  meta?: GeminiCallMeta
): Promise<AiPortfolioSuggestion[] | null> => {
  const deterministicPortfolio = computedData
    ? {
        totalInvestedINR: computedData.totalInvestmentPurchaseValue,
        currentValueINR: computedData.totalInvestmentValue,
        totalGainINR: computedData.totalInvestmentGain,
        nominalCagrPct: Number(computedData.investmentCAGR.toFixed(2)),
        personalInflationPct: Number(computedData.personalInflation.toFixed(2)),
        realCagrApproxPct: Number(
          (
            (((1 + computedData.investmentCAGR / 100) / (1 + computedData.personalInflation / 100)) - 1) *
            100
          ).toFixed(2)
        ),
        allocation: computedData.portfolioAllocation,
      }
    : null;

  const prompt = `
    You are acting strictly as a qualitative investment research assistant for an individual in India.
    The deterministic engine computed the portfolio metrics below. DO NOT fabricate target prices, expected returns, or buy/sell recommendations.
    Focus on diversification, inflation drag, asset allocation balance, and risk monitoring. Remind the user to verify data independently and consult a SEBI-registered advisor for regulated advice.
    Return a JSON array matching the schema.

    Deterministic Portfolio Summary:
    ${JSON.stringify(deterministicPortfolio, null, 2)}

    Holdings Snapshot:
    ${JSON.stringify(
      investments.map((i) => ({
        name: i.name,
        type: i.type,
        symbol: i.symbol,
        quantity: i.quantity,
        purchaseDate: i.purchaseDate,
        priceSource: i.priceSource || 'Manual Entry',
      })),
      null,
      2
    )}
  `;

  const res = await generateJsonWithGemini<AiPortfolioSuggestion[]>(prompt, portfolioAnalysisSchema, meta);
  return res.data;
};

export const getQuickAnswer = async (
  query: string,
  contextSummary?: string,
  meta?: GeminiCallMeta
): Promise<string> => {
  try {
    const prompt = contextSummary
      ? `Context from deterministic engine:\n${contextSummary}\n\nUser query: "${query}"`
      : `User query (India retail finance context): "${query}"`;

    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        modelName: 'gemini-helium',
        tools: [{ type: 'google_search' }],
      }),
    });
    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    meta?.onSuccess?.();
    return result.text || 'No response returned.';
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to reach Gemini service.';
    meta?.onError?.(msg, msg.toLowerCase().includes('quota') || msg.includes('429'));
    return `Gemini research error: ${msg}`;
  }
};

export const getDeepAnswer = async (
  query: string,
  contextSummary?: string,
  meta?: GeminiCallMeta
): Promise<string> => {
  try {
    const prompt = contextSummary
      ? `Provide structured, step-by-step educational analysis grounded in these verified figures (do not fabricate missing metrics):\n${contextSummary}\n\nUser query: "${query}"`
      : `Provide structured, step-by-step educational financial analysis (India context). User query: "${query}"`;

    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        modelName: 'gemini-helium',
        tools: [{ type: 'google_search' }],
      }),
    });
    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    meta?.onSuccess?.();
    return result.text || 'No response returned.';
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to reach Gemini service.';
    meta?.onError?.(msg, msg.toLowerCase().includes('quota') || msg.includes('429'));
    return `Gemini research error: ${msg}`;
  }
};

export const getGroundedAnswer = async (
  query: string,
  contextSummary?: string,
  meta?: GeminiCallMeta
): Promise<{ text: string; sources: GroundingSource[] }> => {
  try {
    const prompt = contextSummary
      ? `Answer using live Google Search grounding while referencing the user's verified metrics where relevant:\n${contextSummary}\n\nUser query: "${query}"`
      : `Answer using live Google Search grounding (India financial research context). User query: "${query}"`;

    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        modelName: 'gemini-helium',
        tools: [{ type: 'google_search' }],
      }),
    });

    const result = (await response.json()) as {
      text?: string;
      sources?: GroundingSource[];
      candidates?: any[];
      error?: string;
    };
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);

    let sources: GroundingSource[] = Array.isArray(result.sources) ? result.sources : [];
    if (sources.length === 0 && Array.isArray(result.candidates)) {
      const groundingChunks = result.candidates[0]?.groundingMetadata?.groundingChunks || [];
      sources = groundingChunks
        .map((chunk: any) => chunk.web)
        .filter((web: any): web is { uri: string; title: string } => !!web && !!web.uri && !!web.title);
    }

    meta?.onSuccess?.();
    return { text: result.text || 'No response returned.', sources };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to reach Gemini service.';
    meta?.onError?.(msg, msg.toLowerCase().includes('quota') || msg.includes('429'));
    return { text: `Gemini grounded search error: ${msg}`, sources: [] };
  }
};

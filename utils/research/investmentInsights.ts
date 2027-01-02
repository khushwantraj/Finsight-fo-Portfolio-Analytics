import type {
  DueDiligenceQuestion,
  ResearchWorkspaceState,
  StrategyFinancialMetrics,
} from '../../types/research';

export interface StructuredInsight {
  id: string;
  category:
    | 'Relative Performance'
    | 'Downside Protection'
    | 'Currency Effects'
    | 'Cost Efficiency'
    | 'Performance Consistency'
    | 'Data Limitations';
  origin: 'calculated_finding';
  observation: string;
  evidence: string;
  interpretation: string;
  alternativeExplanation: string;
  investmentRelevance: string;
  limitation: string;
  followUpQuestion: string;
  sourceRef: string;
}

/**
 * Generates deterministic, evidence-backed 8-part institutional investment insights (Section 19.1).
 * Never invents numbers, causal narratives, or manager commentary.
 */
export function generateDeterministicInsights(params: {
  strategyName: string;
  metrics: StrategyFinancialMetrics;
  ongoingChargesPct: number | null;
  benchmarkName?: string;
}): StructuredInsight[] {
  const { strategyName, metrics, ongoingChargesPct, benchmarkName = 'selected benchmark' } = params;
  const insights: StructuredInsight[] = [];
  const period = metrics.startDate && metrics.endDate ? `${metrics.startDate} to ${metrics.endDate}` : 'unavailable period';

  // Relative Performance
  if (metrics.avgExcessReturnPct !== null && metrics.pairedObservationCount >= 6) {
    const outperf = metrics.avgExcessReturnPct >= 0;
    insights.push({
      id: `ins-rel-${metrics.strategyId}`,
      category: 'Relative Performance',
      origin: 'calculated_finding',
      observation: `${strategyName} ${outperf ? 'outperformed' : 'underperformed'} ${benchmarkName} on an average annualised excess-return basis.`,
      evidence: `Annualised arithmetic excess return: ${metrics.avgExcessReturnPct >= 0 ? '+' : ''}${metrics.avgExcessReturnPct.toFixed(2)}% across ${metrics.pairedObservationCount} date-aligned intervals (${metrics.reportingCurrency}, ${period}). Beta: ${metrics.beta !== null ? metrics.beta.toFixed(2) : 'N/A'}, Tracking Error: ${metrics.trackingErrorPct !== null ? `${metrics.trackingErrorPct.toFixed(2)}%` : 'N/A'}.`,
      interpretation: `Assess excess return alongside Information Ratio (${metrics.informationRatio !== null ? metrics.informationRatio.toFixed(2) : 'N/A'}) rather than viewing return spread in isolation.`,
      alternativeExplanation: 'Higher market beta, sector allocation tilts, style exposure, or currency timing may account for part of the observed difference.',
      investmentRelevance: 'Helps test whether risk-adjusted relative delivery justifies active research effort.',
      limitation: 'Without point-in-time historical holdings and benchmark segment returns, true stock-selection attribution cannot be established conclusively.',
      followUpQuestion: 'Which documented portfolio positions and sector weights contributed most to relative performance over this window?',
      sourceRef: `Calculated engine (${period})`,
    });
  }

  // Currency Effects
  if (metrics.fxDiagnostics && metrics.fxDiagnostics.nativeCurrency !== metrics.fxDiagnostics.reportingCurrency) {
    const d = metrics.fxDiagnostics;
    insights.push({
      id: `ins-fx-${metrics.strategyId}`,
      category: 'Currency Effects',
      origin: 'calculated_finding',
      observation: `Historical ${d.pairLabel} exchange-rate movement materially influenced ${metrics.reportingCurrency} investor outcomes.`,
      evidence: `Domestic total return: ${d.domesticTotalReturnPct !== null ? `${d.domesticTotalReturnPct.toFixed(2)}%` : 'N/A'} | FX contribution: ${d.fxTotalReturnPct !== null ? `${d.fxTotalReturnPct.toFixed(2)}%` : 'N/A'} | Interaction: ${d.interactionReturnPct !== null ? `${d.interactionReturnPct.toFixed(2)}%` : 'N/A'} | Reporting (${d.reportingCurrency}) return: ${d.reportingTotalReturnPct !== null ? `${d.reportingTotalReturnPct.toFixed(2)}%` : 'N/A'}. FX coverage: ${d.coveragePct !== null ? `${d.coveragePct.toFixed(1)}%` : '0%'}.`,
      interpretation: `Even unhedged ${d.reportingCurrency}-denominated share classes retain underlying ${d.nativeCurrency} currency exposure.`,
      alternativeExplanation: 'Differences between local and GBP returns reflect unhedged currency translation, not necessarily underlying manager skill.',
      investmentRelevance: 'Critical for UK multi-asset investors budgeting GBP volatility and purchasing power.',
      limitation: d.missingDatesCount > 0 ? `${d.missingDatesCount} NAV observation date(s) lacked eligible FX rates within max age window.` : 'FX reference rates reflect ECB closing parities rather than execution spreads.',
      followUpQuestion: 'Does the investor mandate prefer unhedged INR exposure or a hedged share class (and at what hedging carry cost)?',
      sourceRef: `Historical FX diagnostics (${d.pairLabel})`,
    });
  }

  // Downside Protection
  if (metrics.drawdown.maxDrawdownPct !== null) {
    insights.push({
      id: `ins-dd-${metrics.strategyId}`,
      category: 'Downside Protection',
      origin: 'calculated_finding',
      observation: `Observed maximum historical drawdown was ${metrics.drawdown.maxDrawdownPct.toFixed(2)}% (${metrics.reportingCurrency}).`,
      evidence: `Peak: ${metrics.drawdown.peakDate || 'N/A'} | Trough: ${metrics.drawdown.troughDate || 'N/A'} | Recovery: ${metrics.drawdown.isUnrecovered ? 'Unrecovered' : metrics.drawdown.recoveryDate || 'N/A'} | Downside Capture: ${metrics.downsideCapturePct !== null ? `${metrics.downsideCapturePct.toFixed(1)}%` : 'N/A'}.`,
      interpretation: 'Lower peak-to-trough losses reduce recovery hurdle rates and improve capital preservation potential in multi-asset portfolios.',
      alternativeExplanation: 'Cash drag, defensive sector tilts, or shorter observation history can reduce observed drawdowns compared with peers.',
      investmentRelevance: 'Supports evaluating behavioural holdability and mandate risk budgets.',
      limitation: 'Historical drawdowns exclude unobserved future stress regimes; shorter histories may omit major crises (e.g. 2008 / 2020).',
      followUpQuestion: 'What risk-control mechanisms and liquidity limits govern position sizing during market drawdowns?',
      sourceRef: `Drawdown analytics (${period})`,
    });
  }

  // Cost Efficiency
  if (ongoingChargesPct !== null) {
    insights.push({
      id: `ins-cost-${metrics.strategyId}`,
      category: 'Cost Efficiency',
      origin: 'calculated_finding',
      observation: `Disclosed ongoing charge is ${ongoingChargesPct.toFixed(2)}% p.a. (already embedded inside historical net NAV returns).`,
      evidence: `Ongoing Charges Figure (OCF/TER): ${ongoingChargesPct.toFixed(2)}%. No second deduction has been applied to historical NAV performance.`,
      interpretation: 'Higher recurring fees raise the future gross alpha hurdle required for an active strategy to outperform lower-cost passive alternatives.',
      alternativeExplanation: 'Fee figures exclude investor-level platform fees, FX conversion spreads, and bid-ask trading costs unless separately disclosed.',
      investmentRelevance: 'Direct determinant of long-term compounding retention.',
      limitation: 'Confirm whether transaction costs and performance fees apply on top of headline OCF.',
      followUpQuestion: 'What drives the recurring fee differential versus passive India equity ETFs?',
      sourceRef: 'Share-class fee record',
    });
  }

  // Data Limitations
  if (metrics.fxStatus !== 'native' && metrics.fxStatus !== 'converted_historical') {
    insights.push({
      id: `ins-lim-${metrics.strategyId}`,
      category: 'Data Limitations',
      origin: 'calculated_finding',
      observation: `Reporting-currency (${metrics.reportingCurrency}) metrics are withheld due to ${metrics.fxStatus.replace(/_/g, ' ')}.`,
      evidence: metrics.fxNote || 'Historical FX series unavailable.',
      interpretation: 'Withholding un-converted returns prevents silent currency-mismatch errors.',
      alternativeExplanation: 'Import verified ECB/official historical FX observations covering the NAV date range to unlock reporting-currency analytics.',
      investmentRelevance: 'Essential model-risk safeguard.',
      limitation: 'Native currency figures remain visible solely for transparency and cannot be ranked against GBP figures.',
      followUpQuestion: 'Can verified historical FX series be sourced for the full measurement window?',
      sourceRef: 'FX safeguard audit',
    });
  }

  return insights;
}

/**
 * TEST 23 — AI Numerical Accuracy Guard.
 * Extracts numeric tokens from generated commentary and flags any number NOT grounded in the supplied evidence values.
 */
export function validateAiCommentaryNumbers(
  commentaryText: string,
  allowedEvidenceNumbers: number[],
  tolerance = 0.06
): {
  isGrounded: boolean;
  unsupportedNumbers: string[];
  checkedCount: number;
} {
  // Match standalone numbers / decimals / percentages (ignoring 4-digit years 1990-2099 and simple section indexes 1-9)
  const matches = commentaryText.match(/(?<![A-Za-z0-9_])-?\d+(?:\.\d+)?%?/g) || [];
  const unsupported: string[] = [];
  let checked = 0;

  for (const token of matches) {
    const cleaned = token.replace(/%$/, '');
    const num = Number(cleaned);
    if (!Number.isFinite(num)) continue;
    // Skip calendar years (e.g. 2024, 2026) and tiny ordinal labels if no decimal/% sign
    if (!token.includes('.') && !token.includes('%') && num >= 1990 && num <= 2099) continue;
    if (!token.includes('.') && !token.includes('%') && Math.abs(num) <= 5) continue;

    checked++;
    const matched = allowedEvidenceNumbers.some(
      (ev) => Math.abs(Math.abs(ev) - Math.abs(num)) <= tolerance
    );
    if (!matched) unsupported.push(token);
  }

  return {
    isGrounded: unsupported.length === 0,
    unsupportedNumbers: Array.from(new Set(unsupported)),
    checkedCount: checked,
  };
}

/**
 * Section 21 — Generates preliminary Due Diligence Questions directly from real observed research findings/gaps.
 * Never fabricates manager responses or implies meetings have occurred.
 */
export function generateDueDiligenceQuestions(
  state: ResearchWorkspaceState,
  metricsByStrategy: Map<string, StrategyFinancialMetrics>
): DueDiligenceQuestion[] {
  const questions: DueDiligenceQuestion[] = [];
  for (const s of state.strategies) {
    const m = metricsByStrategy.get(s.strategyId);
    const sc = state.shareClasses.find((c) => c.strategyId === s.strategyId);
    if (s.accessibilityStatus !== 'verified_accessible' && s.accessibilityStatus !== 'verified_restricted') {
      questions.push({
        questionId: `ddq-acc-${s.strategyId}`,
        strategyId: s.strategyId,
        category: 'Accessibility',
        question: `What regulatory recognition or UK distribution wrapper permits hypothetical UK investor access to ${s.officialName}?`,
        triggeringEvidence: `Accessibility status is currently '${s.accessibilityStatus}'.`,
        reasonForAsking: 'UK investor eligibility must be supported by dated primary evidence.',
        priority: 'High',
        requiredDocument: 'FCA register extract / official prospectus UK supplement',
        answerStatus: 'Open',
      });
    }
    if (sc?.ongoingChargesPct == null) {
      questions.push({
        questionId: `ddq-fee-${s.strategyId}`,
        strategyId: s.strategyId,
        category: 'Costs',
        question: `What is the current share-class Ongoing Charges Figure (OCF/TER) and estimated portfolio transaction cost?`,
        triggeringEvidence: 'OCF/TER is currently missing (never assumed 0%).',
        reasonForAsking: 'Required for net cost efficiency comparison and active break-even hurdle.',
        priority: 'High',
        requiredDocument: 'Official KID / KIID document',
        answerStatus: 'Open',
      });
    }
    if (m && m.drawdown.maxDrawdownPct !== null && m.drawdown.maxDrawdownPct <= -20) {
      questions.push({
        questionId: `ddq-dd-${s.strategyId}`,
        strategyId: s.strategyId,
        category: 'Downside Protection',
        question: `What portfolio construction and liquidity decisions drove the observed ${m.drawdown.maxDrawdownPct.toFixed(1)}% maximum drawdown?`,
        triggeringEvidence: `Peak ${m.drawdown.peakDate || 'N/A'} to trough ${m.drawdown.troughDate || 'N/A'}.`,
        reasonForAsking: 'Evaluates risk discipline under Indian equity market stress.',
        priority: 'Medium',
        requiredDocument: 'Annual report / crisis commentary',
        answerStatus: 'Open',
      });
    }
    if (s.activePassive === 'Active' && sc?.ongoingChargesPct != null && sc.ongoingChargesPct > 1.0) {
      questions.push({
        questionId: `ddq-cost-${s.strategyId}`,
        strategyId: s.strategyId,
        category: 'Costs',
        question: `What sustainable edge justifies the ${sc.ongoingChargesPct.toFixed(2)}% ongoing charge relative to lower-cost passive India equity ETFs?`,
        triggeringEvidence: `Headline OCF (${sc.ongoingChargesPct.toFixed(2)}%) exceeds 1.00% threshold.`,
        reasonForAsking: 'Directly tests active fee justification.',
        priority: 'High',
        requiredDocument: 'Fee schedule & long-term gross vs net track record',
        answerStatus: 'Open',
      });
    }
    if (!s.investmentManager) {
      questions.push({
        questionId: `ddq-mgr-${s.strategyId}`,
        strategyId: s.strategyId,
        category: 'Management',
        question: 'Who is the named lead portfolio manager, how long is their tenure, and what succession arrangements exist?',
        triggeringEvidence: 'Manager identity / tenure is unverified.',
        reasonForAsking: 'Essential for Phase 4 key-person risk and team assessment.',
        priority: 'Medium',
        requiredDocument: 'Official factsheet & team biography',
        answerStatus: 'Open',
      });
    }
  }
  return questions;
}

import * as XLSX from 'xlsx';
import type {
  PublicationPackage,
  ResearchWorkspaceState,
  ScreeningRunSnapshot,
  ShowcaseProjectStatus,
} from '../../types/research';
import { computeFundAgeYears, generateResearchId } from '../researchEngine';
import { computeResearchAudit, computeResearchDateSummary } from './researchQuality';

const sanitizeXlsxText = (raw: string): string => (/^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw);

const safe = (val: unknown): string | number => {
  if (val === null || val === undefined) return 'N/A';
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 10000) / 10000 : 'N/A';
  return sanitizeXlsxText(String(val));
};

type SheetCell = string | number | XLSX.CellObject;

const numPct = (val: number | null | undefined): SheetCell => {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return { t: 'n', v: Math.round((val / 100) * 1e6) / 1e6, z: '0.00%' };
};

function makeSheet(rows: Array<Array<SheetCell>>, colWidths?: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (colWidths && colWidths.length > 0) {
    ws['!cols'] = colWidths.map((wch) => ({ wch }));
  } else if (rows[0]) {
    ws['!cols'] = rows[0].map((h) => {
      const label = typeof h === 'object' && h !== null ? String(h.v ?? '') : String(h);
      return { wch: Math.max(14, Math.min(44, label.length + 6)) };
    });
  }
  if (rows.length > 1 && rows[0].length > 0) {
    const lastCol = XLSX.utils.encode_col(rows[0].length - 1);
    ws['!autofilter'] = { ref: `A1:${lastCol}${rows.length}` };
  }
  if (rows.length > 0) {
    (ws as XLSX.WorkSheet & { '!views'?: Array<Record<string, unknown>> })['!views'] = [
      { state: 'frozen', ySplit: 1 },
    ];
  }
  return ws;
}

/**
 * Generates a genuine native 17-sheet institutional XLSX workbook.
 * Never fabricates missing values (outputs "N/A"), stores percentages numerically
 * as decimals with Excel number format 0.00% (e.g. 1.50% -> 0.015), neutralizes
 * formula injection on untrusted text cells, and returns Uint8Array bytes.
 */
export function buildInstitutionalResearchWorkbookBytes(params: {
  state: ResearchWorkspaceState;
  activeRun?: ScreeningRunSnapshot | null;
  projectTitle?: string;
  author?: string;
  sensitivityRows?: Array<{ threshold: number; qualifyingCount: number; jaccardSimilarity: number | null }>;
}): Uint8Array {
  const {
    state,
    activeRun = null,
    projectTitle = 'India Equity Fund Selection for UK Investors',
    author = 'Khushwant Rajpurohit',
    sensitivityRows = [],
  } = params;

  const audit = computeResearchAudit(state);
  const dates = computeResearchDateSummary(state, activeRun?.asOfDate);
  const wb = XLSX.utils.book_new();
  const mandate = state.mandates.find((m) => m.isFlagship) || state.mandates[0];
  const latestRun = activeRun || (state.screeningRuns && state.screeningRuns[0]) || null;
  const latestShortlist = (state.shortlists && state.shortlists[0]) || null;
  const nowIso = new Date().toISOString();

  // 01_Read_Me
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Field', 'Value'],
        ['Report Title', safe(`${projectTitle} — Quantitative Research Workbook`)],
        ['Platform', 'FinSight — Investment Research & Portfolio Intelligence Platform'],
        ['Author', safe(author)],
        ['Export Generated At', nowIso],
        ['Execution Date', safe(latestRun?.executedAt || nowIso)],
        ['Research As-Of Date', safe(dates.researchAsOfDate)],
        ['Latest NAV Date', safe(dates.latestNavDate)],
        ['Latest Benchmark Date', safe(dates.latestBenchmarkDate)],
        ['Latest FX Date', safe(dates.latestFxDate)],
        ['Data Retrieval Timestamp', safe(dates.dataRetrievalTimestamp)],
        ['Reporting Currency', safe(latestRun?.reportingCurrency || state.preferences.defaultCurrency)],
        ['Benchmark', safe(latestRun?.calculationContext?.benchmarkId || mandate?.targetBenchmark || 'Not configured')],
        ['Risk-Free Rate', numPct(latestRun?.riskFreeRatePct ?? state.riskFreeRatePct)],
        ['Risk-Free Rate Source', safe(latestRun?.riskFreeRateSource || state.riskFreeRateSource || 'Not configured')],
        ['Total Strategies (Level 1)', state.strategies.length],
        ['Total Share Classes (Level 2)', state.shareClasses.length],
        ['Total Exchange Listings (Level 3)', state.listings.length],
        ['Audit Total Unique Findings', audit.summary.totalFindings],
        ['Audit Critical Errors', audit.summary.criticalErrors],
        ['Audit Warnings', audit.summary.warnings],
        ['Audit Informational Notices', audit.summary.informationalNotices],
        ['Audit Overlapping Categories Note', safe(audit.summary.overlappingNote)],
        ['Methodology Version', safe(latestRun?.methodologyVersion != null ? `v${latestRun.methodologyVersion}` : 'N/A')],
        ['Screening Engine Version', safe(latestRun?.engineVersion || '2.5.0')],
        ['Screening Run Display Title', safe(latestRun?.displayTitle || latestRun?.methodologyName)],
        ['Workbook Value Mode', 'Audited static snapshot values with native numeric percentage cells (e.g. 1.50% stored as 0.015 with 0.00% format).'],
        ['Missing-Data Convention', 'Missing values are strictly exported as N/A and never replaced with 0.'],
        ['FX Unavailability Convention', 'When historical FX is missing/stale for a non-native reporting currency, metrics output N/A (never native figures).'],
        ['Fee Convention', 'NAV returns are assumed net of ongoing charges; OCF is never deducted twice.'],
        ['Endorsement Disclaimer', 'Independent educational & research prototype. Not endorsed by or affiliated with TAM Asset Management.'],
      ],
      [34, 78]
    ),
    '01_Read_Me'
  );

  // 02_Investment_Mandate
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Mandate Field', 'Value'],
        ['Mandate Name', safe(mandate?.name)],
        ['Status', safe(mandate?.status)],
        ['Reference Date', safe(mandate?.referenceDate)],
        ['Investment Horizon', safe(mandate?.investmentHorizon)],
        ['Target Investor Type', safe(mandate?.targetInvestorType)],
        ['Reporting Currency', safe(mandate?.reportingCurrency)],
        ['Investment Geography', safe(mandate?.investmentGeography)],
        ['Asset Class / Category', safe(mandate ? `${mandate.targetAssetClass} — ${mandate.targetCategory}` : null)],
        ['Target Benchmark', safe(mandate?.targetBenchmark)],
        ['Research Objective', safe(mandate?.researchObjective)],
        ['Research Question', safe(mandate?.researchQuestion)],
        ['Permitted Structures', safe(mandate?.permittedStructures?.join(', '))],
        ['Cost Constraints', safe(mandate?.costConstraints)],
        ['Restrictions', safe(mandate?.restrictions)],
      ],
      [28, 76]
    ),
    '02_Investment_Mandate'
  );

  // 03_Research_Universe
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      [
        'Strategy ID',
        'Official Name',
        'Management Company',
        'Asset Class',
        'Category',
        'Active/Passive',
        'Legal Structure',
        'Domicile',
        'Fund Status',
        'Inception Date',
        'Fund Age (Yrs)',
        'Benchmark',
        'Total AUM',
        'AUM CCY',
        'Accessibility',
        'Verification Status',
        'Source Provider',
      ],
      ...state.strategies.map((s) => [
        safe(s.strategyId),
        safe(s.officialName),
        safe(s.managementCompany),
        safe(s.assetClass),
        safe(s.category),
        safe(s.activePassive),
        safe(s.legalStructure),
        safe(s.domicile),
        safe(s.fundStatus),
        safe(s.inceptionDate),
        safe(computeFundAgeYears(s.inceptionDate, latestRun?.asOfDate ? new Date(`${latestRun.asOfDate}T00:00:00Z`) : new Date())),
        safe(s.benchmark),
        safe(s.totalAum),
        safe(s.aumCurrency),
        safe(s.accessibilityStatus),
        safe(s.verificationStatus),
        safe(s.sourceProvider),
      ]),
    ]),
    '03_Research_Universe'
  );

  // 04_Share_Classes
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      [
        'Share Class ID',
        'Strategy ID',
        'Share Class Name',
        'ISIN',
        'AMFI Code',
        'Currency',
        'Hedging',
        'Plan Type',
        'Distribution Policy',
        'Latest NAV',
        'NAV Date',
        'NAV Obs Count',
        'OCF (%)',
        'TER (%)',
        'AMC Fee (%)',
        'Verification Status',
      ],
      ...state.shareClasses.map((c) => [
        safe(c.shareClassId),
        safe(c.strategyId),
        safe(c.shareClassName),
        safe(c.isin),
        safe(c.amfiSchemeCode),
        safe(c.shareClassCurrency),
        safe(c.hedgingStatus),
        safe(c.planType),
        safe(c.distributionPolicy),
        safe(c.latestNav),
        safe(c.navDate),
        safe(c.navObservationCount),
        numPct(c.ongoingChargesPct),
        numPct(c.terPct),
        numPct(c.amcFeePct),
        safe(c.verificationStatus),
      ]),
    ]),
    '04_Share_Classes'
  );

  // 05_Screening_Criteria
  const criteriaRows: Array<Array<string | number>> = [
    ['Criterion ID', 'Stage', 'Label', 'Metric', 'Operator', 'Threshold', 'Upper Bound', 'Mandatory', 'Enabled', 'Missing Policy', 'Analyst Assumption', 'Rationale'],
  ];
  if (latestRun) {
    const collect = (g: ScreeningRunSnapshot['methodologyCopy']['rootGroup']): void => {
      for (const c of g.criteria) {
        criteriaRows.push([
          safe(c.criterionId),
          safe(c.stage),
          safe(c.label),
          safe(c.metric),
          safe(c.operator),
          safe(c.value ?? (c.categories ? c.categories.join(', ') : null)),
          safe(c.upperValue),
          c.mandatory ? 'Yes' : 'No',
          c.enabled ? 'Yes' : 'No',
          safe(c.missingPolicy),
          c.isAnalystAssumption ? 'Yes' : 'No',
          safe(c.rationale),
        ]);
      }
      for (const ng of g.nestedGroups || []) collect(ng);
    };
    collect(latestRun.methodologyCopy.rootGroup);
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(criteriaRows), '05_Screening_Criteria');

  // 06_Performance
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Strategy Name', 'Share Class', 'FX Status', '1M', '3M', '6M', 'YTD', '1Y', '3Y CAGR', '5Y CAGR', '10Y CAGR', 'SI CAGR', 'Cumulative', '% Positive Months'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        safe(r.selectedShareClassName),
        safe(r.metrics.fxStatus),
        numPct(r.metrics.return1M),
        numPct(r.metrics.return3M),
        numPct(r.metrics.return6M),
        numPct(r.metrics.returnYtd),
        numPct(r.metrics.return1Y),
        numPct(r.metrics.cagr3Y),
        numPct(r.metrics.cagr5Y),
        numPct(r.metrics.cagr10Y),
        numPct(r.metrics.cagrSinceInception),
        numPct(r.metrics.cumulativeReturnPct),
        numPct(r.metrics.pctPositiveMonths),
      ]),
    ]),
    '06_Performance'
  );

  // 07_Risk_Analytics
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Strategy Name', 'Ann. Volatility', 'Downside Dev', 'Max Drawdown', 'Peak Date', 'Trough Date', 'Recovery Date', 'Unrecovered?', 'VaR 95%', 'CVaR 95%', 'VaR 99%', 'CVaR 99%', 'Skewness', 'Excess Kurtosis'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        numPct(r.metrics.annualisedVolatilityPct),
        numPct(r.metrics.downsideDeviationPct),
        numPct(r.metrics.drawdown.maxDrawdownPct),
        safe(r.metrics.drawdown.peakDate),
        safe(r.metrics.drawdown.troughDate),
        safe(r.metrics.drawdown.recoveryDate),
        r.metrics.drawdown.isUnrecovered ? 'Yes' : 'No',
        numPct(r.metrics.var95Pct),
        numPct(r.metrics.cvar95Pct),
        numPct(r.metrics.var99Pct),
        numPct(r.metrics.cvar99Pct),
        safe(r.metrics.skewness),
        safe(r.metrics.excessKurtosis),
      ]),
    ]),
    '07_Risk_Analytics'
  );

  // 08_Risk_Adjusted_Returns
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Strategy Name', 'Risk-Free Rate (%)', 'Sharpe Ratio', 'Sortino Ratio', 'Calmar Ratio', 'Treynor Ratio', 'M-Squared (%)', 'Omega Ratio', 'Information Ratio'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        numPct(r.metrics.riskFreeRatePctUsed),
        safe(r.metrics.sharpeRatio),
        safe(r.metrics.sortinoRatio),
        safe(r.metrics.calmarRatio),
        safe(r.metrics.treynorRatio),
        numPct(r.metrics.mSquaredPct),
        safe(r.metrics.omegaRatio),
        safe(r.metrics.informationRatio),
      ]),
    ]),
    '08_Risk_Adjusted_Returns'
  );

  // 09_Fees_and_Costs
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Share Class ID', 'Share Class Name', 'OCF (%)', 'TER (%)', 'AMC Fee (%)', 'Transaction Cost (%)', 'Performance Fee (%)', 'Entry Charge (%)', 'Exit Charge (%)', 'Fee Note'],
      ...state.shareClasses.map((c) => [
        safe(c.shareClassId),
        safe(c.shareClassName),
        numPct(c.ongoingChargesPct),
        numPct(c.terPct),
        numPct(c.amcFeePct),
        numPct(c.transactionCostsPct),
        numPct(c.performanceFeePct),
        numPct(c.entryChargePct),
        numPct(c.exitChargePct),
        'Missing fees displayed as N/A (never 0.00%). NAV returns already reflect ongoing charges.',
      ]),
    ]),
    '09_Fees_and_Costs'
  );

  // 10_Benchmark_Analysis
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Strategy Name', 'Benchmark ID', 'Paired Obs', 'Beta', 'Correlation', 'Tracking Error', "Jensen's Alpha", 'Avg Excess Ret', 'Upside Capture', 'Downside Capture', 'Capture Spread'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        safe(r.metrics.benchmarkId),
        r.metrics.pairedObservationCount,
        safe(r.metrics.beta),
        safe(r.metrics.correlation),
        numPct(r.metrics.trackingErrorPct),
        numPct(r.metrics.jensensAlphaPct),
        numPct(r.metrics.avgExcessReturnPct),
        numPct(r.metrics.upsideCapturePct),
        numPct(r.metrics.downsideCapturePct),
        numPct(r.metrics.captureSpreadPct),
      ]),
    ]),
    '10_Benchmark_Analysis'
  );

  // 11_Screening_Results
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Strategy Name', 'AMC', 'Category', 'Outcome', 'First Failure Rule', 'Passed Rules', 'Failed Rules', 'Missing Rules', 'Completeness %', 'Flags', 'Last Obs Date'],
      ...(latestRun?.results || []).map((r) => [
        safe(r.strategyId),
        safe(r.officialName),
        safe(r.managementCompany),
        safe(r.category),
        safe(r.outcome),
        safe(r.firstFailureRuleId),
        r.passedRuleIds.length,
        r.failedRuleIds.length,
        r.missingRuleIds.length,
        numPct(r.completenessPct),
        safe(r.flags.join(', ') || 'None'),
        safe(r.lastObservationDate),
      ]),
    ]),
    '11_Screening_Results'
  );

  // 12_Exclusion_Reasons
  const exclRows: Array<Array<string | number>> = [
    ['Strategy ID', 'Strategy Name', 'Overall Outcome', 'Criterion ID', 'Rule Label', 'Observed', 'Threshold', 'Outcome', 'Explanation'],
  ];
  for (const r of latestRun?.results || []) {
    for (const ev of r.ruleEvaluations) {
      if (ev.outcome === 'fail' || ev.outcome === 'missing') {
        exclRows.push([
          safe(r.strategyId),
          safe(r.officialName),
          safe(r.outcome),
          safe(ev.criterionId),
          safe(ev.label),
          safe(ev.observedText),
          safe(ev.thresholdText),
          safe(ev.outcome),
          safe(ev.explanation),
        ]);
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, makeSheet(exclRows), '12_Exclusion_Reasons');

  // 13_Research_Shortlist
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Strategy ID', 'Original Outcome', 'Override Decision', 'Override Justification', 'Inclusion Rationale', 'Outstanding Questions', 'Missing Documents', 'Next Review Date'],
      ...(latestShortlist?.items || []).map((item) => [
        safe(item.strategyId),
        safe(item.originalOutcome),
        safe(item.override?.overrideDecision || 'None'),
        safe(item.override?.justification || 'N/A'),
        safe(item.inclusionRationale),
        safe(item.outstandingQuestions),
        safe(item.missingDocuments),
        safe(item.nextReviewDate),
      ]),
    ]),
    '13_Research_Shortlist'
  );

  // 14_Sensitivity_Analysis
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Threshold Value', 'Qualifying Strategies', 'Jaccard Similarity (%)'],
      ...sensitivityRows.map((row) => [
        row.threshold,
        row.qualifyingCount,
        row.jaccardSimilarity === null ? 'N/A' : numPct(row.jaccardSimilarity),
      ]),
    ]),
    '14_Sensitivity_Analysis'
  );

  // 15_Data_Quality
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Finding ID', 'Category', 'Severity', 'Code', 'Affected Entity', 'Affected Field', 'Description', 'Financial Consequence', 'Suggested Resolution', 'Status'],
      ...audit.findings.map((f) => [
        safe(f.findingId),
        safe(f.category),
        safe(f.severity),
        safe(f.code),
        safe(f.affectedEntity),
        safe(f.affectedField),
        safe(f.description),
        safe(f.financialConsequence),
        safe(f.suggestedResolution),
        safe(f.resolutionStatus),
      ]),
      ['RECONCILIATION', 'primary_severity_invariant', 'info', 'SUMMARY', 'Portfolio Audit', 'totalFindings', `Primary totals: ${audit.summary.criticalErrors} critical + ${audit.summary.warnings} warnings + ${audit.summary.informationalNotices} info = ${audit.summary.totalFindings} unique findings.`, safe(audit.summary.overlappingNote), 'Do not sum overlapping secondary category tags into totalFindings.', 'verified'],
    ]),
    '15_Data_Quality'
  );

  // 16_Data_Sources
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet([
      ['Source Provider', 'Scope', 'Limitations'],
      ['AMFI Mutual Fund API (api.mfapi.in)', 'Indian mutual fund scheme lookup & daily price-only NAV history', 'Does not provide ISIN, OCF/TER, AUM, benchmark, manager, or official factsheet PDFs.'],
      ['ECB Frankfurter API (api.frankfurter.app)', 'Historical central-bank reference FX rates', 'Daily reference fixing; intraday execution spreads excluded.'],
      ['User-Imported Templates (CSV/TSV/XLSX/JSON)', 'Security master, expenses, AUM, benchmarks, manager info, documents', 'Accuracy depends on verified official disclosures imported by analyst.'],
    ]),
    '16_Data_Sources'
  );

  // 17_Methodology
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      [
        ['Topic', 'Definition / Convention'],
        ['Annualisation Factors', 'Daily = 252, Weekly = 52, Monthly = 12, Quarterly = 4'],
        ['Return Calculation', 'Exact compounding; trailing CAGR requires full elapsed horizon (never extrapolated).'],
        ['Volatility & Downside Dev', 'Sample std dev (n-1) annualised by sqrt(factor); downside dev uses all observations against MAR.'],
        ['Drawdown', 'Peak-to-trough percentage decline; reports signed negative % and positive magnitude %.'],
        ['VaR & CVaR', 'Historical quantile; requires min 20 obs (95%) and min 60 obs (99%).'],
        ['Risk-Free Rate Rule', 'Never silently assumed 0%. Sharpe/Treynor/Jensen Alpha are N/A when RFR is unset.'],
        ['FX Conversion', 'Strictly historical rates with no future look-ahead; supports reciprocal inversion.'],
        ['Missing-Data Rule', 'Missing values never coerced to 0 and default to insufficient_data in screening rules.'],
        ['Fee Double-Deduction Guard', 'Net NAV returns already reflect ongoing charges; OCF is never subtracted again.'],
        ['Share-Class Deduplication', 'Screening evaluates one representative share class per strategy to avoid double counting.'],
        ['Freshness Policy', 'Uses simplified Mon–Fri business days; exchange-specific holiday calendars not loaded.'],
      ],
      [30, 82]
    ),
    '17_Methodology'
  );

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}

/**
 * Generates a static, versioned, read-only JSON Publication Package safe for public sharing.
 * Strictly excludes personal portfolio data, emails, KYC, credentials, API keys, and private notes.
 */
export function buildPublicationPackage(
  state: ResearchWorkspaceState,
  status: ShowcaseProjectStatus = 'Research in Preparation',
  options?: { title?: string; author?: string }
): PublicationPackage {
  const mandate = state.mandates.find((m) => m.isFlagship) || state.mandates[0];
  const latestRun = (state.screeningRuns && state.screeningRuns[0]) || undefined;
  const dates = computeResearchDateSummary(state, latestRun?.asOfDate);
  const activeMethodology =
    (state.methodologies || []).find((m) => m.methodologyId === state.activeMethodologyId) ||
    (state.methodologies || [])[0];
  const shortlistCount = (state.shortlists || []).reduce((acc, s) => acc + s.items.length, 0);

  return {
    packageId: generateResearchId('pub'),
    schemaVersion: '2.0.0',
    title: options?.title || mandate?.name || 'India Equity Fund Selection for UK Investors',
    subtitle: 'Independent Quantitative Investment Research Showcase',
    author: options?.author || 'Khushwant Rajpurohit',
    status,
    publishedAt: new Date().toISOString(),
    researchAsOfDate: dates.researchAsOfDate || 'N/A',
    disclaimer:
      'Independent educational and portfolio research showcase. Not investment advice, not a financial promotion, and not affiliated with or endorsed by TAM Asset Management.',
    mandateSummary: {
      name: mandate?.name || 'India Equity Fund Selection for UK Investors',
      objective:
        mandate?.researchObjective ||
        'Evaluate Indian equity strategies using transparent, auditable quantitative research criteria.',
      researchQuestion:
        mandate?.researchQuestion ||
        'Which Indian equity strategies merit further qualitative research for potential inclusion in a UK GBP multi-asset portfolio?',
      reportingCurrency: mandate?.reportingCurrency || state.preferences.defaultCurrency,
      horizon: mandate?.investmentHorizon || 'Long-term (5+ years)',
      accessibilityRule:
        'UK investor accessibility is never inferred from domicile, UCITS label, or GBP share class currency without dated evidence.',
    },
    methodologySummary: activeMethodology
      ? {
          name: activeMethodology.name,
          version: activeMethodology.version,
          description: activeMethodology.description,
          assumptions: [...activeMethodology.assumptions],
          limitations: [...activeMethodology.limitations],
        }
      : undefined,
    dataSources: [
      {
        name: 'AMFI Mutual Fund API (api.mfapi.in)',
        scope: 'Public Indian mutual fund scheme directory & historical price-only NAV observations',
        limitations: 'No ISIN, OCF/TER, AUM, benchmark, manager, or official factsheets provided.',
      },
      {
        name: 'ECB Frankfurter API (api.frankfurter.app)',
        scope: 'Historical central-bank reference FX rates',
        limitations: 'Reference fixing only; excludes intraday execution spreads.',
      },
    ],
    universeCount: state.strategies.length,
    shareClassCount: state.shareClasses.length,
    strategies: state.strategies.map((s) => ({
      strategyId: s.strategyId,
      officialName: s.officialName,
      managementCompany: s.managementCompany,
      category: s.category,
      accessibilityStatus: s.accessibilityStatus,
      verificationStatus: s.verificationStatus,
      sourceProvider: s.sourceProvider,
    })),
    latestRunSummary: latestRun
      ? {
          runId: latestRun.runId,
          executedAt: latestRun.executedAt,
          passedCount: latestRun.passedCount,
          excludedCount: latestRun.excludedCount,
          insufficientDataCount: latestRun.insufficientDataCount,
          pendingReviewCount: latestRun.pendingReviewCount,
        }
      : undefined,
    shortlistCount,
    limitations: [
      'Survivorship bias applies when closed/merged funds are absent from the universe.',
      'Missing fees and unavailable risk-free rates are reported as N/A and never replaced with 0.',
      'Quantitative screening identifies candidates for research; it is not an investment recommendation.',
    ],
  };
}

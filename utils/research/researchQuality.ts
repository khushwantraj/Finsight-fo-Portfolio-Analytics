import type {
  FreshnessAssessment,
  FreshnessPolicy,
  ResearchAuditFinding,
  ResearchAuditSummary,
  ResearchDataQualityWarning,
  ResearchDateSummary,
  ResearchWorkspaceState,
} from '../../types/research';
import { detectNavObservationGaps } from '../researchEngine';

export const DEFAULT_FRESHNESS_POLICY: FreshnessPolicy = {
  maxCurrentBusinessDays: 3,
  maxDelayedBusinessDays: 10,
  maxStaleBusinessDays: 30,
  maxFxAgeBusinessDays: 7,
  holidayCalendarNote:
    'Uses a simplified Monday–Friday business-day calculation; exchange-specific public holidays (NSE/BSE/LSE) are not yet loaded.',
};

export function countBusinessDaysBetween(startIso: string, endIso: string): number {
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  if (end <= start) return 0;
  let count = 0;
  const cur = new Date(start);
  cur.setUTCDate(cur.getUTCDate() + 1);
  while (cur <= end) {
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function classifyFreshness(
  observationDate: string | null | undefined,
  referenceDate: Date = new Date(),
  policy: FreshnessPolicy = DEFAULT_FRESHNESS_POLICY
): FreshnessAssessment {
  if (!observationDate || !/^\d{4}-\d{2}-\d{2}/.test(observationDate)) {
    return {
      status: 'unknown',
      label: 'Unknown',
      observationDate: null,
      ageBusinessDays: null,
      ageCalendarDays: null,
      explanation: 'No valid market observation date is available.',
    };
  }
  const obsDay = observationDate.slice(0, 10);
  const refDay = referenceDate.toISOString().slice(0, 10);
  const startMs = new Date(`${obsDay}T00:00:00Z`).getTime();
  const endMs = new Date(`${refDay}T00:00:00Z`).getTime();
  const ageCalendarDays = Math.max(0, Math.round((endMs - startMs) / 86400000));
  const ageBusinessDays = countBusinessDaysBetween(obsDay, refDay);

  if (ageBusinessDays <= policy.maxCurrentBusinessDays) {
    return {
      status: 'current',
      label: 'Current',
      observationDate: obsDay,
      ageBusinessDays,
      ageCalendarDays,
      explanation: `Observed ${ageBusinessDays} business day(s) ago (within ${policy.maxCurrentBusinessDays}d threshold). ${policy.holidayCalendarNote}`,
    };
  }
  if (ageBusinessDays <= policy.maxDelayedBusinessDays) {
    return {
      status: 'delayed',
      label: 'Delayed',
      observationDate: obsDay,
      ageBusinessDays,
      ageCalendarDays,
      explanation: `Observed ${ageBusinessDays} business days ago (${policy.maxCurrentBusinessDays + 1}–${policy.maxDelayedBusinessDays}d delayed band). ${policy.holidayCalendarNote}`,
    };
  }
  if (ageBusinessDays <= policy.maxStaleBusinessDays) {
    return {
      status: 'stale',
      label: 'Stale',
      observationDate: obsDay,
      ageBusinessDays,
      ageCalendarDays,
      explanation: `Observed ${ageBusinessDays} business days ago (exceeds ${policy.maxDelayedBusinessDays}d). Refresh provider data before relying on this series.`,
    };
  }
  return {
    status: 'severely_stale',
    label: 'Severely stale',
    observationDate: obsDay,
    ageBusinessDays,
    ageCalendarDays,
    explanation: `Observed ${ageBusinessDays} business days ago (exceeds ${policy.maxStaleBusinessDays}d). Unsuitable for current screening without refresh.`,
  };
}

/**
 * Explicitly separates every date dimension. Never substitutes the current system date
 * as the latest market observation date when no actual market data exists.
 */
export function computeResearchDateSummary(
  state: ResearchWorkspaceState,
  activeRunAsOfDate?: string | null
): ResearchDateSummary {
  const navDates = state.shareClasses
    .map((c) => c.navDate)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d)))
    .sort();
  const benchDates = (state.benchmarks || [])
    .map((b) => b.endDate || b.observations[b.observations.length - 1]?.date)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d)))
    .sort();
  const fxDates = state.historicalFx
    .map((f) => f.date)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d)))
    .sort();
  const docPubDates = state.documents
    .map((d) => d.publicationDate)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d)))
    .sort();
  const docPeriods = state.documents
    .map((d) => d.reportingPeriod)
    .filter((d): d is string => Boolean(d && d.trim()))
    .sort();
  const verifiedDates = [
    ...state.strategies
      .filter((s) => s.verificationStatus === 'verified_official_disclosure' || s.verificationStatus === 'user_entered_reviewed')
      .map((s) => s.updatedAt.slice(0, 10)),
    ...state.documents
      .filter((d) => d.verificationStatus === 'verified_official_disclosure' || d.verificationStatus === 'user_entered_reviewed')
      .map((d) => d.retrievalDate),
  ]
    .filter(Boolean)
    .sort();

  const latestNavDate = navDates.length > 0 ? navDates[navDates.length - 1].slice(0, 10) : null;
  const latestBenchmarkDate = benchDates.length > 0 ? benchDates[benchDates.length - 1].slice(0, 10) : null;
  const latestFxDate = fxDates.length > 0 ? fxDates[fxDates.length - 1].slice(0, 10) : null;

  return {
    researchAsOfDate: activeRunAsOfDate || latestNavDate || latestBenchmarkDate || null,
    dataRetrievalTimestamp: state.lastRefreshedAt || null,
    latestNavDate,
    latestBenchmarkDate,
    latestFxDate,
    latestDocumentPublicationDate: docPubDates.length > 0 ? docPubDates[docPubDates.length - 1].slice(0, 10) : null,
    latestDocumentReportingPeriod: docPeriods.length > 0 ? docPeriods[docPeriods.length - 1] : null,
    lastAnalystVerificationDate: verifiedDates.length > 0 ? verifiedDates[verifiedDates.length - 1] : null,
    lastSuccessfulSyncDate: state.lastRefreshedAt ? state.lastRefreshedAt.slice(0, 10) : null,
  };
}

/**
 * Single centralised Data Quality Audit service used across Research Overview,
 * Fund Universe, Fund Detail, Research Data Quality, Screener, Results & Exports.
 * Guarantees 100% reconciled counts with zero duplicate counting.
 */
export function computeResearchAudit(
  state: ResearchWorkspaceState,
  referenceDate: Date = new Date()
): {
  findings: ResearchAuditFinding[];
  summary: ResearchAuditSummary;
  legacyWarnings: ResearchDataQualityWarning[];
} {
  const findings: ResearchAuditFinding[] = [];
  const seenIds = new Set<string>();
  const detectionDate = referenceDate.toISOString().slice(0, 10);
  const policy = state.freshnessPolicy || DEFAULT_FRESHNESS_POLICY;

  const push = (f: Omit<ResearchAuditFinding, 'detectionDate' | 'resolutionStatus'>) => {
    if (seenIds.has(f.findingId)) return;
    seenIds.add(f.findingId);
    findings.push({
      ...f,
      detectionDate,
      resolutionStatus: 'open',
    });
  };

  if (state.strategies.length > 0) {
    // Survivorship bias methodological disclosure
    const hasClosed = state.strategies.some((s) => s.fundStatus === 'Closed' || s.fundStatus === 'Merged');
    if (!hasClosed) {
      push({
        findingId: 'dq-univ-survivorship',
        category: 'methodological_limitation',
        severity: 'info',
        level: 'universe',
        code: 'SURVIVORSHIP_BIAS',
        title: 'No closed or merged funds in current universe',
        affectedEntity: 'Research Universe',
        affectedField: 'fundStatus',
        description: 'All tracked strategies currently have Active or Unknown status; no historical closed or merged funds are recorded.',
        reason: 'Point-in-time historical universe membership is incomplete.',
        financialConsequence: 'Evaluating only surviving funds overstates historical peer success (survivorship bias).',
        suggestedResolution: 'Import closed/merged strategies via Fund Strategy Master template or disclose this limitation in reports.',
      });
    }

    // Historical FX coverage check
    const foreignShareClasses = state.shareClasses.filter(
      (c) => c.shareClassCurrency !== state.preferences.defaultCurrency
    );
    if (foreignShareClasses.length > 0) {
      const hasMatchingFx = state.historicalFx.some(
        (fx) =>
          (fx.quote === state.preferences.defaultCurrency && foreignShareClasses.some((c) => c.shareClassCurrency === fx.base)) ||
          (fx.base === state.preferences.defaultCurrency && foreignShareClasses.some((c) => c.shareClassCurrency === fx.quote))
      );
      if (!hasMatchingFx) {
        push({
          findingId: `dq-fx-missing-${state.preferences.defaultCurrency}`,
          category: 'warning',
          severity: 'warning',
          level: 'fx',
          code: 'HISTORICAL_FX_MISSING',
          title: `Historical FX series unavailable for ${state.preferences.defaultCurrency} reporting`,
          affectedEntity: `FX → ${state.preferences.defaultCurrency}`,
          affectedField: 'historicalFx',
          description: `${foreignShareClasses.length} share class(es) are denominated outside ${state.preferences.defaultCurrency}, with no verified historical FX series loaded.`,
          reason: 'Converting historical NAV series with today’s spot rate introduces distortion.',
          financialConsequence: `${state.preferences.defaultCurrency}-adjusted returns and cross-currency screening are disabled until historical FX is loaded.`,
          suggestedResolution: 'Fetch ECB FX pairs in Research Settings or import Template 10 (Historical FX Rates).',
        });
      }
    }

    // Risk-free rate note
    if (state.riskFreeRatePct === null || state.riskFreeRatePct === undefined) {
      push({
        findingId: 'dq-univ-rfr',
        category: 'informational',
        severity: 'info',
        level: 'universe',
        code: 'RISK_FREE_RATE_UNSET',
        title: 'Risk-free rate assumption not configured',
        affectedEntity: 'Screening Settings',
        affectedField: 'riskFreeRatePct',
        description: 'No risk-free rate assumption is configured for Sharpe, Treynor, or Jensen’s Alpha calculations.',
        reason: 'FinSight never silently assumes a 0% risk-free rate.',
        financialConsequence: 'Sharpe, Treynor, M², and Jensen’s Alpha display N/A until configured with a dated source.',
        suggestedResolution: 'Set the annual risk-free rate and source in Research Settings or inside the Quantitative Screener.',
      });
    }
  }

  // Duplicate strategies
  const stratBuckets = new Map<string, string[]>();
  for (const s of state.strategies) {
    const key = `${s.officialName.trim().toLowerCase()}|${s.managementCompany.trim().toLowerCase()}`;
    const list = stratBuckets.get(key) || [];
    list.push(s.strategyId);
    stratBuckets.set(key, list);
  }
  stratBuckets.forEach((ids, key) => {
    if (ids.length > 1) {
      const [name] = key.split('|');
      push({
        findingId: `dq-dup-strat-${ids[0]}`,
        category: 'critical_error',
        severity: 'error',
        level: 'strategy',
        code: 'DUPLICATE_STRATEGY',
        title: `Duplicate strategy detected: ${name}`,
        affectedEntity: name,
        affectedField: 'officialName',
        description: `${ids.length} strategy records share the same official name and management company.`,
        reason: 'Repeated imports or inconsistent naming created duplicate Level 1 records.',
        financialConsequence: 'Double-counting strategies distorts universe counts, funnel numbers, and peer medians.',
        suggestedResolution: 'Consolidate share classes under one Strategy record.',
        targetStrategyId: ids[0],
      });
    }
  });

  // Duplicate ISINs
  const isinBuckets = new Map<string, Array<{ scId: string; sId: string }>>();
  for (const c of state.shareClasses) {
    if (c.isin?.trim()) {
      const k = c.isin.trim().toUpperCase();
      const arr = isinBuckets.get(k) || [];
      arr.push({ scId: c.shareClassId, sId: c.strategyId });
      isinBuckets.set(k, arr);
    }
  }
  isinBuckets.forEach((arr, isin) => {
    if (arr.length > 1) {
      push({
        findingId: `dq-dup-isin-${isin}`,
        category: 'critical_error',
        severity: 'error',
        level: 'share_class',
        code: 'DUPLICATE_SHARE_CLASS_ISIN',
        title: `Duplicate ISIN across share classes: ${isin}`,
        affectedEntity: isin,
        affectedField: 'isin',
        description: `${arr.length} share classes share ISIN ${isin}.`,
        reason: 'Each investible share class must have a unique ISIN.',
        financialConsequence: 'Compromises Security Master integrity and share-class fee comparisons.',
        suggestedResolution: 'Merge or correct the duplicate ISIN inside the Share Class record.',
        targetStrategyId: arr[0].sId,
        targetShareClassId: arr[0].scId,
      });
    }
  });

  // Strategy & share-class audits
  for (const s of state.strategies) {
    const scList = state.shareClasses.filter((c) => c.strategyId === s.strategyId);
    const docs = state.documents.filter((d) => d.linkedStrategyId === s.strategyId && !d.isSuperseded);
    const factsheet = docs.find((d) => d.category === 'Monthly Factsheet');

    if (s.activePassive === 'Unknown') {
      push({
        findingId: `dq-cls-ap-${s.strategyId}`,
        category: 'unverified_classification',
        severity: 'info',
        level: 'strategy',
        code: 'UNVERIFIED_STYLE_CLASSIFICATION',
        title: `Active/Passive classification unverified: ${s.officialName}`,
        affectedEntity: s.officialName,
        affectedField: 'activePassive',
        description: 'Management style (Active vs Passive) has not been confirmed from official disclosures.',
        reason: 'AMFI scheme names alone do not conclusively establish mandate classification.',
        financialConsequence: 'Filters or peer groups separating active and passive funds will exclude this strategy as Unknown.',
        suggestedResolution: 'Verify from official factsheet or prospectus and update the strategy record.',
        targetStrategyId: s.strategyId,
      });
    }

    if (!s.benchmark?.trim()) {
      push({
        findingId: `dq-bench-${s.strategyId}`,
        category: 'missing_information',
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_BENCHMARK',
        title: `Missing benchmark: ${s.officialName}`,
        affectedEntity: s.officialName,
        affectedField: 'benchmark',
        description: 'No official benchmark index is assigned to this strategy.',
        reason: 'Not returned by public AMFI NAV endpoint.',
        financialConsequence: 'Beta, tracking error, information ratio, and Jensen’s Alpha cannot be computed.',
        suggestedResolution: 'Import Template 7 (Benchmark Information) or register a benchmark in Research Settings.',
        targetStrategyId: s.strategyId,
      });
    }

    if (!s.investmentManager?.trim()) {
      push({
        findingId: `dq-mgr-${s.strategyId}`,
        category: 'missing_information',
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_MANAGER',
        title: `Missing fund manager: ${s.officialName}`,
        affectedEntity: s.officialName,
        affectedField: 'investmentManager',
        description: 'Portfolio manager or investment team name is not recorded.',
        reason: 'Not returned by public AMFI NAV endpoint.',
        financialConsequence: 'Management tenure and continuity screening rules cannot evaluate this strategy.',
        suggestedResolution: 'Import Template 8 (Fund Manager Information) from official disclosures.',
        targetStrategyId: s.strategyId,
      });
    }

    if (!factsheet) {
      push({
        findingId: `dq-fs-${s.strategyId}`,
        category: 'missing_information',
        severity: 'warning',
        level: 'strategy',
        code: 'MISSING_FACTSHEET',
        title: `Missing current factsheet: ${s.officialName}`,
        affectedEntity: s.officialName,
        affectedField: 'documents',
        description: 'No non-superseded Monthly Factsheet document is linked to this strategy.',
        reason: 'Factsheet evidence has not yet been uploaded or linked.',
        financialConsequence: 'Official fee, ISIN, benchmark, and accessibility claims remain unverified.',
        suggestedResolution: 'Link an official factsheet URL or PDF in Research Documents.',
        targetStrategyId: s.strategyId,
      });
    }

    for (const sc of scList) {
      if (sc.ongoingChargesPct === null || sc.ongoingChargesPct === undefined) {
        push({
          findingId: `dq-ocf-${sc.shareClassId}`,
          category: 'missing_information',
          severity: 'warning',
          level: 'share_class',
          code: 'MISSING_OCF',
          title: `Missing ongoing charges (OCF/TER): ${sc.shareClassName}`,
          affectedEntity: `${s.officialName} (${sc.shareClassName})`,
          affectedField: 'ongoingChargesPct',
          description: 'Ongoing charges percentage is unavailable; displayed as N/A (never 0.00%).',
          reason: 'Cost disclosures are not supplied by api.mfapi.in.',
          financialConsequence: 'Cost screening rules will classify this share class as Insufficient Data.',
          suggestedResolution: 'Import Template 5 (Fund Expenses) from the official factsheet or KID/KIID.',
          targetStrategyId: s.strategyId,
          targetShareClassId: sc.shareClassId,
        });
      }

      if (
        sc.ongoingChargesPct !== null &&
        sc.ongoingChargesPct !== undefined &&
        sc.terPct !== null &&
        sc.terPct !== undefined &&
        Math.abs(sc.ongoingChargesPct - sc.terPct) > 0.25
      ) {
        push({
          findingId: `dq-fee-conflict-${sc.shareClassId}`,
          category: 'conflicting_information',
          severity: 'warning',
          level: 'share_class',
          code: 'CONFLICTING_FEES',
          title: `OCF vs TER discrepancy: ${sc.shareClassName}`,
          affectedEntity: `${s.officialName} (${sc.shareClassName})`,
          affectedField: 'ongoingChargesPct',
          description: `OCF (${sc.ongoingChargesPct.toFixed(2)}%) differs from TER (${sc.terPct.toFixed(2)}%) by more than 0.25 percentage points.`,
          reason: 'Possible reporting period mismatch or conflicting disclosures.',
          financialConsequence: 'Cost comparisons may mis-rank this share class.',
          suggestedResolution: 'Verify latest KID/KIID and factsheet reporting dates.',
          targetStrategyId: s.strategyId,
          targetShareClassId: sc.shareClassId,
        });
      }

      if (sc.navDate) {
        const fresh = classifyFreshness(sc.navDate, referenceDate, policy);
        if (fresh.status === 'stale' || fresh.status === 'severely_stale') {
          push({
            findingId: `dq-stale-nav-${sc.shareClassId}`,
            category: 'stale_data',
            severity: fresh.status === 'severely_stale' ? 'error' : 'warning',
            level: 'history',
            code: 'STALE_NAV',
            title: `${fresh.label} NAV (${sc.navDate}): ${sc.shareClassName}`,
            affectedEntity: `${s.officialName} (${sc.shareClassName})`,
            affectedField: 'navDate',
            description: fresh.explanation,
            reason: `Latest recorded NAV observation is ${fresh.ageBusinessDays} business days old.`,
            financialConsequence: 'Trailing returns, volatility, and drawdown estimates may omit recent market moves.',
            suggestedResolution: 'Refresh NAV series from AMFI or import updated Template 4 (Historical NAV).',
            targetStrategyId: s.strategyId,
            targetShareClassId: sc.shareClassId,
          });
        }
      }

      const series = state.navSeries[sc.shareClassId];
      if (series && series.observations.length > 1) {
        const gaps = detectNavObservationGaps(series.observations, 10);
        if (gaps.length > 0) {
          push({
            findingId: `dq-gap-nav-${sc.shareClassId}`,
            category: 'methodological_limitation',
            severity: 'info',
            level: 'history',
            code: 'NAV_OBSERVATION_GAP',
            title: `Observation gap(s) in NAV series: ${sc.shareClassName}`,
            affectedEntity: `${s.officialName} (${sc.shareClassName})`,
            affectedField: 'navSeries',
            description: `${gaps.length} gap(s) exceeding 10 calendar days detected (largest e.g. ${gaps[0].from} → ${gaps[0].to}, ${gaps[0].days}d).`,
            reason: 'Missing intermediate dates are preserved honestly without interpolation.',
            financialConsequence: 'Annualised volatility assumes consistent spacing across observations.',
            suggestedResolution: 'Verify source holiday calendar or import missing trading-day NAV observations.',
            targetStrategyId: s.strategyId,
            targetShareClassId: sc.shareClassId,
          });
        }
      }
    }
  }

  // Reconciled exact counts — single source of truth!
  // Primary severities are mutually exclusive: totalFindings === criticalErrors + warnings + informationalNotices.
  // Secondary classifications (missing, stale, unverified, conflicting, methodological_limitation) MAY overlap
  // and must NOT be added to totalFindings.
  const criticalErrors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  const informationalNotices = findings.filter((f) => f.severity === 'info').length;
  const summary: ResearchAuditSummary = {
    totalFindings: criticalErrors + warnings + informationalNotices,
    criticalErrors,
    warnings,
    informationalNotices,
    methodologicalLimitations: findings.filter((f) => f.category === 'methodological_limitation').length,
    missingInformation: findings.filter((f) => f.category === 'missing_information').length,
    staleData: findings.filter((f) => f.category === 'stale_data').length,
    unverifiedClassifications: findings.filter((f) => f.category === 'unverified_classification').length,
    conflictingInformation: findings.filter((f) => f.category === 'conflicting_information').length,
    overlappingNote:
      'Total Unique Findings equals Critical Errors + Warnings + Informational Notices. Secondary categories can overlap on the same finding and must not be summed into the total.',
  };

  const legacyWarnings: ResearchDataQualityWarning[] = findings.map((f) => ({
    id: f.findingId,
    severity: f.severity,
    level: f.level === 'benchmark' || f.level === 'fx' ? 'universe' : f.level,
    code: f.code,
    title: f.title,
    what: f.description,
    why: f.reason,
    affectedAnalysis: f.financialConsequence,
    howToResolve: f.suggestedResolution,
    targetStrategyId: f.targetStrategyId,
    targetShareClassId: f.targetShareClassId,
    targetField: f.affectedField,
  }));

  return { findings, summary, legacyWarnings };
}

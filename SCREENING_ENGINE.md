# FinSight Quantitative Screening Engine (`v2.0.0`)

## Overview
The FinSight Quantitative Screening Engine (`utils/research/screeningEngine.ts`) evaluates **Level 1 Investment Strategies** (never double-counting share classes) against versioned, user-editable nested boolean methodologies (`AND`/`OR`). Missing metrics are **never coerced to zero** and never silently treated as failures.

## Supported Metrics & Operators
- **37 metrics** across identity/structure, costs, scale, history, returns, risk, tail risk, risk-adjusted ratios, benchmark-relative stats, peer percentiles, data quality, and UK accessibility evidence.
- **20 operators**: `gte`, `gt`, `lte`, `lt`, `eq`, `neq`, `between`, `outside`, `is_available`, `is_missing`, `is_verified`, `is_not_verified`, `in_categories`, `not_in_categories`, `above_peer_median`, `below_peer_median`, `top_percentile`, `bottom_percentile`, `contains`, `not_contains`.
- **7 built-in editable templates**:
  1. India Equity Fund Selection for UK Investors
  2. Low-Cost Passive Equity Funds
  3. Risk-Adjusted Active Equity Funds
  4. Downside Protection & Capital Preservation Research
  5. Long-Term Consistent Outperformance
  6. Emerging Market Equity Research
  7. Global Multi-Asset Fund Research

## Outcome Reconciliation & Funnel
Every strategy in the screened universe resolves to exactly one mutually exclusive outcome:
`universeCount = passedCount + excludedCount + insufficientDataCount + pendingReviewCount`.
A strategy failing 3 mandatory rules counts as **1 unique excluded strategy** with **3 recorded rule failures**. Each execution freezes an immutable `ScreeningRunSnapshot` deep copy unaffected by subsequent universe edits.

## Sensitivity Analysis & Stability
- **Single-variable sweep**: varies one numeric criterion threshold across discrete steps and records qualifying counts, pass rate, added/removed IDs, and **Jaccard similarity** versus baseline (`|A ∩ B| / |A ∪ B|`, with empty-empty = `1.0`).
- **Two-variable heatmap**: evaluates a matrix of two numeric threshold pairs.
- **Run comparison**: diffs two saved `ScreeningRunSnapshot` runs across added/removed/reclassified strategies.

## Export Workbook
`utils/research/researchExports.ts` produces a **17-sheet native `.xlsx` workbook** (`01_Read_Me` through `17_Methodology`) using SheetJS (`Uint8Array` buffer) with formula-injection sanitization (`sanitizeXlsxText` prefixing leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`, without CSV quote wrapping).

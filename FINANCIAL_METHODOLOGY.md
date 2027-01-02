# FinSight Financial Methodology

All financial metrics across FinSight are computed deterministically in `utils/calculations.ts`. AI models never compute or alter numerical results.

---

## 1. Personal Inflation Rate (`calculatePersonalFinanceData`)
- For each `ExpenseCategory`, total spend $S_c = \sum \text{expense.amount}$.
- **Category Inflation Source Priority**:
  1. **User CSV Import (`importedInflationRates`)**: Matched case-insensitively by category name (`source: 'User CSV Import'`).
  2. **Static Reference Proxy Fallback (`services/truflationService.ts`)**: Used only when no CSV rate is supplied for a category (`EXPENSE_TO_TRUFLATION_MAP` maps each `ExpenseCategory` to one or more `TruflationCategory` entries, averaged if array; optional city adjustments from `Delhi`, `Mumbai`, `Bangalore`, `Kolkata`). Labeled `'Static Proxy (Unverified)'`.
- **Weighted Personal Inflation**:
  $$\text{Personal Inflation (\%)} = \sum_{c} \left(\frac{S_c}{S_{\text{total}}}\right) \times r_c$$
  Returns `0` when `totalExpenses === 0`.
- **National Headline Benchmark (`nationalAverageInflation`)**:
  - Uses synced World Bank India CPI (`FP.CPI.TOTL.ZG`) when available (`nationalInflationSource` shows `World Bank Open Data (Official India CPI) (<year>)`), falling back to the labeled static reference proxy (`5.1%`, `'Static Reference Proxy (Not Live API)'`) if unsynced.

---

## 2. Portfolio Valuation & Weighted CAGR (`calculateCAGRWithDiagnostics`)
- **Total Cost Basis**: $\sum (\max(0, \text{quantity}_i) \times \max(0, \text{purchasePrice}_i))$
- **Current Market Value**: $\sum (\max(0, \text{quantity}_i) \times \max(0, \text{currentPrice}_i))$
- **Weighted Average Purchase Date**: Each holding's purchase timestamp is weighted by its cost basis $\text{quantity}_i \times \text{purchasePrice}_i$.
- **Holding Duration**: $T = \frac{t_{\text{ref}} - t_{\text{purchase}}}{365.25 \text{ days}}$.
- **CAGR Formula**:
  - If invalid date, future date, or $P_0 \le 0$: returns `{ cagr: 0, yearsHeld: 0, isShortPeriod: false }`.
  - If $T \le 0.0027$ years ($\le 1$ day): returns non-annualized simple return $\left(\frac{P_1}{P_0} - 1\right) \times 100$ with `isShortPeriod: true` to prevent explosive annualization distortion.
  - Otherwise:
    $$\text{CAGR (\%)} = \left(\left(\frac{P_1}{P_0}\right)^{1/T} - 1\right) \times 100$$
    Flagged with `isShortPeriod: true` whenever $T < 1$ year (`hasShortHoldingPeriodCAGR`) so UI components surface an informational disclosure badge.

---

## 3. Inflation-Adjusted ("Real") Return (`calculateRealReturnPct`)
Uses exact Fisher equation rather than simple subtraction:
$$\text{Real Return (\%)} = \left(\frac{1 + \frac{r_{\text{nominal}}}{100}}{1 + \frac{\pi}{100}} - 1\right) \times 100$$

---

## 4. Verified Historical Portfolio Time Series (`calculateVerifiedPortfolioHistory`)
- Aggregates distinct observed dates $\ge \text{purchaseDate}_i$ across `verifiedPrices` (`VerifiedPricePoint[]`) matching each holding's uppercased `symbol`.
- Requires at least 2 distinct observed dates (`sortedDates.length >= 2`); otherwise returns `{ points: [], missingSymbols }` so charts refuse to fabricate smooth lines via linear interpolation.
- On each observed date $d$, values active holdings (`purchaseDate <= d`) using exact close price on $d$ or the latest prior observed price for that symbol (no backward extrapolation before first observation).
- Computes inflation-adjusted `realValue`:
  $$\text{Real Value}_d = \frac{\text{Nominal Value}_d}{\left(1 + \frac{\pi}{100}\right)^{t_{\text{elapsed}}(d)}}$$

---

## 5. Multi-Year Reality Check Projection (`calculateRealityCheckProjection`)
For year $y = 1 \dots N$:
- Applies monthly compounding across 12 steps:
  $$V_{m} = (V_{m-1} + C_{\text{monthly}}) \times \left(1 + \frac{r_{\text{expected}}}{12 \times 100}\right)$$
- Discounts year-end nominal balance by cumulative annual inflation:
  $$\text{Real Value}_y = \frac{V_{\text{year-end}}}{\left(1 + \frac{\pi}{100}\right)^y}$$

---

## 6. Emergency Fund Targets (`calculateEmergencyFundTargets`)
- Base target for $M$ months ($3$ or $6$): $\text{Target}_{\text{base}} = E_{\text{monthly}} \times M$
- One-year inflation-adjusted buffer: $\text{Target}_{\text{real}} = \text{Target}_{\text{base}} \times \left(1 + \frac{\pi_{\text{personal}}}{100}\right)$

---

## 7. Multi-Currency Conversion (`convertInrToDisplayAmount`, `formatCurrency`)
- Base storage & user input currency is **INR (`₹`)**.
- Switching UI display to **USD (`$`)** divides INR figures by the synced ECB `fxUsdToInr` rate (`value = amountInInr / fxUsdToInr`).
- If `fxUsdToInr` is `null` or invalid, `convertInrToDisplayAmount` returns `{ value: amountInInr, effectiveCurrency: 'INR', conversionMissing: true }`—never using a hardcoded FX rate.

---

## 8. Risk Analytics, Rebalancing & Financial Calculators (`utils/portfolioAnalytics.ts`)
- **Herfindahl-Hirschman Index (HHI)**: $\text{HHI} = \sum_{i} w_i^2$ where $w_i$ is each positive holding's percentage weight (`0–100`). Ranges: `< 1,500` Diversified, `1,500–2,499` Moderate, `≥ 2,500` Concentrated. Multi-holding portfolios flag any single holding `> 25%` as overweight.
- **KYC-Aligned Target Allocation Bands (`Growth / Diversified / Defensive`)**:
  - `Conservative`: `20% / 25% / 55%`
  - `Moderate`: `40% / 30% / 30%`
  - `Moderately Aggressive`: `55% / 30% / 15%`
  - `Aggressive`: `70% / 20% / 10%`
  - Exact zero-sum adjustment per bucket: $\Delta_b = V_{\text{total}} \cdot \frac{\text{target}_b - \text{actual}_b}{100}$ (`Buy` if drift `< -2%`, `Trim` if drift `> +2%`, else `Hold`).
- **Inflation-Adjusted SIP Goal Planner**:
  - $\text{Target}_{\text{FV}} = \text{Target}_{\text{today}} \cdot (1 + \pi)^Y$, $\text{Existing}_{\text{FV}} = P_0 \cdot (1 + r)^Y$, $\text{Gap} = \max(0, \text{Target}_{\text{FV}} - \text{Existing}_{\text{FV}})$.
  - Required monthly ordinary-annuity SIP ($n = 12Y, r_m = r/12$): $\text{PMT} = \frac{\text{Gap}}{((1 + r_m)^n - 1) / r_m}$ (or $\text{Gap} / n$ when $r_m = 0$).
- **Post-Tax Real Return**:
  - $r_{\text{post-tax}} = r_{\text{nominal}} \cdot (1 - \tau)$ for positive nominal returns; tax drag $= r_{\text{nominal}} - r_{\text{post-tax}}$.
  - Real return applies the exact Fisher equation: $((1 + r_{\text{post-tax}}) / (1 + \pi)) - 1$.
- **Annualized INR Depreciation (`GET /api/market/fx/history`)**:
  - $\text{CAGR}_{\text{USD/INR}} = \left(\frac{S_{\text{end}}}{S_{\text{start}}}\right)^{1 / T} - 1$ over exact elapsed years $T$.


---

## Phase 2.5 Methodology Corrections (Engine v2.5.0)
- **Historical FX Conversion (`convertSeriesWithHistoricalFx`)**: Strictly enforces `asOfDate` cutoff (no future FX look-ahead), tracks carried-forward counts/ages/coverage, and supports reciprocal pair inversion. When FX is missing (`unavailable_missing_fx`) or stale (`unavailable_stale_fx`), all reporting-currency metrics return `null` (`N/A`) while preserving `native*` reference figures.
- **Exact Trailing Windows**: `computeTrailingReturn` requires `monthsBack + 1` anchors (e.g., 60 monthly points = 59 intervals => `null` 5Y CAGR; 61 points = 60 intervals => exact 5Y CAGR).
- **Point-in-Time Drawdown Recovery**: Recovery dates after `asOfDate` are strictly excluded; unrecovered drawdowns return `isUnrecovered: true` and `recoveryDate: null`.
- **Sample Volatility & Misaligned Benchmarks**: Uses sample standard deviation (`n - 1`) annualised by `sqrt(factor)`. Benchmarks are strictly paired on exact matching observation dates; zero benchmark variance yields `beta: null`.
- **Zero-Denominator Protection**: Empty-set Jaccard similarity (`0/0`) returns `null` (`N/A`), and funnel stages with `0` entering strategies render `N/A` retention.

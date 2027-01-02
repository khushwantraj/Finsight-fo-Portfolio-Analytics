# Investor Eligibility & UK Accessibility Governance

## Canonical Governance States (`AccessibilityStatus`)
- `verified_accessible` (and legacy alias `documented_accessible`) — Passes mandatory UK accessibility rule.
- `verified_restricted` (and legacy alias `ineligible`) — Excluded (`fail`).
- `conditional_accessibility` / `conflicting_evidence` — Marked `pending_review` pending analyst adjudication.
- `requires_verification` / `unknown` / `insufficient_information` — Marked `missing` (`insufficient_data`). Never assumed accessible from UCITS labels, domicile, or GBP share-class currency alone.

## Template Enforcement
- `tpl_uk_india_equity` enables `c_uk_access` (`enabled: true`, `mandatory: true`, target `verified_accessible`) by default.
- Disabling any mandatory `accessibilityStatus` rule marks the resulting snapshot `accessibilityBypassed: true` and `modifiedFromTemplate: true`, surfaces a red governance banner in both the Screener and Results views, and supports recording an optional `mandatoryOverrideJustification`.

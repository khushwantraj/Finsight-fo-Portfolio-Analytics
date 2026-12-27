# FinSight Design System

## 1. Visual Identity & Palette (`app/globals.css`, `index.html`)
FinSight uses a dedicated institutional Light & Dark theme token system (`@custom-variant dark (&:where(.dark, .dark *));` in `app/globals.css`), initialized pre-paint in `index.html` via `finsight_theme` (`'light' | 'dark' | 'system'`). The legacy `html.light-theme` CSS `invert(1)` filter has been permanently removed.

### Core Brand & Surface Tokens
| Role | Light Mode Hex | Dark Mode Hex | Usage |
|---|---|---|---|
| **Primary Navy** | `#0B1426` | `#0B1426` | Sidebar rail, authoritative headings, branded headers |
| **Secondary Navy** | `#162238` | `#162238` | Elevated navy surfaces, subtle active dividers |
| **Application Canvas** | `#F7F9FC` | `#080F1C` | Page background canvas |
| **Card Surface** | `#FFFFFF` | `#111B2E` | Primary elevated cards, KPI blocks, tables, modals |
| **Surface-2 (Nested)** | `#F8FAFC` | `#172338` | Table headers, secondary callouts, nested tiles |
| **Primary Blue** | `#2563EB` | `#3B82F6` | Active nav links, primary CTAs, nominal series, focus rings |
| **Positive Green** | `#059669` | `#10B981` | Positive real returns, connected status pills, entry-zone signals |
| **Negative Red** | `#DC2626` | `#EF4444` | Negative returns, inflation drag, validation alerts |
| **Warning Amber** | `#D97706` | `#F59E0B` | Static proxy labels, Demo Sandbox banner, short-period `<1Y` CAGR notes |
| **Primary Text** | `#111827` | `#F8FAFC` | Primary headings, metric figures, body text |
| **Secondary / Muted Text** | `#64748B` | `#94A3B8` | Labels, metadata, captions, methodology descriptions |
| **Borders** | `#E2E8F0` | `#1E293B` | `1px` crisp structural card, table, and divider hairlines |

---

## 2. Typography & Numbers
- **Primary Font**: `"Inter", ui-sans-serif, system-ui, sans-serif` (`weights 400..800`) loaded via Google Fonts (`index.html`).
- **Tabular Figures**: All financial tables, KPI cards, watchlist alerts, and comparison readouts apply `tabular-nums` (`.tabular-nums` utility) so decimal points and currency columns align cleanly.
- **Currency Formatting**: Handled centrally via `Intl.NumberFormat` (`en-IN` for `INR ₹`, `en-US` for `USD $`) and compact axis helpers (`₹Cr` / `₹L` / `₹k`, `$M` / `$k`) in `utils/calculations.ts`.

---

## 3. Navigation, Shell & Analyst Patterns
- **Collapsible Sidebar (`components/Sidebar.tsx`) & Mobile Drawer (`components/MobileSidebar.tsx`)**:
  - Grouped into *Overview*, *Portfolio & Research*, *Personal Finance*, and *Governance & Identity*; toggles between `256px` expanded (`w-64`) and `72px` compact icon mode (`w-[72px]`), persisted in `localStorage` (`finsight_sidebar_collapsed`).
- **Header (`components/Header.tsx`) & Breadcrumbs (`components/Breadcrumbs.tsx`)**:
  - Sticky `h-16` top bar displaying dynamic section breadcrumbs, global `Ctrl+K` / `Cmd+K` Command Palette trigger, `INR/USD` ECB FX switcher, `Light / Dark / System` theme switcher, Data Quality status button, and Google Auth controls.
- **Command Palette (`components/CommandPalette.tsx`)**:
  - Keyboard-accessible (`Ctrl+K` / `Cmd+K`, `Esc` to dismiss) instant search across workspaces, portfolio holdings, watchlist items, recent expenses, and methodology definitions (`buildSearchResults` in `utils/analyst.ts`).
- **3-Question Analyst Briefing & Contextual Education**:
  - `Dashboard.tsx` opens with a structured 3-column briefing (*1. What Happened*, *2. Why It Matters*, *3. Investigate Next*) generated deterministically by `buildDashboardAnalystBriefing`.
  - `MethodologyTooltip.tsx` provides inline accessible `(i)` disclosures for Net Worth, Personal Inflation, Savings Rate, Fisher Real Return, and Watchlist alerts.
- **Expandable Fullscreen Charts (`components/ChartModal.tsx`)**:
  - Recharts dashboards (`Dashboard.tsx`, `InvestmentPortfolio.tsx`) include timeframe selectors (`1M`, `3M`, `6M`, `1Y`, `5Y`, `All`, `Custom`) and an expand button opening a fullscreen modal inspection view.
- **Google Identity Button**:
  - `app/globals.css` includes official `.gsi-material-button` styles for Google Forms OAuth sign-in in `components/KycOnboarding.tsx`.
- **Floating Assistants Layout**:
  - `Chatbot.tsx` anchors at `bottom-6 right-6` and `VoiceAssistant.tsx` anchors at `bottom-6 right-24`, ensuring zero overlap with the left sidebar footer across desktop and mobile viewports.

# FinSight Data Architecture & Synchronization Guide

This document provides an in-depth technical overview of how FinSight manages user authentication, synchronizes data between the client and server, and handles state-driven recalculations in the frontend.

## 1. Authentication Lifecycle (Firebase)

FinSight relies on Firebase Authentication to securely manage user identities. The entire authentication lifecycle is observed and managed within the root `App.tsx` component using Firebase's `onAuthStateChanged` listener.

### `onAuthStateChanged` Flow
When the application mounts, a `useEffect` hook registers the `onAuthStateChanged` observer. 
1. **User Logs In / Session Restored:** If a valid session exists, Firebase triggers the callback with a `firebaseUser` object.
2. **Token Generation:** The client requests a secure ID token from Firebase (`await firebaseUser.getIdToken()`).
3. **API Synchronization:** The ID token is used as a Bearer token to authorize requests to our backend (Express server).
4. **Logout / Session Expiry:** If the user logs out or the session expires, the observer is triggered with a `null` user. The app immediately updates the `currentUser` state to `null`, effectively logging the user out of the UI and terminating access to protected routes.

## 2. API Communication & Data Fetching

Our Express backend (`server.ts`) handles communication with our Cloud SQL (PostgreSQL) database via Drizzle ORM.

### `/api/auth/sync`
- **Purpose:** Ensures the Firebase user has a corresponding record in our PostgreSQL `users` table.
- **Process:** The client sends a `POST` request to `/api/auth/sync` with the Bearer token. The server's `requireAuth` middleware verifies the Firebase token using `firebase-admin`. Upon successful validation, the server calls `getOrCreateUser()` to fetch the existing user profile or create a new one using the Firebase UID, email, and name.
- **Result:** The client receives the PostgreSQL user object and sets the `currentUser` state.

### `/api/data`
- **Purpose:** Fetches the user's financial entities (expenses and investments).
- **Process:** Upon successful user synchronization, the client sends a `GET` request to `/api/data`. The server queries the Cloud SQL database for all `expenses` and `investments` linked to the authenticated user's internal integer `userId`.
- **Result:** The client receives the user's financial arrays and sets the local `expenses` and `investments` states.

## 3. Client-Side State and Re-calculations

FinSight uses a reactive, state-driven architecture in React. Rather than storing derived metrics in the database, the application calculates them on-the-fly using React's `useMemo` hooks. This ensures the UI remains extremely fast and always in sync with the underlying data.

### The `personalFinanceData` Object
The core of FinSight's logic revolves around the `personalFinanceData` object, which is calculated at the root level in `App.tsx`:

```tsx
const personalFinanceData: PersonalFinanceData = useMemo(() => 
  calculatePersonalFinanceData(
    expenses, 
    investments, 
    currentUser?.monthlyIncome || 0, 
    investmentCategories, 
    currentUser?.incomeTaxRate || 0, 
    currentUser?.city
  ), 
  [expenses, investments, currentUser?.monthlyIncome, investmentCategories, currentUser?.incomeTaxRate, currentUser?.city]
);
```

- **Dependencies:** The `useMemo` hook listens to core states (`expenses`, `investments`, and user profile details).
- **Reactivity:** Whenever a user adds an expense, logs an investment, or updates their profile, one of the dependency arrays changes. React automatically re-invokes `calculatePersonalFinanceData`.
- **Propagation:** The newly calculated `personalFinanceData` is passed down as a prop to child components (e.g., `Dashboard`, `InvestmentPortfolio`, `PersonalInflationCalculator`). These components immediately re-render to reflect the updated net worth, savings rate, and inflation metrics.

### Granular Re-calculations (`InvestmentPortfolio.tsx`)
Beyond global state, individual components use `useMemo` (or IIFEs when conditional execution is needed) for localized heavy computations. For example, in the Portfolio section:

- **`historicalData`:** Calculates the timeline of portfolio growth and inflation impact. It recalculates only when the `investments` array or the global `inflationForCalc` changes.
- **`sortedItems` & `categoryMetrics`:** Computes derived financial metrics (like CAGR and Real Return) per category and handles table sorting.

## 4. Local vs. Remote State
While core financial data is fetched from the PostgreSQL database, certain user-specific preferences or transient data (like Savings Goals in the Dashboard) are persisted in the browser's `localStorage`. These are loaded synchronously via a `useEffect` hook and updated simultaneously in React state and local storage when modified. This hybrid approach allows for immediate UI feedback for non-critical data.

## Summary
1. **Firebase** handles secure identity and issues ID tokens.
2. **Express Server + Drizzle ORM** validates tokens, provisions users, and queries PostgreSQL.
3. **React State (`App.tsx`)** orchestrates data fetching and acts as the single source of truth.
4. **`useMemo` Hooks** ensure that complex financial algorithms run efficiently and reactively update the UI whenever foundational data changes.

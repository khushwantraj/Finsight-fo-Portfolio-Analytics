# FinSight Database Schema & Security Architecture

> **Architecture Decision Note**: Project `elaborate-port-smbw7` permanently uses **Firebase Authentication + Cloud Firestore Enterprise** (`firebase-applet-config.json`, database ID `ai-studio-remixfinsightyou-508c92bf-6700-4d2f-b3de-225b8c024ff3`). Cloud SQL is not provisioned or used.

---

## 1. Firestore Document Hierarchy (`firebase-blueprint.json`)
All user records are strictly isolated under the authenticated user's UID:

### `/users/{userId}` (`UserProfile`)
| Field | Type | Constraints |
|---|---|---|
| `uid` | `string` | Required, immutable, `== request.auth.uid == userId`, `^[a-zA-Z0-9_\-]+$` (1..128) |
| `name` | `string` | Required, 1..100 chars |
| `email` | `string` | Required, valid email, `== request.auth.token.email` |
| `picture` | `string` | Optional, max 512 chars |
| `referralCode` | `string` | Required, immutable after create, `^[A-Z0-9_\-]+$` (4..32) |
| `incomeTaxRate` | `number` | Required, `0..100` |
| `monthlyIncome` | `number` | Required, `0..1,000,000,000` |
| `city` | `string` | Optional enum: `'Delhi' \| 'Mumbai' \| 'Bangalore' \| 'Kolkata' \| 'Other'` |
| `investmentCategories` | `string[]` | Required, array length `<= 30` |
| `budgets` | `map<ExpenseCategory, number>` | Required, `<= 20` allowed category keys |
| `createdAt` | `timestamp` | Required, `== request.time` on create, immutable |
| `updatedAt` | `timestamp` | Required, `== request.time` on create & update |

### `/users/{userId}/expenses/{expenseId}` (`ExpenseRecord`)
| Field | Type | Constraints |
|---|---|---|
| `id` | `string` | Required, immutable, `== expenseId`, valid ID |
| `ownerId` | `string` | Required, immutable, `== request.auth.uid == userId` |
| `name` | `string` | Required, 1..120 chars |
| `category` | `string` | Required, valid `ExpenseCategory` enum value |
| `amount` | `number` | Required, `0..1,000,000,000` |
| `date` | `string` | Required, `YYYY-MM-DD` (10 chars) |
| `createdAt` / `updatedAt` | `timestamp` | Server timestamps (`request.time`) |

### `/users/{userId}/investments/{investmentId}` (`InvestmentRecord`)
| Field | Type | Constraints |
|---|---|---|
| `id` | `string` | Required, immutable, `== investmentId`, valid ID |
| `ownerId` | `string` | Required, immutable, `== request.auth.uid == userId` |
| `name` | `string` | Required, 1..120 chars |
| `type` | `string` | Required, 1..64 chars |
| `symbol` | `string` | Optional, `<= 32` chars |
| `quantity` | `number` | Required, `0..1,000,000,000` |
| `purchasePrice` | `number` | Required, `0..1,000,000,000` |
| `currentPrice` | `number` | Required, `0..1,000,000,000` |
| `purchaseDate` | `string` | Required, `YYYY-MM-DD` |
| `lastRefreshed` | `string` | Optional, ISO string `<= 64` chars |
| `createdAt` / `updatedAt` | `timestamp` | Server timestamps (`request.time`) |

---

## 2. Security Rules Enforcement (`firestore.rules` & `security_spec.md`)
- **Default Deny**: Top-level `match /{document=**} { allow read, write: if false; }`.
- **No User Enumeration**: `allow list: if false;` on `/users/{userId}`.
- **Verified Email Requirement**: Writes (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
- **Relational Parent Existence**: Creating expenses or investments checks `exists(/databases/$(database)/documents/users/$(userId))`.
- **Action-Scoped Diffs**: Updates explicitly constrain mutable fields via `incoming().diff(existing()).affectedKeys().hasOnly([...])`.
- **Client Validation Gate**: `lib/firestoreValidation.ts` sanitizes and validates every payload prior to Firestore SDK calls (`services/firestoreService.ts`), tested via `firestore.rules.test.ts`.


---

## Phase 1 Extension: Client-Side Research IndexedDB Schema (2026-12-28)
Firestore collections and `firestore.rules` for FinSight Personal remain unchanged. FinSight Research persists locally in IndexedDB database `finsight_research_db_v1` (fallback `localStorage` key `finsight_research_local_v1`) containing `FundStrategy`, `FundShareClass`, `ExchangeListing`, `HistoricalNavSeries`, `InvestmentMandate` (with `versions`), `ResearchCollection` (with immutable `snapshots`), `ResearchDocument` (with `extractedEvidence`), `ImportBatch` (with rollback data), `historicalFx`, and `ResearchPreferences` (10 currencies). See `SECURITY_MASTER.md`.

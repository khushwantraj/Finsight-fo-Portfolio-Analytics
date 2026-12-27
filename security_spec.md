# FinSight Firestore Security Specification

## 1. Data Invariants (Master Source of Truth)
1. **Default Deny**: Every unmatched path in Firestore denies all reads and writes.
2. **Owner-Only PII Isolation**: `users/{userId}` stores `email` and financial profile fields. Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their profile. Blanket `list` on `/users` is forbidden.
3. **Master Gate Relational Sync**: Every document in `users/{userId}/expenses/{expenseId}` and `users/{userId}/investments/{investmentId}` requires:
   - The caller is signed in with a verified email (`request.auth.token.email_verified == true`) for writes.
   - `userId` and the sub-document ID pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length <= 128).
   - `ownerId == request.auth.uid == userId`.
   - On `create`, the parent `/users/{userId}` document MUST exist (`exists(...)`), preventing orphaned subcollection records.
4. **Immutable Identity & Timestamps**:
   - `uid`, `id`, `ownerId`, and `createdAt` can never change on `update`.
   - `createdAt == request.time` on `create`.
   - `updatedAt == request.time` on `create` and `update`.
5. **Action-Based Strict Updates**: Updates validate the full incoming document via `isValid[Entity](incoming())` AND restrict changed fields with `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
6. **Bounded Arrays & Maps**: `investmentCategories` is capped at `<= 30` items with first-element type validation when non-empty. `budgets` is a map capped at `<= 20` allowed `ExpenseCategory` keys.
7. **Secure List Queries**: `allow list` on `expenses` and `investments` checks `isOwner(userId) && resource.data.ownerId == request.auth.uid`, forcing client queries to scope by owner.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: `users/u1` create payload with extra `isAdmin: true` -> **PERMISSION_DENIED** (`hasOnly` rejects unknown key).
2. **Cross-User PII Read**: User `u2` calls `get` on `users/u1` -> **PERMISSION_DENIED** (`isOwner(userId)` fails).
3. **Unverified Email Spoof Write**: User with `email_verified: false` attempts `users/u1` create -> **PERMISSION_DENIED** (`isVerifiedOwner`).
4. **Owner ID Hijack on Expense Create**: User `u1` creates `users/u1/expenses/exp-1` with `ownerId: "u2"` -> **PERMISSION_DENIED**.
5. **Orphaned Expense Create**: User `u1` creates `users/u1/expenses/exp-1` before `users/u1` exists -> **PERMISSION_DENIED** (`exists(parent)` fails).
6. **Path ID Poisoning**: User `u1` creates expense with ID containing spaces or > 128 chars -> **PERMISSION_DENIED** (`isValidId`).
7. **Client-Forged Timestamp**: Expense create with `createdAt` set to a past timestamp instead of `request.time` -> **PERMISSION_DENIED**.
8. **Immutable Field Mutation**: Expense update attempting to alter `ownerId` or `createdAt` -> **PERMISSION_DENIED**.
9. **Value Poisoning on Update**: Expense update setting `amount: "100"` (string) or `amount: -50` -> **PERMISSION_DENIED** (`isValidExpense`).
10. **Shadow Update on Investment**: Investment update adding undocumented field `verified: true` -> **PERMISSION_DENIED** (`affectedKeys().hasOnly(...)` + `isValidInvestment`).
11. **Unbounded Category Array Attack**: User profile update sending `investmentCategories` with 31 entries -> **PERMISSION_DENIED** (`size() <= 30`).
12. **Blanket Collection Scraping**: User `u2` lists `users/u1/expenses` without ownership -> **PERMISSION_DENIED** (`isOwner(userId) && resource.data.ownerId == request.auth.uid`).

## 3. Red Team Audit / Conflict Report
| Collection | Identity Spoofing | State Shortcutting | Resource Poisoning | Value Poisoning | PII Isolation | Query Trust |
| --- | --- | --- | --- | --- | --- | --- |
| `/users/{userId}` | PASS (`uid == auth.uid` immutable) | PASS (no client role/privilege field) | PASS (`isValidId`, bounded strings/list/map) | PASS (`isValidUserProfile` wraps update) | PASS (owner-only `get`, no `list`) | PASS (`allow list: if false`) |
| `/users/{userId}/expenses/{expenseId}` | PASS (`ownerId == userId == auth.uid`) | PASS (action `affectedKeys().hasOnly`) | PASS (`isValidId`, bounded strings/amount) | PASS (`isValidExpense` wraps update) | PASS (owner-only) | PASS (`resource.data.ownerId == auth.uid`) |
| `/users/{userId}/investments/{investmentId}` | PASS (`ownerId == userId == auth.uid`) | PASS (action `affectedKeys().hasOnly`) | PASS (`isValidId`, bounded strings/numbers) | PASS (`isValidInvestment` wraps update) | PASS (owner-only) | PASS (`resource.data.ownerId == auth.uid`) |

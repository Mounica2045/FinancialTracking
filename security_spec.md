# FinTrack Firestore Security Specification

## Data Invariants
1. Every financial record (`incomes`, `expenses`, `subscriptions`, `budgets`, `savingsGoals`, `notifications`) MUST live under `/users/{userId}/...` and have `userId == request.auth.uid == userId` path segment.
2. Parent user document `/users/{userId}` MUST exist before creating any subcollection document (`Master Gate`).
3. Every write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
4. `createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`) and must equal `request.time` on create. `updatedAt` must equal `request.time` on create and update.
5. `userId` / `uid` is immutable after creation.
6. All string fields enforce explicit `.size()` bounds; all document IDs match `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`.
7. Completed savings goals (`status == 'COMPLETED'`) are terminal and locked against subsequent updates.
8. All `allow list` rules strictly evaluate `resource.data.userId == request.auth.uid` without `get()`/`exists()` calls.

## Dirty Dozen Adversarial Payloads (Must All Be Denied)
1. **Cross-User Read**: User B attempts `get` on `/users/userA`.
2. **Cross-User Subcollection List**: User B attempts `list` on `/users/userA/expenses`.
3. **Identity Spoofing on Create**: User A creates `/users/userA/incomes/inc1` with `userId: "userB"`.
4. **Shadow / Ghost Field Injection**: User A creates `/users/userA/expenses/exp1` with extra field `isAdmin: true`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA/budgets/b1`.
6. **Negative / Zero Financial Amount**: User A creates `/users/userA/incomes/inc2` with `amount: -500`.
7. **ID Poisoning**: User A writes to `/users/userA/expenses/../../other` or a 200-char ID.
8. **String Overflow (DoW)**: User A creates `/users/userA/expenses/exp2` with 2,000-char `notes`.
9. **Timestamp Forgery**: User A creates `/users/userA/incomes/inc3` with client-supplied past `createdAt`.
10. **Immutable Field Mutation**: User A updates `createdAt` or `userId` on an existing expense.
11. **Terminal State Violation**: User A attempts to update a `savingsGoals` document whose existing `status == 'COMPLETED'`.
12. **Orphaned Subcollection Write**: User A creates `/users/userA/incomes/inc4` before `/users/userA` parent profile document exists.

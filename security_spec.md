# PerpLens Firestore Security Specification

## 1. Data Invariants
1. Every `/users/{userId}` document contains personal PII (`email`, `displayName`) and can ONLY be read (`get`) or written (`create`, `update`) by an authenticated, email-verified user where `userId == request.auth.uid` and `data.uid == request.auth.uid`. Blanket `list` on `/users` is denied.
2. Every `/users/{userId}/journal/{entryId}` document requires an existing parent `/users/{userId}` document whose `uid == request.auth.uid` (Master Gate), `ownerUid == request.auth.uid`, and path IDs validated with `isValidId`.
3. `createdAt` and `updatedAt` MUST match `request.time` on `create`; `createdAt` and identity keys (`uid`, `ownerUid`, `id`) are immutable on `update`.
4. Journal outcomes are terminal-state locked: once `status` transitions out of `'OPEN'` (`'TP2'`, `'TP1_BE'`, `'SL'`, `'EXPIRED'`), no client update can alter the record.
5. All `list` queries on `/users/{userId}/journal` explicitly enforce `resource.data.ownerUid == request.auth.uid` and `userId == request.auth.uid`.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. **Unauthenticated read on `/users/{uid}`** -> DENIED (`request.auth == null`).
2. **Cross-user PII read on `/users/{otherUid}`** -> DENIED (`userId != request.auth.uid`).
3. **Blanket list scraping on `/users`** -> DENIED (no `allow list` on `/users`).
4. **Unverified email write (`email_verified: false`)** -> DENIED (`isVerifiedUser()` fails).
5. **Shadow field injection on `/users/{uid}` (`isAdmin: true` or `role: 'admin'`)** -> DENIED (`keys().hasOnly(...)` rejects ghost fields).
6. **Oversized watchlist array (>100 items or non-string first element)** -> DENIED (`watchlist.size() <= 100` & element string check).
7. **Client-forged `createdAt` or `updatedAt` timestamp** -> DENIED (`createdAt == request.time` & `updatedAt == request.time`).
8. **Orphaned journal entry creation when parent `/users/{uid}` does not exist** -> DENIED (Master Gate `exists`/`get` fails).
9. **Identity spoofing (`ownerUid` != `request.auth.uid`) in journal entry** -> DENIED (`isValidJournalEntry` fails).
10. **Path ID poisoning (>128 chars or invalid chars like `bad/id` or 1.5KB slug)** -> DENIED (`isValidId` regex + size guard).
11. **Re-opening or mutating a closed journal trade (`status: 'SL'` -> `'TP2'`)** -> DENIED (Terminal State Lock `existing().status == 'OPEN'`).
12. **Type/value poisoning on journal update (`entryPrice` overwritten with string or extra field added)** -> DENIED (`isValidJournalEntry` + `affectedKeys().hasOnly(...)`).

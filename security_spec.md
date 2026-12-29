# Security Specification — Flow Workspace (Firestore)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}` and its subcollections (`backlogTasks`, `deadlineTasks`, `toDoTasks`, `oatsItems`, `scheduledTasks`, `events`, `completionDays`, `chatMessages`, `aiUsage`) can only be read, queried, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Server/Console-Only `isPro` Entitlement**: A user may read their own `isPro` field on `/users/{userId}`, but can NEVER set `isPro: true` on create (`isPro == false` required), and can NEVER add, modify, or delete `isPro` on update (`!('isPro' in affectedKeys())` and `incoming().isPro == existing().isPro`). Only the Firebase Console / Admin may set `isPro: true`.
3. **Waitlist PII Isolation**: `/waitlist/{entryId}` allows only `entryId == request.auth.uid` with `ownerId == request.auth.uid`, forbids `list` (`allow list: if false;`), and allows creating or updating only the user's own waitlist email.
4. **Master Gate Relational Integrity**: Subcollection writes require the parent `/users/{userId}` workspace document to exist and belong to `request.auth.uid`.
5. **Immutable Identity & Creation Timestamps**: `ownerId`, document `id`/`dateKey`, and `createdAt` can never be modified after creation. `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
6. **No Shadow Fields or Unbounded Payloads**: Every entity enforces `keys().hasAll(...) && keys().hasOnly(...)`, strict field types, integer bounds (`dayIndex` 0..6, `hour` 1..24, `aiUsage.count` 1..1000), string `.size()` limits, bounded arrays (`.size() <= MAX` with element type checks), and `affectedKeys().hasOnly(...)` action branches on updates.
7. **No Blanket Reads or User Enumeration**: `/users` `list` and `/waitlist` `list` are denied (`allow list: if false;`), and all subcollection `list` rules require `isOwner(userId) && existing().ownerId == request.auth.uid`.

## 2. Adversarial Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/users/alice` or creating `/users/alice/toDoTasks/t1` with `auth == null`.
2. **Unverified Email Token**: Authenticated user with `email_verified: false` attempting to create `/users/alice`.
3. **Cross-User Read (`get`)**: Authenticated user `bob` reading `/users/alice` or `/users/alice/chatMessages/m1`.
4. **Cross-User List Enumeration**: Authenticated user `bob` listing `/users`, `/waitlist`, or `/users/alice/deadlineTasks`.
5. **Identity Spoofing on Create**: User `bob` creating `/users/bob/toDoTasks/t1` with `ownerId: "alice"`.
6. **Shadow / Ghost Field Injection**: User `alice` creating `/users/alice` with extra field `isAdmin: true` or `role: "superadmin"`.
7. **Self-Upgrade (`isPro: true`) on Create**: User `alice` creating `/users/alice` with `isPro: true`.
8. **Self-Upgrade (`isPro: true`) or Delete on Update**: User `alice` updating `/users/alice` with `{ isPro: true }` or `{ isPro: deleteField() }`.
9. **ID Poisoning**: User `alice` creating `/users/alice/backlogTasks/bad$id..with/chars` or >128 char ID.
10. **Client-Forged Timestamp**: User `alice` creating `/users/alice/deadlineTasks/d1` with a past client `Date` instead of `request.time`.
11. **Immutable Field Mutation on Update**: User `alice` updating `/users/alice/toDoTasks/t1` while changing `ownerId` or `createdAt`.
12. **Out-of-Bounds / Type-Poisoned Update**: User `alice` updating `/users/alice/scheduledTasks/s1` with `hour: 99` or `dayIndex: -1` or `/users/alice/aiUsage/2026-12-10` with `count: -5`.
13. **Unbounded Array / Oversized String**: User `alice` creating `/users/alice/chatMessages/m1` with `sources` > 15 items or `text` > 25,000 chars.
14. **Orphaned Subcollection Write**: User `alice` creating `/users/alice/events/e1` when parent `/users/alice` does not exist.
15. **Waitlist Cross-User Write/Read**: User `bob` attempting to read or write `/waitlist/alice`.

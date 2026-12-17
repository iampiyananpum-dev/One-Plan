# Security Specification — OnePlan สะเดา Shared Survey Database

## 1. Data Invariants
1. **Verified Authentication Required**: Every read (`get`, `list`), create, update, and delete on `/surveys/{surveyId}` requires an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`), protecting sensitive citizen PII (`nationalId`, `phone`, `address`, household finances).
2. **Workspace Scoping**: Every document belongs to `workspaceId == 'sadao-oneplan-2569'`, and `allow list` explicitly checks `resource.data.workspaceId == 'sadao-oneplan-2569'`.
3. **Path Variable & ID Integrity**: `surveyId` must match `^[a-zA-Z0-9_\-]+$` (max 128 chars), and `incoming().id == surveyId`.
4. **Identity & Temporal Integrity**:
   - On create: `createdByUid == request.auth.uid`, `updatedByUid == request.auth.uid`, `createdAt == request.time`, `updatedAt == request.time`.
   - On update: `id`, `workspaceId`, `createdByUid`, and `createdAt` are strictly immutable; `updatedByUid == request.auth.uid` and `updatedAt == request.time`.
5. **Strict Schema & Size Bounds**: No unapproved shadow/ghost fields (`hasAll` + `hasOnly`), bounded string `.size()`, bounded array sizes (`vulnerabilities <= 3`, `children <= 30`, aspect `partners <= 30`), and bounded numeric values.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Read**: `get(/surveys/rec-1)` when `request.auth == null`.
2. **Unverified Email Write**: `create(/surveys/rec-1)` when `request.auth.token.email_verified == false`.
3. **Spoofed Creator UID**: `create(/surveys/rec-1)` with `createdByUid: 'someone-else'`.
4. **Client-Forged Timestamp on Create**: `create(/surveys/rec-1)` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
5. **Immutable `createdAt` Tampering on Update**: `update(/surveys/rec-1)` modifying `createdAt`.
6. **Immutable `createdByUid` Tampering on Update**: `update(/surveys/rec-1)` modifying `createdByUid`.
7. **Shadow / Ghost Field Injection**: `create` or `update` including `{ isAdmin: true }` or `{ secretFlag: 1 }`.
8. **ID Poisoning**: Document path `/surveys/bad..id..with$$chars` or a 1,500-char `surveyId` or `incoming().id != surveyId`.
9. **Wrong Workspace Hijack**: `create(/surveys/rec-1)` with `workspaceId: 'other-workspace'`.
10. **Vulnerability Array Limit Bypass**: `create` or `update` with 4+ entries in `vulnerabilities` (max 3).
11. **Oversized String / Resource Exhaustion**: `vulnerabilityNarrative` exceeding `2000` characters or `fullName` exceeding `150` characters.
12. **Unscoped List Query**: `list(/surveys)` without `where('workspaceId', '==', 'sadao-oneplan-2569')` or unauthenticated `list(/surveys)`.

## 3. Shared Workspace Staff Directory (`/workspace_settings/{workspaceId}`)
- Only `workspaceId == 'sadao-oneplan-2569'` is readable or writable by verified signed-in users (`isVerifiedSignedIn()`).
- Enforces strict keys (`workspaceId`, `updatedAt`, `updatedByUid`, `updatedByEmail`, `mentorsByUnit`, `surveyors`), server timestamp `updatedAt == request.time`, `updatedByUid == request.auth.uid`, exact 4 operational unit keys in `mentorsByUnit` (max 50 entries each), and max 30 entries in `surveyors`. Deletes are denied.

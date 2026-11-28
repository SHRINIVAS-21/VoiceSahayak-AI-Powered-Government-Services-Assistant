# VoiceSahayak Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants & Master Source of Truth

- **Master Source of Truth**: `/users/{userId}` owns all citizen records.
- **Subcollections**:
  - `/users/{userId}/applications/{applicationId}` — requires parent `/users/{userId}` to exist on `create` (Master Gate).
  - `/users/{userId}/complaints/{complaintId}` — requires parent `/users/{userId}` to exist on `create` (Master Gate).
  - `/users/{userId}/recentQueries/{queryId}` — requires parent `/users/{userId}` to exist on `create` (Master Gate).
- **Strict Identity & Email Verification**: All writes require `request.auth != null && request.auth.token.email_verified == true`, path `userId == request.auth.uid`, and incoming `uid == request.auth.uid`.
- **No Blanket Reads / PII Isolation**: Every `get` and `list` requires `isOwner(userId)` and `list` additionally checks `resource.data.uid == request.auth.uid` without `get()`/`exists()` inside `allow list`.
- **Immutable Fields**: `uid` and `createdAt` can never be mutated on update.
- **Temporal Integrity**: `createdAt == request.time` on `create`, `updatedAt == request.time` on `create` and `update`.
- **Terminal State Locking**:
  - `applications` in terminal state `'Approved / Benefit Active'` cannot be updated further.
  - `complaints` in terminal state `'Escalated / Resolved'` cannot be updated further.
- **Total Array Guarding**: `checkedDocumentIds` (<= 20 strings), `requiredAttachments` (<= 15 strings), `submissionSteps` (<= 15 strings) all validate size and element type.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on User Create**: Authenticated user `uid_A` creates `/users/uid_B` with `{ uid: "uid_B", ... }`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` writes to `/users/uid_A`.
3. **Shadow Field Injection on Profile**: Owner creates `/users/uid_A` with extra ghost field `isAdmin: true`.
4. **Orphaned Application Write (Master Gate Bypass)**: Owner creates `/users/uid_A/applications/app_1` when parent `/users/uid_A` does not exist.
5. **Cross-User PII Read**: User `uid_B` attempts `get` or `list` on `/users/uid_A/applications`.
6. **ID Poisoning Attack**: Owner creates `/users/uid_A/applications/invalid..$$id` or >128-char ID.
7. **Timestamp Forgery on Create**: Owner creates `/users/uid_A/recentQueries/q1` with client-forged `createdAt` instead of `request.time`.
8. **Immutable Field Mutation**: Owner updates `/users/uid_A/applications/app_1` attempting to alter `uid` or `createdAt`.
9. **Value Poisoning on Allowed Key**: Owner updates `applications/app_1` setting `portalReferenceId` to a 500-char string or non-string boolean.
10. **Terminal State Violation**: Owner attempts to update an application already in `'Approved / Benefit Active'` or complaint already in `'Escalated / Resolved'`.
11. **Array Flood Attack**: Owner submits `checkedDocumentIds` with 25 elements (>20 cap) or non-string first element `[123]`.
12. **Blanket Catch-All Unprotected Collection**: Any user attempts read/write on `/unlisted_collection/doc1`.

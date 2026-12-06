# LIFEOS Firestore Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **Strict User Ownership**: Every document under `/users/{uid}` and its subcollections belongs exclusively to `uid`. No other user—including a future family owner—can read, list, create, update, or delete any document under `/users/{uid}`.
2. **Identity Integrity**: Every document's embedded `uid` field must equal both the path `{uid}` and `request.auth.uid`.
3. **Immutable Ownership & Creation Time**: On `update`, `uid` and `createdAt` are strictly immutable (`incoming().uid == existing().uid && incoming().createdAt == existing().createdAt`).
4. **Server-Enforced Timestamps**: `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on both `create` and `update`.
5. **No Shadow Fields**: `create` enforces exact required/allowed key sets via `hasAll` + `hasOnly`, and `update` uses action-based `affectedKeys().hasOnly(...)`.
6. **Bounded Strings & Arrays**: Every string has an explicit `.size()` ceiling, every array has a `.size()` ceiling and element type check, and every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars).
7. **Default Deny**: Any unmatched collection or path is explicitly denied (`allow read, write: if false`).

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Profile Read**: Unauthenticated client calls `get(/users/alice)`. Expected: `PERMISSION_DENIED`.
2. **Cross-User Task Read**: Authenticated user `bob` calls `get(/users/alice/tasks/t1)`. Expected: `PERMISSION_DENIED`.
3. **Cross-User Collection List**: Authenticated user `bob` queries `list(/users/alice/tasks)`. Expected: `PERMISSION_DENIED`.
4. **UID Spoofing on Create**: Authenticated user `bob` writes `/users/alice/tasks/t1` with `uid: "bob"`, or writes `/users/bob/tasks/t1` with `uid: "alice"`. Expected: `PERMISSION_DENIED`.
5. **Shadow Field Injection ("Ghost Field")**: Authenticated user `alice` creates `/users/alice` with an extra undeclared field `isAdmin: true` or `isVerified: true`. Expected: `PERMISSION_DENIED`.
6. **Oversized Document ID Poisoning**: Authenticated user `alice` writes `/users/alice/tasks/<200-char-invalid-id!@#>` violating `isValidId`. Expected: `PERMISSION_DENIED`.
7. **Backdated Timestamp Spoofing**: Authenticated user `alice` creates `/users/alice/tasks/t1` with a client-forged `createdAt` instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: Authenticated user `alice` updates `/users/alice/tasks/t1` attempting to modify `createdAt` or `uid`. Expected: `PERMISSION_DENIED`.
9. **Invalid Enum Value Poisoning**: Authenticated user `alice` writes a task with `priority: "super_mega_urgent"` or `status: "hacked"`. Expected: `PERMISSION_DENIED`.
10. **Oversized String / Array Exhaustion**: Authenticated user `alice` writes `/users/alice` with `roles` array of 25 items or `displayName` of 500 characters. Expected: `PERMISSION_DENIED`.
11. **Settings Subcollection Path Injection**: Authenticated user `alice` attempts to write `/users/alice/settings/arbitraryDoc` not defined in the schema. Expected: `PERMISSION_DENIED`.
12. **Terminal State Bypass on Wage Entry**: Authenticated user `alice` writes negative `amountAgreedMinor: -500` or invalid 4-letter currency `"USDD"`. Expected: `PERMISSION_DENIED`.

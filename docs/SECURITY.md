# LIFEOS Security & Privacy Architecture

## 1. Firestore Security Rules (`firestore.rules`)
- **Default Deny**: `match /{document=**} { allow read, write: if false; }` denies everything not explicitly permitted.
- **Strict User & Finance Isolation**: All collections under `/users/{uid}/**` (including `financeTransactions`, `financeBudgets`, `financeSavings`, `financeBills`, `financeAssets`) are readable and writable solely by `request.auth.uid == uid`. Family members cannot access private user tasks, journals, or finances.
- **Family & Child RBAC**: `/families/{familyId}` restricts shared calendars/chores/groceries to `memberUids`, restricts child profiles and reward approvals to `guardianUids`, and prevents teens/non-guardians from altering family membership or invites (`usedByUid == null` single-use enforcement).
- **Schema & ID Hardening**: Document IDs validate against `^[a-zA-Z0-9_-]+$` (`1..128`), bounds/enums are validated, and `uid`/`createdAt` are immutable.

## 2. Server, AI Privacy & Secret Handling
- Server secrets (`GEMINI_API_KEY`, `FAMILY_INVITE_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PRIVATE_KEY`, `CRON_SECRET`) are strictly server-only; `server.ts` aborts startup if any secret is prefixed with `VITE_`.
- `/api/*` endpoints verify Firebase ID tokens via `firebase-admin`, enforce origin-restricted CORS, rate limiting (`429` with `Retry-After`), CSP headers, and Zod payload limits.
- AI prompts exclude Finance data, Spiritual data (unless enabled), Journals (unless toggled on), and Child profiles (`aiAllowed: false`), use anti-prompt-injection delimiters, and require user preview confirmation before any write.
- Optional Finance/Journal/Child Mode PINs use per-user random salts hashed with SHA-256 (`crypto.subtle.digest`).

## 3. Rotating Keys & Reporting Issues
- Rotate `GEMINI_API_KEY`, `FAMILY_INVITE_SECRET`, or Firebase service account credentials in your host secret manager and redeploy (`firebase deploy` / Vercel / Cloud Run); active invite codes expire within 72 hours.
- Report security issues privately to the repository maintainers before public disclosure.

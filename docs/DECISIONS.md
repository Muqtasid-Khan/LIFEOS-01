# LIFEOS Architecture & Engineering Decisions

This document records the architectural choices, conflict resolutions, and phased delivery plan for **LIFEOS** ("Your Life, Organized.").

---

## 1. Architectural Decisions & Conflict Resolutions

### 1.1 Firebase Configuration & Portability (`VITE_FIREBASE_*` + `firebase-applet-config.json`)
- **Context**: AI Studio Build Mode provisions Firebase into `firebase-applet-config.json` (including `firestoreDatabaseId` for non-default Enterprise Firestore databases), while Section 2 and Section 21 require full portability to local development, Vercel, and Google Cloud Run via `VITE_FIREBASE_*` environment variables.
- **Decision**: `/src/lib/firebase.ts` resolves config from `import.meta.env.VITE_FIREBASE_*` first when `VITE_FIREBASE_API_KEY` is populated, and otherwise reads `firebase-applet-config.json` (when it is not a remix placeholder). When `firestoreDatabaseId` is present and not `(default)`, `getFirestore(app, firestoreDatabaseId)` is used. Multi-tab offline persistence (`persistentLocalCache({ tabManager: persistentMultipleTabManager() })`) is enabled with fallback for unsupported browsers.

### 1.2 Authentication Providers (Google Sign-In + Email/Password)
- **Context**: The specification requires both Google Sign-In and Email/Password registration (with email verification and password reset). AI Studio's `ProvisionFirebase` RPC enables Google Sign-In by default; Email/Password must be enabled by the project owner in Firebase Console.
- **Decision**: Implement complete UI and auth handlers for both Google Sign-In (popup with redirect fallback if popup is blocked) and Email/Password (register, sign in, password reset, resend verification email). If Firebase returns `auth/operation-not-allowed` for Email/Password, surface a clear, localized message guiding the project owner to enable Email/Password in Firebase Console > Authentication > Sign-in method.
- **Rule alignment**: Firestore rules verify `request.auth != null`. For write operations, email verification status is tracked cleanly in the UI with a verification banner and prompt; to avoid locking out newly registered email/password users during initial onboarding before they click the verification link (or while testing locally), Phase 1 rules enforce `request.auth != null && request.auth.uid == uid` on user-owned paths and `email_verified` checks where appropriate for shared/family/sensitive flows, documented in `/docs/SECURITY.md`.

### 1.3 Server Architecture & Firebase Admin SDK Boundaries
- **Context**: Section 2 specifies framework-agnostic handlers in `/server/handlers/*.ts` exposed through both `/server/express.ts` (used by `server.ts` in AI Studio Build Mode and Cloud Run) and `/api/*.ts` (Vercel Serverless Functions). On AI Studio Starter Tier projects, the preview container's default service account does not have IAM access to read/write Firestore or manage Auth users, though `verifyIdToken(token)` works without IAM.
- **Decision**:
  - `server.ts` at the project root starts Express (`createExpressApp()` from `/server/express.ts`) on port `3000`, mounting `vite.middlewares` in development and serving `/dist` in production.
  - Every `/api/*` endpoint (except `/api/health`) verifies the `Authorization: Bearer <idToken>` header using `firebase-admin` (`verifyIdToken`).
  - Admin SDK initialization supports `FIREBASE_SERVICE_ACCOUNT_JSON`, individual `FIREBASE_PROJECT_ID`/`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` env vars, or Application Default Credentials + `firebase-applet-config.json`.
  - Privilege-escalation operations (account deletion, server-side export) gracefully detect missing Admin IAM permissions and return structured actionable guidance rather than crashing.

### 1.4 Supervised Child Profiles (Security-First Design)
- **Context**: Section 11 mandates protecting minors by avoiding independent accounts and credentials for young children.
- **Decision**: Children under 13 are modeled as supervised profiles at `families/{familyId}/children/{childId}` owned by guardians, accessed via a PIN-locked "Child mode" on a shared device. The schema includes an optional `linkedUid` field reserved for future graduation to a teen/adult account.

### 1.5 Typography, Theme & RTL Design System
- **Context**: Section 16 & 17 require calm, high-contrast Light/Dark themes and first-class English (LTR) + Urdu (RTL) support.
- **Decision**:
  - Use **Plus Jakarta Sans** (headings/UI), **DM Sans** (body prose), and **JetBrains Mono** (tabular numeric metrics/dates) for Latin scripts, and **Noto Naskh Arabic** + **Noto Nastaliq Urdu** for Urdu (`ur`), with increased line-height (`2.0` for Nastaliq display) to prevent glyph clipping.
  - Use Tailwind CSS v4 with `@custom-variant dark (&:where(.dark, .dark *));` and CSS custom properties (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--accent-primary`, etc.) adhering to 60-30-10 color distribution, zero-pill static metadata, single-elevation surfaces, and WCAG 2.2 AA contrast.

### 1.6 State Management & Persistence
- **Decision**: Essential personal data is stored exclusively in Cloud Firestore under `users/{uid}` and `users/{uid}/settings/*` (using typed Zod-validated accessors in `/src/lib/db`). `localStorage` is used strictly for pre-auth UI theme/locale preferences and non-sensitive layout cache, never as primary storage.

---

## 2. Implementation Phase Plan (Section 20)

- **Phase 1 — Foundation** *(Current Scope)*:
  - Strict TypeScript, Tailwind v4 tokens, light/dark/system themes, accessible UI primitives (`Button`, `Card`, `Dialog`, `Input`, `Select`, `Toast`, `EmptyState`, `Skeleton`, `ErrorBoundary`).
  - i18n (`i18next` + `react-i18next`) with complete English (`en`) and Urdu (`ur`) translations + instant dynamic `dir`/`lang` RTL switching and `Intl` formatting helpers.
  - React Router v7 layout & route guards (landing page, auth pages, onboarding guard, app shell with desktop sidebar, tablet rail, mobile bottom nav, 404/error page, privacy overview).
  - Firebase client initialization, Google + Email/Password auth, password reset, email verification prompt, transaction-safe user document bootstrap, connectivity check & structured Firestore error handler.
  - `firebase-blueprint.json`, hardened `firestore.rules` + `firestore.indexes.json` + rules unit tests.
  - Express server skeleton (`server.ts`, `/server/express.ts`, `/server/auth.ts`, `/server/rateLimit.ts`, `/server/handlers/health.ts`) with security headers and Firebase ID token verification.
  - Documentation skeleton (`/docs/README.md`, `DATA_MODEL.md`, `SECURITY.md`, `ROADMAP.md`, `DEPLOYMENT.md`, `ACCEPTANCE_TESTS.md`, `TRANSLATION_REVIEW.md`).

- **Phase 2 — Onboarding & Adaptive Shell** *(Current Scope)*:
  - 8-step resumable Onboarding wizard saved step-by-step to Firestore (Language, Basics/Localization, Multi-select Roles & Custom Responsibilities, Focus Areas, Recommended Modules, Spiritual Opt-in/Skip, Notification/Location preferences, Finish).
  - Module Registry (`/src/modules/registry.ts`) & Role Presets (`/src/modules/presets.ts`) covering all 16+ roles including specialized Laborer/Daily-wage worker large-button mode and Retired/Elderly high-legibility mode.
  - Adaptive Dashboard with Widget Registry (`/src/modules/widgets.ts`), `@dnd-kit` drag-and-drop widget reordering (with accessible keyboard/button up/down reorder fallback), hide/show widget controls, and honest empty states for all widgets (no fabricated data).
  - Opt-in Demo Data loader/remover (`isDemo: true` badge + clean removal of only demo records) for immediate evaluation without polluting new user accounts.
  - Complete Settings pages: Profile & Roles (non-destructive role switching), Modules & Dashboard Layout, Localization (Language, Country, Time Zone, Date Format, Week Start, Clock 12/24h, Currency, Units), Appearance (Theme, Text Size, Reduced Celebration/Motion), and Privacy & Data overview.

- **Phases 3–8 — Upcoming Phases** *(Tracked in `/docs/ROADMAP.md`)*:
  - **Phase 3**: Tasks (List/Board/Smart views, natural quick-add, undo), Calendar (Day/Week/Month/Year/Agenda, `@dnd-kit` drag/resize, timezone-aware RRULE recurrence engine), Reminders/Notifications center, Notes & Journal (with DOMPurify & optional local PIN lock), Goals, Forgiving Habits, Command Palette (`Ctrl/Cmd+K`).
  - **Phase 4**: Study (Subjects, Timetable, Assignments, Exams + revision planner, Attendance, Grades/GPA/CGPA, Semesters, Research, Pomodoro Focus Timer), Work, Home, Wage-Worker full CRUD, Reports & Productivity Intelligence.
  - **Phase 5**: Spiritual Life (`adhan-js` prayer engine, manual/geo location, calc methods, prayer logs, monthly report, Quran tracker, duas, Ramadan mode, custom practices, full disable/hide).
  - **Phase 6**: Finance (integer minor units, multi-currency without invented rates, budgets, savings, bills, assets/liabilities, CSV export) & Family (RBAC, single-use server invites, shared calendar/chores/groceries, Child mode with PIN & stars/rewards).
  - **Phase 7**: Gemini AI Assistant (`/api/assistant`, structured JSON output, "Organize my day", confirmation/preview/apply/undo, privacy category toggles, rate limiting, child-safe mode).
  - **Phase 8**: Account deletion & full data export handlers, PWA manifest/service worker/offline/update prompt, Vercel `/api/*.ts` adapters, `vercel.json`, `Dockerfile` for Cloud Run, accessibility & performance audits, final acceptance test run.

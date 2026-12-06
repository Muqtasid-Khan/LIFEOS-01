# LIFEOS — Your Life, Organized.

LIFEOS is an adaptive, privacy-first personal operating system for everyday life. Its layout, navigation, modules, and dashboard widgets adapt to each person's real roles and responsibilities—including students, researchers, office employees, freelancers, business owners, homemakers, parents, daily-wage workers, and retirees—with full English (LTR) and Urdu (RTL) support.

## Architecture Overview

```
Browser (React 19 + TypeScript + Tailwind v4 + i18next + VitePWA)
  ├── Firebase Auth (Google Sign-In + Email/Password + Reset + Verification)
  ├── Cloud Firestore (Multi-tab offline persistence, hardened RBAC rules)
  └── HTTPS + Bearer ID Token ──▶ Express (/server/express.ts) or Vercel (/api/*.ts)
                                    ├── Token Verification (firebase-admin)
                                    ├── Origin CORS, Security Headers & Rate Limiter
                                    └── Gemini Structured Planner (/api/assistant)
```

## Project Structure

- `/src/app` — `AuthContext`, `UserContext`, `RouteGuards`, `AppLayout`
- `/src/components` — Accessible UI primitives, `CommandPalette`, `PWAInstallButton`, `PWAUpdatePrompt`
- `/src/features` — `auth`, `onboarding`, `dashboard`, `tasks`, `calendar`, `goals`, `habits`, `notes`, `notifications`, `reports`, `study`, `work`, `home`, `wage`, `spiritual`, `finance`, `family`, `assistant`, `settings`
- `/src/lib` — Firebase SDK wrapper, Zod-validated Firestore CRUD, `recurrence.ts`, `habits.ts`, `studyCalc.ts`, `prayerService.ts`, `financeCalc.ts`, `scheduleEngine.ts`, `i18n.ts`
- `/src/locales` — Complete `en/common.json` and `ur/common.json` (820+ mirrored keys)
- `/shared` — Shared Zod schemas and domain constants
- `/server` — Express server, Firebase Admin verification, rate limiting, Gemini 4 planner, framework-agnostic handlers, Vercel adapter
- `/api` — Vercel serverless adapters importing `/server/handlers/*`
- `/scripts/migrations` — Dry-run capable `schemaVersion` Firestore migration template
- `/tests` — Vitest unit tests and Firestore Emulator security rules suite
- `/docs` — Detailed architecture, data model, security, deployment, translation review, and acceptance test reports

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase web config (`VITE_FIREBASE_*` with `VITE_FIREBASE_OVERRIDE=true` when running outside AI Studio) and optional server keys (`GEMINI_API_KEY`, `FAMILY_INVITE_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON`).
3. Start development server on port 3000:
   ```bash
   npm run dev
   ```
4. Build, typecheck, lint rules, and run unit tests:
   ```bash
   npm run build
   npm run lint
   npm run lint:rules
   npm test
   ```
5. Start production server locally:
   ```bash
   npm start
   ```

> **Portability Note**: LIFEOS does not depend on any AI Studio preview URL or AI-Studio-only runtime API. See `/docs/DEPLOYMENT.md` for Firebase Console setup, Vercel deployment (`/api` + `vercel.json`), and Google Cloud Run deployment (`Dockerfile`).

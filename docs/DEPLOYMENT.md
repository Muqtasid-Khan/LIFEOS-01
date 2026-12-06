# LIFEOS Deployment Guide

## 1. Firebase Project Setup
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your project.
2. **Authentication > Sign-in method**:
   - Enable **Google**.
   - Enable **Email/Password** so users can register, sign in, verify emails, and reset passwords.
   - Under **Settings > Authorized domains**, add `localhost`, your Vercel domain, and your Cloud Run domain.
3. **Cloud Firestore**:
   - Create Firestore in your chosen region.
   - Deploy security rules and composite indexes:
     ```bash
     firebase deploy --only firestore
     ```
4. **Service Account (for external hosts like Vercel / Cloud Run)**:
   - Create a GCP service account with minimal roles (`Cloud Datastore User`, `Firebase Authentication Admin` for `/api/account/delete`).
   - Set `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) in your host's server environment.

## 2. Gemini AI Key Setup
- Obtain a Gemini API key from Google AI Studio and set `GEMINI_API_KEY` strictly on the server (never prefix with `VITE_`).
- Default model is `GEMINI_MODEL=gemini-4-hydrogen`. Without `GEMINI_API_KEY`, the app remains 100% functional and displays `"Assistant is not configured"`.

## 3. Vercel Deployment
1. Import the repository into Vercel with Framework Preset **Vite**, Build Command `npm run build`, Output Directory `dist`.
2. Add environment variables from `.env.example` (`VITE_FIREBASE_OVERRIDE=true`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN` as `<projectId>.firebaseapp.com`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, optional `VITE_FIREBASE_DATABASE_ID` or leave unset for `(default)`, plus server-only `FIREBASE_PROJECT_ID`, `GEMINI_API_KEY`, `FAMILY_INVITE_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `APP_ORIGIN`).
3. `vercel.json` configures SPA fallback rewrites while passing `/api/*` requests directly to `/api/**/*.ts` serverless functions (which reuse `/server/handlers/*`).
4. Optional scheduled push notifications can invoke a Vercel Cron target protected by `CRON_SECRET`.

## 4. Google Cloud Run Deployment
1. Build and deploy using the included `Dockerfile`:
   ```bash
   gcloud builds submit --tag gcr.io/<PROJECT_ID>/lifeos
   gcloud run deploy lifeos --image gcr.io/<PROJECT_ID>/lifeos --platform managed --port 3000 --allow-unauthenticated
   ```
2. Store `GEMINI_API_KEY`, `FAMILY_INVITE_SECRET`, and `FIREBASE_SERVICE_ACCOUNT_JSON` in Google Secret Manager and mount them as env vars on Cloud Run.

## 5. Firestore Backups & Schema Migrations
- Enable scheduled Firestore exports via `gcloud firestore export gs://<BUCKET_NAME>` and Point-in-Time Recovery (PITR) in the GCP Console.
- Every collection carries `schemaVersion: 1`. Write forward migrations in `/scripts/migrations/` using dry-run mode first:
  ```bash
  npx tsx scripts/migrations/migrate_schema_example.ts --dry-run
  ```

## 6. Running Tests & Rules Emulator
```bash
npm test
npm run lint
npm run lint:rules
# With Firebase CLI installed:
firebase emulators:exec --only firestore "npx vitest run tests/firestore.rules.test.ts"
```

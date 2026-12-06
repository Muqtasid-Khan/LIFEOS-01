import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getApp, getApps, initializeApp, cert, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

interface AppletFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadAppletConfig(): AppletFirebaseConfig {
  const configPath = resolve(process.cwd(), 'firebase-applet-config.json');
  if (!existsSync(configPath)) {
    return {};
  }
  try {
    const raw = readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as AppletFirebaseConfig;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
}

export function resolveAdminProjectId(
  appletConfig: AppletFirebaseConfig,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  const forceEnvOverride = env.VITE_FIREBASE_OVERRIDE?.trim().toLowerCase() === 'true';
  const envProjectId = env.FIREBASE_PROJECT_ID?.trim() || env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (forceEnvOverride && envProjectId) {
    return envProjectId;
  }
  return appletConfig.projectId?.trim() || envProjectId || undefined;
}

export function getAdminApp(): App | null {
  if (getApps().length > 0) {
    return getApp();
  }

  const appletConfig = loadAppletConfig();
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const projectId = resolveAdminProjectId(appletConfig, process.env);

  if (serviceAccountJson) {
    try {
      const credentials = JSON.parse(serviceAccountJson);
      return initializeApp({
        credential: cert(credentials),
        projectId: credentials.project_id || projectId,
      });
    } catch {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON configuration.');
      return null;
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: privateKey.replace(/\\n/g, '\n'),
      }),
    });
  }

  if (!projectId) {
    return null;
  }

  // Initializing with only projectId is sufficient for verifyIdToken() without IAM.
  return initializeApp({ projectId });
}

export interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser> {
  const app = getAdminApp();
  if (!app) {
    throw new Error('Firebase project is not configured on the server.');
  }
  const decoded = await getAuth(app).verifyIdToken(idToken);
  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    emailVerified: Boolean(decoded.email_verified),
  };
}

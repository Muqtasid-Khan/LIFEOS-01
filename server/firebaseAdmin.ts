import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { App } from 'firebase-admin/app';
import type { JWTPayload, jwtVerify as jwtVerifyFn, createRemoteJWKSet as createRemoteJWKSetFn } from 'jose';

export const SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface AppletFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

export interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

type KeyLookup = Parameters<typeof jwtVerifyFn>[1];
type RemoteJwkSet = ReturnType<typeof createRemoteJWKSetFn>;

let cachedJwks: RemoteJwkSet | null = null;
let cachedJoseModule: Promise<typeof import('jose')> | null = null;
let cachedAppletConfig: AppletFirebaseConfig | null = null;

function getJoseModule(): Promise<typeof import('jose')> {
  if (!cachedJoseModule) {
    cachedJoseModule = import('jose');
  }
  return cachedJoseModule;
}

function loadAppletConfig(): AppletFirebaseConfig {
  if (cachedAppletConfig) {
    return cachedAppletConfig;
  }
  const configPath = resolve(process.cwd(), 'firebase-applet-config.json');
  if (!existsSync(configPath)) {
    cachedAppletConfig = {};
    return cachedAppletConfig;
  }
  try {
    const raw = readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as AppletFirebaseConfig;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      cachedAppletConfig = parsed;
      return cachedAppletConfig;
    }
    cachedAppletConfig = {};
    return cachedAppletConfig;
  } catch {
    cachedAppletConfig = {};
    return cachedAppletConfig;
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

export function hasServiceAccountConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    return true;
  }
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_PRIVATE_KEY?.trim();
  return Boolean(clientEmail && privateKey);
}

export async function getAdminApp(): Promise<App | null> {
  if (!hasServiceAccountConfig()) {
    return null;
  }

  const { getApp, getApps, initializeApp, cert } = await import('firebase-admin/app');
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

  return null;
}

async function getSecureTokenJwks(): Promise<RemoteJwkSet> {
  if (!cachedJwks) {
    const { createRemoteJWKSet } = await getJoseModule();
    cachedJwks = createRemoteJWKSet(new URL(SECURETOKEN_JWKS_URL), {
      cooldownDuration: 30_000,
      cacheMaxAge: 6 * 60 * 60 * 1000,
    });
  }
  return cachedJwks;
}

function extractVerifiedUserFromPayload(payload: JWTPayload): VerifiedUser {
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewToleranceSec = 300;

  if (typeof payload.iat === 'number' && payload.iat > nowSec + clockSkewToleranceSec) {
    throw new Error('Firebase ID token iat claim is in the future.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + clockSkewToleranceSec) {
    throw new Error('Firebase ID token auth_time claim is in the future.');
  }
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.trim().length === 0 ||
    payload.sub.length > 128
  ) {
    throw new Error('Firebase ID token sub claim is missing or invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: payload.email_verified === true,
  };
}

export async function verifyFirebaseIdTokenWithJose(
  idToken: string,
  options: { projectId: string; jwks?: KeyLookup }
): Promise<VerifiedUser> {
  const { jwtVerify } = await getJoseModule();
  const keyLookup = options.jwks ?? (await getSecureTokenJwks());
  const issuer = `https://securetoken.google.com/${options.projectId}`;

  const { payload } = await jwtVerify(idToken, keyLookup, {
    issuer,
    audience: options.projectId,
    algorithms: ['RS256'],
  });

  return extractVerifiedUserFromPayload(payload);
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser> {
  if (hasServiceAccountConfig()) {
    const app = await getAdminApp();
    if (!app) {
      throw new Error('Firebase Admin credentials are invalid or incomplete.');
    }
    const { getAuth } = await import('firebase-admin/auth');
    const decoded = await getAuth(app).verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      emailVerified: Boolean(decoded.email_verified),
    };
  }

  const projectId = resolveAdminProjectId(loadAppletConfig(), process.env);
  if (!projectId) {
    throw new Error('Firebase project is not configured on the server.');
  }

  return verifyFirebaseIdTokenWithJose(idToken, { projectId });
}

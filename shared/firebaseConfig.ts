export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
  vapidKey?: string;
}

export interface FirebaseEnvInput {
  VITE_FIREBASE_OVERRIDE?: string;
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
  VITE_FIREBASE_VAPID_KEY?: string;
}

export function normalizeAuthDomain(rawDomain: string | undefined, projectId: string): string {
  const cleaned = (rawDomain ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (cleaned.length > 0) {
    return cleaned;
  }
  return projectId ? `${projectId}.firebaseapp.com` : '';
}

export function resolveFirebaseConfigFromSources(
  appletRaw: Partial<FirebaseWebConfig>,
  env: FirebaseEnvInput
): FirebaseWebConfig {
  const appletProjectId = appletRaw.projectId?.trim() || '';
  const appletApiKey = appletRaw.apiKey?.trim() || '';
  const hasProvisionedApplet =
    Boolean(appletProjectId) && appletProjectId !== 'remixed-project-id' && Boolean(appletApiKey);

  const forceEnvOverride = env.VITE_FIREBASE_OVERRIDE?.trim().toLowerCase() === 'true';
  const envApiKey = env.VITE_FIREBASE_API_KEY?.trim() || '';
  const envProjectId = env.VITE_FIREBASE_PROJECT_ID?.trim() || '';
  const hasValidEnvConfig =
    envApiKey.length > 0 && envProjectId.length > 0 && envProjectId !== 'remixed-project-id';
  const vapidKey = env.VITE_FIREBASE_VAPID_KEY?.trim() || appletRaw.vapidKey?.trim() || undefined;

  if ((forceEnvOverride || !hasProvisionedApplet) && hasValidEnvConfig) {
    const rawDbId = env.VITE_FIREBASE_DATABASE_ID?.trim();
    return {
      apiKey: envApiKey,
      authDomain: normalizeAuthDomain(env.VITE_FIREBASE_AUTH_DOMAIN, envProjectId),
      projectId: envProjectId,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
      appId: env.VITE_FIREBASE_APP_ID?.trim() || '',
      firestoreDatabaseId: rawDbId && rawDbId !== '(default)' ? rawDbId : undefined,
      vapidKey,
    };
  }

  if (hasProvisionedApplet) {
    return {
      ...appletRaw,
      apiKey: appletApiKey,
      projectId: appletProjectId,
      authDomain: normalizeAuthDomain(appletRaw.authDomain, appletProjectId),
      appId: appletRaw.appId?.trim() || '',
      vapidKey,
    } as FirebaseWebConfig;
  }

  throw new Error('Firebase configuration is missing. Provision Firebase or configure VITE_FIREBASE_* variables.');
}

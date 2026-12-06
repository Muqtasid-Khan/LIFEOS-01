import { describe, expect, it } from 'vitest';
import { resolveAdminProjectId } from '../server/firebaseAdmin.ts';
import {
  normalizeAuthDomain,
  resolveFirebaseConfigFromSources,
  type FirebaseWebConfig,
} from '../shared/firebaseConfig.ts';

const MOCK_APPLET_CONFIG: FirebaseWebConfig = {
  projectId: 'avian-option-n7jcg',
  appId: '1:719702546615:web:a0109e76d8a4a33e5f1532',
  apiKey: 'mock-applet-api-key',
  authDomain: 'avian-option-n7jcg.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-3387d52c-6f8a-4d56-85d1-65c35728f560',
  storageBucket: 'avian-option-n7jcg.firebasestorage.app',
  messagingSenderId: '719702546615',
};

describe('Firebase Environment & Applet Config Resolution', () => {
  it('keeps provisioned firebase-applet-config.json in AI Studio even if unflagged VITE_FIREBASE_* secrets exist', () => {
    const resolved = resolveFirebaseConfigFromSources(MOCK_APPLET_CONFIG, {
      VITE_FIREBASE_API_KEY: 'external-key',
      VITE_FIREBASE_PROJECT_ID: 'lifeos-320d0',
    });
    expect(resolved.projectId).toBe('avian-option-n7jcg');
    expect(resolved.authDomain).toBe('avian-option-n7jcg.firebaseapp.com');
    expect(resolved.firestoreDatabaseId).toBe('ai-studio-3387d52c-6f8a-4d56-85d1-65c35728f560');
  });

  it('switches cleanly to VITE_FIREBASE_* env vars when VITE_FIREBASE_OVERRIDE=true', () => {
    const resolved = resolveFirebaseConfigFromSources(MOCK_APPLET_CONFIG, {
      VITE_FIREBASE_OVERRIDE: 'true',
      VITE_FIREBASE_API_KEY: '  mock-vercel-api-key  ',
      VITE_FIREBASE_PROJECT_ID: ' lifeos-320d0 ',
      VITE_FIREBASE_AUTH_DOMAIN: ' https://lifeos-320d0.firebaseapp.com/ ',
      VITE_FIREBASE_APP_ID: ' 1:12345:web:abc ',
    });

    expect(resolved.projectId).toBe('lifeos-320d0');
    expect(resolved.apiKey).toBe('mock-vercel-api-key');
    expect(resolved.authDomain).toBe('lifeos-320d0.firebaseapp.com');
    expect(resolved.appId).toBe('1:12345:web:abc');
    expect(resolved.firestoreDatabaseId).toBeUndefined();
  });

  it('uses VITE_FIREBASE_* automatically when no provisioned applet config is present', () => {
    const resolved = resolveFirebaseConfigFromSources(
      { projectId: 'remixed-project-id' },
      {
        VITE_FIREBASE_API_KEY: 'mock-vercel-api-key',
        VITE_FIREBASE_PROJECT_ID: 'lifeos-320d0',
      }
    );
    expect(resolved.projectId).toBe('lifeos-320d0');
    expect(resolved.authDomain).toBe('lifeos-320d0.firebaseapp.com');
  });

  it('defaults authDomain cleanly to <projectId>.firebaseapp.com and ignores "(default)" DB', () => {
    expect(normalizeAuthDomain(undefined, 'lifeos-320d0')).toBe('lifeos-320d0.firebaseapp.com');
    const resolved = resolveFirebaseConfigFromSources(MOCK_APPLET_CONFIG, {
      VITE_FIREBASE_OVERRIDE: 'true',
      VITE_FIREBASE_API_KEY: 'mock-vercel-api-key',
      VITE_FIREBASE_PROJECT_ID: 'lifeos-320d0',
      VITE_FIREBASE_DATABASE_ID: '(default)',
    });
    expect(resolved.firestoreDatabaseId).toBeUndefined();
  });

  it('aligns server Admin SDK projectId with VITE_FIREBASE_OVERRIDE', () => {
    expect(
      resolveAdminProjectId(
        { projectId: 'avian-option-n7jcg' },
        { FIREBASE_PROJECT_ID: 'lifeos-320d0' }
      )
    ).toBe('avian-option-n7jcg');
    expect(
      resolveAdminProjectId(
        { projectId: 'avian-option-n7jcg' },
        { VITE_FIREBASE_OVERRIDE: 'true', FIREBASE_PROJECT_ID: 'lifeos-320d0' }
      )
    ).toBe('lifeos-320d0');
  });

  it('treats VITE_FIREBASE_VAPID_KEY and VITE_FIREBASE_OVERRIDE as optional with safe defaults', () => {
    const withEmptyOptional = resolveFirebaseConfigFromSources(MOCK_APPLET_CONFIG, {
      VITE_FIREBASE_OVERRIDE: 'true',
      VITE_FIREBASE_VAPID_KEY: '   ',
    });
    expect(withEmptyOptional.projectId).toBe('avian-option-n7jcg');
    expect(withEmptyOptional.vapidKey).toBeUndefined();
  });
});

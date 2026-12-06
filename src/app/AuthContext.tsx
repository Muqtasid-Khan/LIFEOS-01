import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { useTranslation } from 'react-i18next';
import { auth, googleProvider } from '../lib/firebase.ts';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  redirectError: string | null;
  clearRedirectError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signOutUser: () => Promise<void>;
  mapAuthError: (err: unknown) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirectErrorRaw, setRedirectErrorRaw] = useState<unknown>(null);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      console.warn('Redirect sign-in check:', err);
      setRedirectErrorRaw(err);
    });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setRedirectErrorRaw(null);
      }
      setUser(firebaseUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const mapAuthError = useCallback(
    (err: unknown): string => {
      const code = (err as { code?: string })?.code ?? '';
      switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
          return t('auth.errors.wrongCredentials');
        case 'auth/email-already-in-use':
          return t('auth.errors.emailInUse');
        case 'auth/account-exists-with-different-credential':
          return t('auth.errors.differentProvider');
        case 'auth/operation-not-allowed':
          return t('auth.errors.emailNotEnabled');
        case 'auth/unauthorized-domain': {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          const projectId = auth.app.options.projectId ?? '';
          const detailParts = [
            host ? `host: ${host}` : '',
            projectId ? `project: ${projectId}` : '',
          ].filter(Boolean);
          return detailParts.length > 0
            ? `${t('auth.errors.unauthorizedDomain')} (${detailParts.join(', ')})`
            : t('auth.errors.unauthorizedDomain');
        }
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
          return t('auth.errors.popupClosed');
        case 'auth/network-request-failed':
          return t('auth.errors.network');
        case 'auth/popup-blocked':
          return t('auth.errors.popupBlocked');
        default:
          return t('auth.errors.generic');
      }
    },
    [t]
  );

  const redirectError = redirectErrorRaw ? mapAuthError(redirectErrorRaw) : null;
  const clearRedirectError = useCallback(() => setRedirectErrorRaw(null), []);

  const signInWithGoogle = useCallback(async () => {
    setRedirectErrorRaw(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setRedirectErrorRaw(null);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setRedirectErrorRaw(null);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    try {
      await sendEmailVerification(cred.user);
    } catch (err) {
      console.warn('Could not send initial verification email:', err);
    }
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const [, setRefreshVersion] = useState(0);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    setRefreshVersion((v) => v + 1);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        redirectError,
        clearRedirectError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerification,
        refreshUser,
        signOutUser,
        mapAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

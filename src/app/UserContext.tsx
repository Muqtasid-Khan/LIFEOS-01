import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { changeAppLanguage } from '../lib/i18n.ts';
import {
  buildDefaultAiSettings,
  buildDefaultAppearance,
  buildDefaultDashboardLayout,
  buildDefaultModulesSettings,
  buildDefaultNotifications,
  buildDefaultSecurityPinSettings,
  buildDefaultSpiritual,
  ensureUserDocument,
  subscribeSettingsDoc,
  subscribeUserProfile,
} from '../lib/db.ts';
import type {
  AiSettingsInput,
  AppearanceSettingsInput,
  DashboardLayoutSettingsInput,
  ModulesSettingsInput,
  NotificationsSettingsInput,
  SecurityPinSettingsInput,
  SpiritualSettingsInput,
  UserProfileInput,
} from '../../shared/schemas.ts';
import {
  resolveHealthAssistantStatus,
  type AssistantAvailabilityStatus,
} from '../lib/assistantStatus.ts';
import { useAuth } from './AuthContext.tsx';

interface UserContextValue {
  profile: UserProfileInput | null;
  modulesSettings: ModulesSettingsInput | null;
  dashboardLayout: DashboardLayoutSettingsInput | null;
  appearance: AppearanceSettingsInput | null;
  notifications: NotificationsSettingsInput | null;
  spiritual: SpiritualSettingsInput | null;
  aiSettings: AiSettingsInput | null;
  securityPins: SecurityPinSettingsInput | null;
  loading: boolean;
  error: string | null;
  retryInit: () => void;
  isOnline: boolean;
  assistantConfigured: boolean;
  assistantStatus: AssistantAvailabilityStatus;
  refreshAssistantStatus: () => void;
}

const UserContext = createContext<UserContextValue | null>(null);

function applyThemeToDocument(theme: AppearanceSettingsInput['theme']) {
  if (typeof document === 'undefined') return;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const useDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', useDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', useDark ? '#0d201a' : '#183d32');
  }
}

function applyAccessibilityToDocument(
  textSize: AppearanceSettingsInput['textSize'],
  reducedMotion: boolean,
  elderlyLargeMode: boolean
) {
  if (typeof document === 'undefined') return;
  const effectiveSize = elderlyLargeMode && textSize === 'normal' ? 'large' : textSize;
  document.documentElement.classList.remove(
    'text-scale-normal',
    'text-scale-large',
    'text-scale-extra_large'
  );
  document.documentElement.classList.add(`text-scale-${effectiveSize}`);
  document.documentElement.classList.toggle('reduced-motion', reducedMotion);
}

export function UserProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { i18n } = useTranslation();

  const [profile, setProfile] = useState<UserProfileInput | null>(null);
  const [modulesSettings, setModulesSettings] = useState<ModulesSettingsInput | null>(null);
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayoutSettingsInput | null>(null);
  const [appearance, setAppearance] = useState<AppearanceSettingsInput | null>(null);
  const [notifications, setNotifications] = useState<NotificationsSettingsInput | null>(null);
  const [spiritual, setSpiritual] = useState<SpiritualSettingsInput | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettingsInput | null>(null);
  const [securityPins, setSecurityPins] = useState<SecurityPinSettingsInput | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [assistantStatus, setAssistantStatus] = useState<AssistantAvailabilityStatus>('checking');
  const [healthTick, setHealthTick] = useState(0);

  const retryInit = useCallback(() => {
    setError(null);
    setRetryTick((t) => t + 1);
  }, []);

  const refreshAssistantStatus = useCallback(() => {
    setAssistantStatus('checking');
    setHealthTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) return 'server_unavailable' as const;
        const data: unknown = await res.json();
        return resolveHealthAssistantStatus(true, data);
      })
      .then((nextStatus) => {
        if (!cancelled) {
          setAssistantStatus(nextStatus);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAssistantStatus('server_unavailable');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [healthTick]);

  useEffect(() => {
    if (!user && !authLoading) {
      const savedTheme = (() => {
        try {
          const val = localStorage.getItem('lifeos_theme');
          if (val === 'light' || val === 'dark' || val === 'system') return val;
        } catch {
          // ignore
        }
        return 'light' as const;
      })();
      applyThemeToDocument(savedTheme);
      applyAccessibilityToDocument('normal', false, false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setProfile(null);
      setModulesSettings(null);
      setDashboardLayout(null);
      setAppearance(null);
      setNotifications(null);
      setSpiritual(null);
      setAiSettings(null);
      setSecurityPins(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    const unsubs: Array<() => void> = [];

    ensureUserDocument(user)
      .then(() => {
        if (cancelled) return;
        const uid = user.uid;

        unsubs.push(
          subscribeUserProfile(
            uid,
            (p) => {
              setProfile(p);
              if (p?.locale && i18n.language !== p.locale) {
                void changeAppLanguage(p.locale);
              }
              setLoading(false);
            },
            (err) => {
              setError(err.message);
              setLoading(false);
            }
          )
        );

        unsubs.push(
          subscribeSettingsDoc<ModulesSettingsInput>(uid, 'modules', (d) =>
            setModulesSettings(d ?? buildDefaultModulesSettings(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<DashboardLayoutSettingsInput>(uid, 'dashboardLayout', (d) =>
            setDashboardLayout(d ?? buildDefaultDashboardLayout(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<AppearanceSettingsInput>(uid, 'appearance', (d) =>
            setAppearance(d ?? buildDefaultAppearance(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<NotificationsSettingsInput>(uid, 'notifications', (d) =>
            setNotifications(d ?? buildDefaultNotifications(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<SpiritualSettingsInput>(uid, 'spiritual', (d) =>
            setSpiritual(d ?? buildDefaultSpiritual(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<AiSettingsInput>(uid, 'ai', (d) =>
            setAiSettings(d ?? buildDefaultAiSettings(uid))
          )
        );
        unsubs.push(
          subscribeSettingsDoc<SecurityPinSettingsInput>(uid, 'security', (d) =>
            setSecurityPins(d ?? buildDefaultSecurityPinSettings(uid))
          )
        );
      })
      .catch((err) => {
        console.error('Failed to initialize user workspace:', err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to connect to workspace');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [user, authLoading, i18n, retryTick]);

  useEffect(() => {
    const theme = appearance?.theme ?? 'system';
    const textSize = appearance?.textSize ?? 'normal';
    const reducedMotion = appearance?.reducedMotion ?? false;
    const elderlyLarge = modulesSettings?.elderlyLargeMode ?? false;

    applyThemeToDocument(theme);
    applyAccessibilityToDocument(textSize, reducedMotion, elderlyLarge);

    try {
      localStorage.setItem('lifeos_theme', theme);
    } catch {
      // ignore
    }

    if (theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToDocument('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [appearance, modulesSettings?.elderlyLargeMode]);

  return (
    <UserContext.Provider
      value={{
        profile,
        modulesSettings,
        dashboardLayout,
        appearance,
        notifications,
        spiritual,
        aiSettings,
        securityPins,
        loading: authLoading || loading,
        error,
        retryInit,
        isOnline,
        assistantConfigured: assistantStatus === 'configured',
        assistantStatus,
        refreshAssistantStatus,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within UserProvider');
  return ctx;
}

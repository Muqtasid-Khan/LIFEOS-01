import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enCommon from '../locales/en/common.json';
import {
  getLanguageMeta,
  isRtlLocale,
  normalizeLocaleCode,
  type LocaleCode,
} from '../../shared/constants.ts';

export const LOCALE_STORAGE_KEY = 'lifeos_locale';

type TranslationModule = { default: Record<string, unknown> };

// Scalable locale loader registry: adding a new language only requires
// registering metadata in shared/constants.ts and adding src/locales/<code>/common.json.
const localeLoaders = import.meta.glob('../locales/*/common.json') as Record<
  string,
  () => Promise<TranslationModule>
>;

const loadedLocales = new Set<LocaleCode>(['en']);
const inFlightLoads = new Map<LocaleCode, Promise<void>>();

export function getQueryLocaleOverride(search?: string): LocaleCode | null {
  try {
    const rawSearch =
      typeof search === 'string'
        ? search
        : typeof window !== 'undefined'
          ? window.location.search
          : '';
    if (!rawSearch) return null;
    const params = new URLSearchParams(rawSearch);
    return normalizeLocaleCode(params.get('lang') ?? params.get('lng'));
  } catch {
    return null;
  }
}

export function getSavedLocalePreference(): LocaleCode | null {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    return normalizeLocaleCode(saved);
  } catch {
    return null;
  }
}

export function detectBrowserLocale(): LocaleCode {
  if (typeof navigator === 'undefined') return 'en';
  const candidates = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  for (const cand of candidates) {
    const normalized = normalizeLocaleCode(cand);
    if (normalized) return normalized;
  }
  return 'en';
}

export function getInitialLocale(): LocaleCode {
  return getQueryLocaleOverride() ?? getSavedLocalePreference() ?? detectBrowserLocale();
}

export function getLanguageDirection(locale: LocaleCode): 'ltr' | 'rtl' {
  return isRtlLocale(locale) ? 'rtl' : 'ltr';
}

export function applyDocumentDirection(locale: LocaleCode): void {
  if (typeof document === 'undefined') return;
  const dir = getLanguageDirection(locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage failures
  }
}

export async function ensureLocaleLoaded(locale: LocaleCode): Promise<void> {
  if (loadedLocales.has(locale) || i18n.hasResourceBundle(locale, 'common')) {
    loadedLocales.add(locale);
    return;
  }

  const existing = inFlightLoads.get(locale);
  if (existing) {
    return existing;
  }

  const loaderPath = `../locales/${locale}/common.json`;
  const loader = localeLoaders[loaderPath];
  if (!loader) {
    if (import.meta.env?.DEV) {
      console.warn(`[i18n] Locale resource missing for "${locale}", falling back to "en".`);
    }
    return;
  }

  const task = loader()
    .then((mod) => {
      const bundle = mod?.default ?? mod;
      i18n.addResourceBundle(locale, 'common', bundle, true, true);
      loadedLocales.add(locale);
    })
    .catch((err) => {
      if (import.meta.env?.DEV) {
        console.warn(`[i18n] Failed to load locale "${locale}", falling back to "en".`, err);
      }
    })
    .finally(() => {
      inFlightLoads.delete(locale);
    });

  inFlightLoads.set(locale, task);
  return task;
}

export async function changeAppLanguage(rawLocale: string): Promise<LocaleCode> {
  const code = normalizeLocaleCode(rawLocale) ?? 'en';
  await ensureLocaleLoaded(code);
  await i18n.changeLanguage(code);
  applyDocumentDirection(code);
  return code;
}

export function getCurrentLocale(): LocaleCode {
  return normalizeLocaleCode(i18n.resolvedLanguage ?? i18n.language) ?? 'en';
}

export function getCurrentLanguageMeta() {
  return getLanguageMeta(getCurrentLocale());
}

const initialLocale = getInitialLocale();
applyDocumentDirection(initialLocale);

const initPromise = i18n.use(initReactI18next).init({
  resources: {
    en: { common: enCommon },
  },
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: ['common'],
  saveMissing: Boolean(import.meta.env?.DEV),
  missingKeyHandler: (_lngs, _ns, key) => {
    if (import.meta.env?.DEV) {
      console.warn(`[i18n] Missing translation key "${key}" for locale "${i18n.language}".`);
    }
  },
  interpolation: {
    escapeValue: false,
  },
});

export async function ensureInitialLocaleReady(): Promise<void> {
  await initPromise;
  if (initialLocale !== 'en') {
    await changeAppLanguage(initialLocale);
  }
}

i18n.on('languageChanged', (lng) => {
  const code = normalizeLocaleCode(lng) ?? 'en';
  applyDocumentDirection(code);
});

export default i18n;

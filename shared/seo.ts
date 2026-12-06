import { LOCALES, type LocaleCode } from './constants.ts';

export const SITE_ORIGIN = 'https://lifeos-01.ai.studio';
export const BRAND_NAME = 'LIFEOS';
export const BRAND_TAGLINE = 'Your Life, Organized.';
export const FOUNDER_NAME = 'Muqtasid Khan';
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.jpg`;

export const PUBLIC_INDEXABLE_PATHS = ['/', '/privacy'] as const;

export const HREFLANG_BY_LOCALE: Record<LocaleCode, string> = {
  en: 'en',
  ur: 'ur',
  zh: 'zh-Hans',
  ar: 'ar',
  es: 'es',
  fr: 'fr',
  de: 'de',
  ja: 'ja',
  ko: 'ko',
  hi: 'hi',
  pt: 'pt',
  ru: 'ru',
  bn: 'bn',
  id: 'id',
  tr: 'tr',
  it: 'it',
};

export const OG_LOCALE_BY_LOCALE: Record<LocaleCode, string> = {
  en: 'en_US',
  ur: 'ur_PK',
  zh: 'zh_CN',
  ar: 'ar_SA',
  es: 'es_ES',
  fr: 'fr_FR',
  de: 'de_DE',
  ja: 'ja_JP',
  ko: 'ko_KR',
  hi: 'hi_IN',
  pt: 'pt_BR',
  ru: 'ru_RU',
  bn: 'bn_BD',
  id: 'id_ID',
  tr: 'tr_TR',
  it: 'it_IT',
};

export function normalizePublicPathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
}

export function isPublicIndexablePath(pathname: string): boolean {
  const clean = normalizePublicPathname(pathname);
  return (PUBLIC_INDEXABLE_PATHS as readonly string[]).includes(clean);
}

export function buildCanonicalUrl(pathname: string, langParam?: LocaleCode | null): string {
  const clean = normalizePublicPathname(pathname);
  const base = clean === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${clean}`;
  return langParam ? `${base}?lang=${langParam}` : base;
}

export function buildHreflangAlternates(pathname: string): Array<{ hreflang: string; href: string }> {
  const clean = normalizePublicPathname(pathname);
  const base = clean === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${clean}`;
  return [
    { hreflang: 'x-default', href: base },
    ...LOCALES.map((code) => ({
      hreflang: HREFLANG_BY_LOCALE[code],
      href: `${base}?lang=${code}`,
    })),
  ];
}

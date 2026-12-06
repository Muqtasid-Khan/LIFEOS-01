import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  buildCanonicalUrl,
  buildHreflangAlternates,
  isPublicIndexablePath,
  normalizePublicPathname,
  OG_IMAGE_URL,
  OG_LOCALE_BY_LOCALE,
} from '../../shared/seo.ts';
import {
  changeAppLanguage,
  getCurrentLocale,
  getQueryLocaleOverride,
} from '../lib/i18n.ts';

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(href: string | null): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href);
    return;
  }
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', href);
  document.head.appendChild(link);
}

function syncHreflangLinks(alternates: Array<{ hreflang: string; href: string }>): void {
  const existing = document.head.querySelectorAll('link[rel="alternate"][hreflang]');
  existing.forEach((node) => node.remove());

  for (const alt of alternates) {
    const link = document.createElement('link');
    link.setAttribute('rel', 'alternate');
    link.setAttribute('hreflang', alt.hreflang);
    link.setAttribute('href', alt.href);
    document.head.appendChild(link);
  }
}

export function SeoManager() {
  const location = useLocation();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const queryLocale = getQueryLocaleOverride(location.search);
    if (queryLocale && queryLocale !== getCurrentLocale()) {
      void changeAppLanguage(queryLocale);
    }
  }, [location.search]);

  useEffect(() => {
    const pathname = normalizePublicPathname(location.pathname);
    const queryLocale = getQueryLocaleOverride(location.search);
    const activeLocale = getCurrentLocale();
    const isPublic = isPublicIndexablePath(pathname);

    let title = t('seo.homeTitle');
    let description = t('seo.homeDescription');

    if (pathname === '/') {
      title = t('seo.homeTitle');
      description = t('seo.homeDescription');
    } else if (pathname === '/privacy') {
      title = t('seo.privacyTitle');
      description = t('seo.privacyDescription');
    } else if (pathname === '/auth/signin') {
      title = `${t('auth.signInTitle')} | LIFEOS`;
      description = t('auth.signInSubtitle');
    } else if (pathname === '/auth/register') {
      title = `${t('auth.registerTitle')} | LIFEOS`;
      description = t('auth.registerSubtitle');
    } else if (pathname === '/auth/reset') {
      title = `${t('auth.resetTitle')} | LIFEOS`;
      description = t('auth.resetSubtitle');
    } else if (pathname === '/onboarding') {
      title = `${t('onboarding.title')} | LIFEOS`;
      description = t('seo.homeDescription');
    } else if (pathname === '/app' || pathname.startsWith('/app/')) {
      title = t('seo.appTitle');
      description = t('seo.homeDescription');
    } else {
      title = `${t('pages.notFoundTitle')} | LIFEOS`;
      description = t('pages.notFoundDesc');
    }

    document.title = title;
    upsertMeta('name', 'description', description);

    const robotsDirective = isPublic
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : 'noindex, nofollow';
    upsertMeta('name', 'robots', robotsDirective);
    upsertMeta('name', 'googlebot', robotsDirective);

    const canonicalUrl = isPublic ? buildCanonicalUrl(pathname, queryLocale) : null;
    setCanonicalLink(canonicalUrl);
    syncHreflangLinks(isPublic ? buildHreflangAlternates(pathname) : []);

    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl ?? buildCanonicalUrl('/', null));
    upsertMeta('property', 'og:image', OG_IMAGE_URL);
    upsertMeta('property', 'og:locale', OG_LOCALE_BY_LOCALE[activeLocale] ?? 'en_US');

    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', OG_IMAGE_URL);
  }, [location.pathname, location.search, i18n.language, t]);

  return null;
}

import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createExpressApp } from '../server/express.ts';
import { LOCALES } from '../shared/constants.ts';
import {
  BRAND_NAME,
  buildCanonicalUrl,
  buildHreflangAlternates,
  FOUNDER_NAME,
  HREFLANG_BY_LOCALE,
  isPublicIndexablePath,
  SITE_ORIGIN,
} from '../shared/seo.ts';
import { getQueryLocaleOverride } from '../src/lib/i18n.ts';

describe('Technical SEO & Crawl Readiness', () => {
  it('provides a valid robots.txt allowing public pages and blocking private routes', () => {
    const robotsPath = resolve(process.cwd(), 'public/robots.txt');
    expect(existsSync(robotsPath)).toBe(true);
    const content = readFileSync(robotsPath, 'utf8');

    expect(content).toContain('User-agent: *');
    expect(content).toContain('Allow: /');
    expect(content).toContain('Disallow: /app/');
    expect(content).toContain('Disallow: /onboarding');
    expect(content).toContain('Disallow: /auth/');
    expect(content).toContain('Disallow: /api/');
    expect(content).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
  });

  it('provides a clean sitemap.xml with only public indexable URLs and 16 hreflang alternates', () => {
    const sitemapPath = resolve(process.cwd(), 'public/sitemap.xml');
    expect(existsSync(sitemapPath)).toBe(true);
    const xml = readFileSync(sitemapPath, 'utf8');

    expect(xml).toContain(`<loc>${SITE_ORIGIN}/</loc>`);
    expect(xml).toContain(`<loc>${SITE_ORIGIN}/privacy</loc>`);
    expect(xml).toContain('hreflang="x-default"');

    for (const code of LOCALES) {
      expect(xml).toContain(`hreflang="${HREFLANG_BY_LOCALE[code]}"`);
      expect(xml).toContain(`${SITE_ORIGIN}/?lang=${code}`);
    }

    expect(xml).not.toContain(`${SITE_ORIGIN}/app`);
    expect(xml).not.toContain(`${SITE_ORIGIN}/onboarding`);
    expect(xml).not.toContain(`${SITE_ORIGIN}/auth`);
    expect(xml).not.toContain(`${SITE_ORIGIN}/api`);
  });

  it('provides static Open Graph image and full head metadata with valid Schema.org JSON-LD', () => {
    expect(existsSync(resolve(process.cwd(), 'public/og-image.jpg'))).toBe(true);

    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('<link rel="canonical" href="https://lifeos-01.ai.studio/" />');
    expect(html).toContain('property="og:image" content="https://lifeos-01.ai.studio/og-image.jpg"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(
      '<meta name="google-site-verification" content="RoeNBxIvRSA-yk-yodlG3qqW6e5r_lAfAU3ZSoQjxHU" />'
    );

    const jsonLdMatch = html.match(
      /<script id="lifeos-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/
    );
    expect(jsonLdMatch).not.toBeNull();
    const structured = JSON.parse(jsonLdMatch![1]) as { '@graph': Array<Record<string, unknown>> };
    const types = structured['@graph'].map((node) => node['@type']);
    expect(types).toContain('Person');
    expect(types).toContain('WebSite');
    expect(types).toContain('SoftwareApplication');

    const founder = structured['@graph'].find((n) => n['@type'] === 'Person');
    expect(founder?.name).toBe(FOUNDER_NAME);

    const website = structured['@graph'].find((n) => n['@type'] === 'WebSite');
    expect(website?.name).toBe(BRAND_NAME);
    expect(website?.url).toBe(`${SITE_ORIGIN}/`);
  });

  it('classifies public indexable routes vs private non-indexable routes accurately', () => {
    expect(isPublicIndexablePath('/')).toBe(true);
    expect(isPublicIndexablePath('/privacy')).toBe(true);
    expect(isPublicIndexablePath('/app')).toBe(false);
    expect(isPublicIndexablePath('/app/tasks')).toBe(false);
    expect(isPublicIndexablePath('/onboarding')).toBe(false);
    expect(isPublicIndexablePath('/auth/signin')).toBe(false);
    expect(isPublicIndexablePath('/auth/reset')).toBe(false);

    expect(buildCanonicalUrl('/', null)).toBe(`${SITE_ORIGIN}/`);
    expect(buildCanonicalUrl('/', 'ur')).toBe(`${SITE_ORIGIN}/?lang=ur`);
    expect(buildCanonicalUrl('/privacy', null)).toBe(`${SITE_ORIGIN}/privacy`);
    expect(buildHreflangAlternates('/')).toHaveLength(17);
  });

  it('parses ?lang= query overrides cleanly for international SEO URLs', () => {
    expect(getQueryLocaleOverride('?lang=ur')).toBe('ur');
    expect(getQueryLocaleOverride('?lang=ar')).toBe('ar');
    expect(getQueryLocaleOverride('?lang=zh-Hans')).toBe('zh');
    expect(getQueryLocaleOverride('?lang=invalid')).toBeNull();
    expect(getQueryLocaleOverride('')).toBeNull();
  });

  it('serves HTTP 200 for /sitemap.xml, /robots.txt, and /api/health via Express', async () => {
    const app = createExpressApp();
    const server: Server = createServer(app);
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
      const base = `http://127.0.0.1:${addr.port}`;

      const sitemapRes = await fetch(`${base}/sitemap.xml`);
      expect(sitemapRes.status).toBe(200);
      expect(sitemapRes.headers.get('content-type')).toContain('application/xml');
      const sitemapBody = await sitemapRes.text();
      expect(sitemapBody).toContain('<loc>https://lifeos-01.ai.studio/</loc>');

      const robotsRes = await fetch(`${base}/robots.txt`);
      expect(robotsRes.status).toBe(200);
      expect(robotsRes.headers.get('content-type')).toContain('text/plain');
      const robotsBody = await robotsRes.text();
      expect(robotsBody).toContain('Sitemap: https://lifeos-01.ai.studio/sitemap.xml');

      const healthRes = await fetch(`${base}/api/health`);
      expect(healthRes.status).toBe(200);
    } finally {
      await new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
    }
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getLanguageMeta,
  isRtlLocale,
  LOCALES,
  normalizeLocaleCode,
  RTL_LOCALES,
  SCHEMA_VERSION,
  SUPPORTED_LANGUAGES,
} from '../shared/constants.ts';
import { UserProfileSchema } from '../shared/schemas.ts';
import { AssistantRequestSchema } from '../server/gemini.ts';
import {
  formatCurrencyMinor,
  formatDateInZone,
  formatNumber,
  formatTimeInZone,
  getCountryDefaults,
} from '../src/lib/formatting.ts';

function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flatten(v as Record<string, unknown>, key));
    } else {
      out[key] = String(v ?? '');
    }
  }
  return out;
}

function extractVars(str: string): string[] {
  return [...str.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
}

describe('Multilingual Registry & Detection', () => {
  it('exposes exactly 16 languages with valid metadata and RTL flags', () => {
    expect(LOCALES).toHaveLength(16);
    expect(SUPPORTED_LANGUAGES).toHaveLength(16);
    expect(Array.from(RTL_LOCALES).sort()).toEqual(['ar', 'ur']);

    for (const code of LOCALES) {
      const meta = getLanguageMeta(code);
      expect(meta.code).toBe(code);
      expect(meta.nativeName.trim().length).toBeGreaterThan(0);
      expect(meta.flag.trim().length).toBeGreaterThan(0);
      expect(isRtlLocale(code)).toBe(code === 'ur' || code === 'ar');
      expect(meta.dir).toBe(isRtlLocale(code) ? 'rtl' : 'ltr');
    }
  });

  it('normalizes regional browser locale tags and rejects unsupported codes', () => {
    expect(normalizeLocaleCode('zh-Hans-CN')).toBe('zh');
    expect(normalizeLocaleCode('ar-SA')).toBe('ar');
    expect(normalizeLocaleCode('pt_BR')).toBe('pt');
    expect(normalizeLocaleCode('ur-PK')).toBe('ur');
    expect(normalizeLocaleCode('xx-YY')).toBeNull();
    expect(normalizeLocaleCode('')).toBeNull();
  });
});

describe('Translation JSON Parity Across All 16 Locales', () => {
  const enPath = resolve(process.cwd(), 'src/locales/en/common.json');
  const enFlat = flatten(JSON.parse(readFileSync(enPath, 'utf8')) as Record<string, unknown>);
  const enKeys = Object.keys(enFlat);

  it('matches all English keys without missing, extra, or empty entries in every locale', () => {
    for (const locale of LOCALES) {
      const filePath = resolve(process.cwd(), `src/locales/${locale}/common.json`);
      const flat = flatten(JSON.parse(readFileSync(filePath, 'utf8')) as Record<string, unknown>);
      const keys = Object.keys(flat);

      const missing = enKeys.filter((k) => !(k in flat));
      const extra = keys.filter((k) => !(k in enFlat));
      const empty = enKeys.filter((k) => flat[k].trim().length === 0);

      expect(missing, `${locale} missing keys`).toEqual([]);
      expect(extra, `${locale} extra keys`).toEqual([]);
      expect(empty, `${locale} empty keys`).toEqual([]);

      // Every interpolation placeholder used must be valid in the base English string
      for (const k of enKeys) {
        const expectedVars = new Set(extractVars(enFlat[k]));
        for (const v of extractVars(flat[k])) {
          expect(expectedVars.has(v), `${locale}.${k} unexpected var {{${v}}}`).toBe(true);
        }
      }

      // Required confirmation token preserved for account deletion guard
      expect(flat['settings.privacy.deleteWarning']).toContain('DELETE');
      expect(flat['settings.privacy.typeDeleteLabel']).toContain('DELETE');
    }
  });
});

describe('Schemas & Formatting Across Global Locales', () => {
  it('accepts all 16 locales in UserProfileSchema and AssistantRequestSchema', () => {
    for (const locale of LOCALES) {
      const profile = UserProfileSchema.parse({
        uid: 'user_multi',
        displayName: 'Global User',
        email: 'user@example.com',
        locale,
        country: getLanguageMeta(locale).defaultCountry,
        timeZone: 'UTC',
        dateFormat: 'yyyy-MM-dd',
        weekStart: 1,
        clock: '24h',
        currency: getCountryDefaults(getLanguageMeta(locale).defaultCountry).currency,
        units: 'metric',
        numeralSystem: 'latn',
        roles: ['general'],
        responsibilities: [],
        focusAreas: [],
        onboardingCompleted: true,
        onboardingStep: 8,
        schemaVersion: SCHEMA_VERSION,
      });
      expect(profile.locale).toBe(locale);

      const aiReq = AssistantRequestSchema.parse({
        actionType: 'plan_day',
        locale,
        timeZone: 'UTC',
        todayIso: '2026-12-04',
        context: {},
      });
      expect(aiReq.locale).toBe(locale);
    }
  });

  it('formats numbers, currencies, dates, and times across all 16 locales without throwing', () => {
    const sampleDate = new Date('2026-12-04T15:30:00.000Z');
    for (const locale of LOCALES) {
      const meta = getLanguageMeta(locale);
      const defaults = getCountryDefaults(meta.defaultCountry);
      const numStr = formatNumber(12345, locale, 'latn');
      const curStr = formatCurrencyMinor(250000, defaults.currency, locale, 'latn');
      const dateStr = formatDateInZone(sampleDate, {
        locale,
        timeZone: 'UTC',
        dateFormat: 'dd MMM yyyy',
        numeralSystem: 'latn',
      });
      const timeStr = formatTimeInZone(sampleDate, {
        locale,
        timeZone: 'UTC',
        clock: defaults.clock,
        numeralSystem: 'latn',
      });

      expect(numStr.length).toBeGreaterThan(0);
      expect(curStr.length).toBeGreaterThan(0);
      expect(dateStr.length).toBeGreaterThan(0);
      expect(timeStr.length).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../shared/constants.ts';
import {
  ModulesSettingsSchema,
  TaskItemSchema,
  UserProfileSchema,
  WageJobSchema,
} from '../shared/schemas.ts';
import { getRecommendedModulesForRoles } from '../src/modules/presets.ts';
import { formatCurrencyMinor, formatDateInZone, getCountryDefaults } from '../src/lib/formatting.ts';
import { getHealthStatus } from '../server/handlers/health.ts';
import { getSessionStatus } from '../server/handlers/session.ts';

describe('Shared Zod Schemas', () => {
  it('validates a compliant UserProfile', () => {
    const parsed = UserProfileSchema.parse({
      uid: 'user_123',
      displayName: 'Amina Tariq',
      email: 'amina@example.com',
      locale: 'ur',
      country: 'PK',
      timeZone: 'Asia/Karachi',
      dateFormat: 'dd/MM/yyyy',
      weekStart: 1,
      clock: '12h',
      currency: 'PKR',
      units: 'metric',
      numeralSystem: 'latn',
      roles: ['university_student', 'freelancer'],
      responsibilities: ['Society president'],
      focusAreas: ['study', 'work'],
      onboardingCompleted: true,
      onboardingStep: 8,
      schemaVersion: SCHEMA_VERSION,
    });
    expect(parsed.locale).toBe('ur');
    expect(parsed.roles).toHaveLength(2);
  });

  it('rejects invalid UID characters and negative wage amounts', () => {
    expect(() =>
      TaskItemSchema.parse({
        uid: 'bad$uid',
        title: 'Test',
        notes: '',
        status: 'todo',
        priority: 'normal',
        dueDate: null,
        category: 'Personal',
        isDemo: false,
        schemaVersion: SCHEMA_VERSION,
      })
    ).toThrow();

    expect(() =>
      WageJobSchema.parse({
        uid: 'user_1',
        date: '2026-12-04',
        clientOrNote: 'Site A',
        attendanceStatus: 'worked',
        amountAgreedMinor: -10,
        amountReceivedMinor: 0,
        currency: 'USD',
        paymentStatus: 'pending',
        isDemo: false,
        schemaVersion: SCHEMA_VERSION,
      })
    ).toThrow();
  });

  it('validates ModulesSettingsSchema', () => {
    const res = ModulesSettingsSchema.parse({
      uid: 'user_1',
      enabledModules: ['today', 'tasks', 'study_core'],
      moduleOrder: ['today', 'tasks', 'study_core'],
      simplifiedWageMode: false,
      elderlyLargeMode: false,
      schemaVersion: SCHEMA_VERSION,
    });
    expect(res.enabledModules).toContain('study_core');
  });
});

describe('Role Presets & Adaptive Module Recommendations', () => {
  it('combines study, work, and home/family modules for University + Freelancer + Parent', () => {
    const mods = getRecommendedModulesForRoles(['university_student', 'freelancer', 'parent']);
    expect(mods).toContain('study_core');
    expect(mods).toContain('study_higher');
    expect(mods).toContain('work');
    expect(mods).toContain('home');
    expect(mods).toContain('family');
    expect(mods).not.toContain('spiritual');
  });

  it('includes spiritual only when opted in', () => {
    const withoutOptIn = getRecommendedModulesForRoles(['general'], [], false);
    const withOptIn = getRecommendedModulesForRoles(['general'], [], true);
    expect(withoutOptIn).not.toContain('spiritual');
    expect(withOptIn).toContain('spiritual');
  });

  it('recommends wage module for wage_worker', () => {
    const mods = getRecommendedModulesForRoles(['wage_worker']);
    expect(mods).toContain('wage');
    expect(mods).toContain('finance');
  });
});

describe('Localization & Intl Formatting', () => {
  it('provides country-aware defaults without assuming one country', () => {
    expect(getCountryDefaults('US').currency).toBe('USD');
    expect(getCountryDefaults('GB').clock).toBe('24h');
    expect(getCountryDefaults('PK').currency).toBe('PKR');
  });

  it('formats minor currency units cleanly', () => {
    const formatted = formatCurrencyMinor(250000, 'USD', 'en', 'latn');
    expect(formatted).toContain('2,500');
  });

  it('formats dates in the requested time zone', () => {
    const d = new Date('2026-12-04T12:00:00.000Z');
    const formatted = formatDateInZone(d, {
      locale: 'en',
      timeZone: 'UTC',
      dateFormat: 'yyyy-MM-dd',
      numeralSystem: 'latn',
    });
    expect(formatted).toBe('2026-12-04');
  });
});

describe('Server Handlers', () => {
  it('returns health status without exposing secrets', () => {
    const health = getHealthStatus();
    expect(health.ok).toBe(true);
    expect(typeof health.assistantConfigured).toBe('boolean');
  });

  it('returns verified session status', () => {
    const status = getSessionStatus({
      uid: 'u1',
      email: 'u1@example.com',
      emailVerified: true,
    });
    expect(status.uid).toBe('u1');
    expect(status.emailVerified).toBe(true);
  });
});

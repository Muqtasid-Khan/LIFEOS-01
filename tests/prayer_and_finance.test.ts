import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../shared/constants.ts';
import { calculatePrayerTimesForDate } from '../src/lib/prayerService.ts';
import {
  computeBudgetStatuses,
  hashPinWithSalt,
  summarizeTransactionsByCurrency,
  transactionsToCsv,
} from '../src/lib/financeCalc.ts';

describe('Prayer Times Engine (adhan)', () => {
  const sampleDate = new Date(Date.UTC(2026, 11, 4, 12, 0, 0));

  it('computes different Asr times between Standard (Shafi) and Hanafi madhabs in Karachi', () => {
    const shafi = calculatePrayerTimesForDate(
      sampleDate,
      24.8607,
      67.0011,
      'Karachi',
      'standard'
    );
    const hanafi = calculatePrayerTimesForDate(
      sampleDate,
      24.8607,
      67.0011,
      'Karachi',
      'hanafi'
    );
    expect(hanafi.asr.getTime()).toBeGreaterThan(shafi.asr.getTime());
    expect(shafi.fajr.getTime()).toBeLessThan(shafi.sunrise.getTime());
    expect(shafi.maghrib.getTime()).toBeGreaterThan(shafi.asr.getTime());
  });

  it('applies user minute adjustments accurately', () => {
    const base = calculatePrayerTimesForDate(sampleDate, 24.8607, 67.0011, 'Karachi', 'hanafi');
    const shifted = calculatePrayerTimesForDate(
      sampleDate,
      24.8607,
      67.0011,
      'Karachi',
      'hanafi',
      JSON.stringify({ maghrib: 4, fajr: -2 })
    );
    expect(shifted.maghrib.getTime() - base.maghrib.getTime()).toBe(4 * 60_000);
    expect(shifted.fajr.getTime() - base.fajr.getTime()).toBe(-2 * 60_000);
  });

  it('produces different prayer times for different geographic coordinates', () => {
    const karachi = calculatePrayerTimesForDate(sampleDate, 24.8607, 67.0011, 'Karachi', 'standard');
    const london = calculatePrayerTimesForDate(sampleDate, 51.5072, -0.1276, 'MoonsightingCommittee', 'standard');
    expect(karachi.maghrib.getTime()).not.toBe(london.maghrib.getTime());
  });
});

describe('Finance Ledger & Multi-Currency Isolation', () => {
  it('keeps multi-currency summaries strictly separated with no fabricated FX rates', () => {
    const summary = summarizeTransactionsByCurrency([
      { txType: 'income', amountMinor: 50000, currency: 'USD' },
      { txType: 'expense', amountMinor: 12000, currency: 'USD' },
      { txType: 'income', amountMinor: 1000000, currency: 'PKR' },
      { txType: 'expense', amountMinor: 250000, currency: 'PKR' },
    ]);
    expect(summary).toHaveLength(2);
    const pkr = summary.find((s) => s.currency === 'PKR')!;
    const usd = summary.find((s) => s.currency === 'USD')!;
    expect(pkr.netMinor).toBe(750000);
    expect(usd.netMinor).toBe(38000);
  });

  it('tracks monthly category budgets and detects over-budget categories', () => {
    const statuses = computeBudgetStatuses(
      [
        {
          uid: 'u1',
          category: 'Groceries',
          limitMinor: 30000,
          currency: 'USD',
          monthKey: '2026-12',
          schemaVersion: SCHEMA_VERSION,
        },
      ],
      [
        {
          txType: 'expense',
          amountMinor: 35000,
          currency: 'USD',
          category: 'Groceries',
          dateIso: '2026-12-03',
        },
      ]
    );
    expect(statuses[0].overBudget).toBe(true);
    expect(statuses[0].pct).toBe(117);
  });

  it('escapes CSV values cleanly and hashes PINs deterministically per salt', async () => {
    const csv = transactionsToCsv([
      {
        uid: 'u1',
        txType: 'expense',
        amountMinor: 1550,
        currency: 'USD',
        exchangeRateToPrimary: null,
        category: 'Food, Dining',
        walletLabel: 'Main',
        dateIso: '2026-12-04',
        note: 'Lunch "Team"',
        isDemo: false,
        schemaVersion: SCHEMA_VERSION,
      },
    ]);
    expect(csv).toContain('"Food, Dining"');
    expect(csv).toContain('"Lunch ""Team"""');

    const h1 = await hashPinWithSalt('1234', 'salt_a');
    const h2 = await hashPinWithSalt('1234', 'salt_b');
    expect(h1).not.toBe(h2);
    expect(h1).toHaveLength(64);
  });
});

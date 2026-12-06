import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../shared/constants.ts';
import { CalendarEventSchema, FinanceTransactionSchema, GoalItemSchema } from '../shared/schemas.ts';
import { fitNonOverlappingDayBlocks, hhmmToMinutes, minutesToHhmm } from '../src/lib/scheduleEngine.ts';

describe('Schedule De-confliction Engine', () => {
  it('shifts proposed blocks around fixed meetings and prayer windows without overlaps', () => {
    const fixed = [
      { title: 'Lecture', startMinute: hhmmToMinutes('10:00'), endMinute: hhmmToMinutes('11:00'), source: 'calendar' as const },
      { title: 'Dhuhr', startMinute: hhmmToMinutes('12:30'), endMinute: hhmmToMinutes('12:50'), source: 'prayer' as const },
    ];
    const proposed = [
      { title: 'Deep Work', startHhmm: '10:15', durationMinutes: 60 },
      { title: 'Lunch & Review', startHhmm: '12:15', durationMinutes: 30 },
    ];
    const result = fitNonOverlappingDayBlocks(fixed, proposed);
    expect(result).toHaveLength(2);
    // First block shifts after Lecture (11:00 + 5 = 11:05 -> 12:05)
    expect(result[0].shiftedFromOverlap).toBe(true);
    expect(result[0].startHhmm).toBe('11:05');
    expect(result[0].endHhmm).toBe('12:05');
    // Second block overlaps Dhuhr (12:30-12:50), so shifts to 12:55 -> 13:25
    expect(result[1].shiftedFromOverlap).toBe(true);
    expect(result[1].startHhmm).toBe('12:55');
  });

  it('drops overflow blocks that exceed 22:30 cleanly', () => {
    const result = fitNonOverlappingDayBlocks(
      [{ title: 'Late Shift', startMinute: hhmmToMinutes('21:30'), endMinute: hhmmToMinutes('22:25'), source: 'calendar' }],
      [{ title: 'Extra Task', startHhmm: '21:45', durationMinutes: 45 }]
    );
    expect(result).toHaveLength(0);
    expect(minutesToHhmm(hhmmToMinutes('09:05'))).toBe('09:05');
  });
});

describe('Additional Domain Schemas', () => {
  it('validates Goal, CalendarEvent, and FinanceTransaction schemas', () => {
    const goal = GoalItemSchema.parse({
      uid: 'u1',
      title: 'Finish Semester Strong',
      category: 'Study',
      horizon: 'medium',
      status: 'active',
      progress: 40,
      targetDate: '2027-01-15',
      milestones: [{ id: 'm1', title: 'Midterm prep', done: true }],
      isDemo: false,
      schemaVersion: SCHEMA_VERSION,
    });
    expect(goal.milestones).toHaveLength(1);

    const ev = CalendarEventSchema.parse({
      uid: 'u1',
      title: 'Weekly Sync',
      description: '',
      calendarId: 'work',
      startIso: '2026-12-04T09:00',
      endIso: '2026-12-04T10:00',
      allDay: false,
      timeZone: 'UTC',
      location: 'Online',
      rrule: null,
      exdates: [],
      overridesJson: '',
      linkedTaskId: null,
      reminderMinutes: 10,
      isDemo: false,
      schemaVersion: SCHEMA_VERSION,
    });
    expect(ev.timeZone).toBe('UTC');

    expect(() =>
      FinanceTransactionSchema.parse({
        uid: 'u1',
        txType: 'expense',
        amountMinor: -500,
        currency: 'USD',
        exchangeRateToPrimary: null,
        category: 'Food',
        walletLabel: 'Card',
        dateIso: '2026-12-04',
        note: '',
        isDemo: false,
        schemaVersion: SCHEMA_VERSION,
      })
    ).toThrow();
  });
});

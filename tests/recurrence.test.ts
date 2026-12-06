import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../shared/constants.ts';
import type { CalendarEventInput } from '../shared/schemas.ts';
import {
  buildRRuleString,
  expandEventInstances,
  parseRRule,
} from '../src/lib/recurrence.ts';

function makeEvent(overrides: Partial<CalendarEventInput> = {}): CalendarEventInput {
  return {
    uid: 'user_1',
    title: 'CS Lecture',
    description: '',
    calendarId: 'study',
    startIso: '2026-11-30T10:00',
    endIso: '2026-11-30T11:00',
    allDay: false,
    timeZone: 'Asia/Karachi',
    location: 'Room 204',
    rrule: 'FREQ=WEEKLY;BYDAY=MO,WE',
    exdates: [],
    overridesJson: '',
    linkedTaskId: null,
    reminderMinutes: 15,
    isDemo: false,
    schemaVersion: SCHEMA_VERSION,
    ...overrides,
  };
}

describe('Calendar Recurrence Engine', () => {
  it('parses and builds RRULE strings symmetrically', () => {
    const raw = 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=6';
    const parsed = parseRRule(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.freq).toBe('WEEKLY');
    expect(parsed?.interval).toBe(2);
    expect(parsed?.byDay).toEqual(['MO', 'WE']);
    expect(parsed?.count).toBe(6);
    expect(buildRRuleString(parsed!)).toBe(raw);
  });

  it('expands weekly Mon/Wed across month boundaries', () => {
    // 2026-11-30 is Monday, 2026-12-02 is Wednesday, 2026-12-07 is Monday
    const ev = makeEvent();
    const instances = expandEventInstances('ev_1', ev, '2026-11-30', '2026-12-09');
    expect(instances.map((i) => i.occurrenceDateIso)).toEqual([
      '2026-11-30',
      '2026-12-02',
      '2026-12-07',
      '2026-12-09',
    ]);
    expect(instances[0].startIso).toBe('2026-11-30T10:00');
  });

  it('applies single-occurrence delete (exdates) and single-occurrence edit (overridesJson)', () => {
    const ev = makeEvent({
      exdates: ['2026-12-02'],
      overridesJson: JSON.stringify({
        '2026-12-07': {
          title: 'Guest Seminar',
          startIso: '2026-12-07T14:00',
          endIso: '2026-12-07T15:30',
        },
      }),
    });

    const instances = expandEventInstances('ev_1', ev, '2026-11-30', '2026-12-09');
    expect(instances.map((i) => i.occurrenceDateIso)).toEqual([
      '2026-11-30',
      '2026-12-07',
      '2026-12-09',
    ]);
    const edited = instances.find((i) => i.occurrenceDateIso === '2026-12-07');
    expect(edited?.title).toBe('Guest Seminar');
    expect(edited?.startIso).toBe('2026-12-07T14:00');
  });

  it('handles monthly last-Friday (-1FR) ordinal rule accurately', () => {
    const ev = makeEvent({
      startIso: '2026-10-30T09:00',
      endIso: '2026-10-30T10:00',
      rrule: 'FREQ=MONTHLY;BYDAY=-1FR',
    });
    const instances = expandEventInstances('ev_2', ev, '2026-10-01', '2026-12-31');
    expect(instances.map((i) => i.occurrenceDateIso)).toEqual([
      '2026-10-30',
      '2026-11-27',
      '2026-12-25',
    ]);
  });
});

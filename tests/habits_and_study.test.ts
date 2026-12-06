import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../shared/constants.ts';
import type { HabitItemInput, HabitLogInput } from '../shared/schemas.ts';
import { computeHabitMetrics } from '../src/lib/habits.ts';
import {
  calculateAttendanceSummary,
  calculateWeightedGpa,
  generateExamRevisionSchedule,
  scorePctToGrade,
} from '../src/lib/studyCalc.ts';

const baseHabit: HabitItemInput = {
  uid: 'user_1',
  title: 'Evening Walk',
  habitType: 'duration',
  frequency: 'daily',
  targetValue: 1,
  unit: 'min',
  graceDays: 1,
  currentStreak: 0,
  consistency30d: 0,
  lastCompletedDate: null,
  restDays: [0], // Sunday rest day
  isDemo: false,
  schemaVersion: SCHEMA_VERSION,
};

function makeLog(date: string, status: HabitLogInput['status']): HabitLogInput {
  return {
    uid: 'user_1',
    habitId: 'h1',
    date,
    status,
    value: status === 'done' ? 1 : 0,
    note: '',
    schemaVersion: SCHEMA_VERSION,
  };
}

describe('Forgiving Habit Streak & Consistency Logic', () => {
  it('preserves streak across a single missed day when graceDays=1', () => {
    // Today is 2026-12-04 (Fri). Nov 29 is Sun (restDay). Miss on Dec 3 (Thu) is covered by 1 grace day.
    const logs: HabitLogInput[] = [
      makeLog('2026-12-04', 'done'),
      // Dec 3 missed (single grace day)
      makeLog('2026-12-02', 'done'),
      makeLog('2026-12-01', 'done'),
      makeLog('2026-11-30', 'done'),
      makeLog('2026-11-28', 'done'),
    ];
    const metrics = computeHabitMetrics(baseHabit, logs, '2026-12-04');
    expect(metrics.currentStreak).toBe(5);
    expect(metrics.graceDaysUsedThisWeek).toBe(1);
    expect(metrics.supportiveMessageKey).toBe('habits.supportiveDoneToday');
  });

  it('resets streak after two consecutive misses when graceDays=1', () => {
    const logs: HabitLogInput[] = [
      makeLog('2026-12-04', 'done'),
      // Dec 3 missed (grace used)
      // Dec 2 missed (second miss -> streak breaks)
      makeLog('2026-12-01', 'done'),
    ];
    const metrics = computeHabitMetrics(baseHabit, logs, '2026-12-04');
    expect(metrics.currentStreak).toBe(1);
  });

  it('excludes configured rest days from consistency penalty and breaks', () => {
    // 2026-11-29 is Sunday (day 0 = restDay)
    const logs: HabitLogInput[] = [
      makeLog('2026-11-30', 'done'),
      makeLog('2026-11-28', 'done'),
    ];
    const metrics = computeHabitMetrics(baseHabit, logs, '2026-11-30');
    expect(metrics.currentStreak).toBe(2);
  });
});

describe('Study Calculations (GPA, Attendance, Revision Plan)', () => {
  it('computes credit-weighted GPA accurately', () => {
    const gpa = calculateWeightedGpa([
      { credits: 3, gradePoints: 4.0 }, // 12.0
      { credits: 4, gradePoints: 3.0 }, // 12.0
      { credits: 3, gradePoints: 3.3 }, // 9.9 -> sum 33.9 / 10 = 3.39
    ]);
    expect(gpa).toBe(3.39);
    expect(scorePctToGrade(95).letter).toBe('A');
    expect(scorePctToGrade(95).points).toBe(4);
  });

  it('computes attendance % ignoring cancelled classes and detects belowTarget', () => {
    const summary = calculateAttendanceSummary(
      [
        { status: 'present' },
        { status: 'late' },
        { status: 'absent' },
        { status: 'cancelled' },
      ],
      75
    );
    expect(summary.totalSessions).toBe(3);
    expect(summary.attendedCount).toBe(2);
    expect(summary.percentage).toBe(67);
    expect(summary.belowTarget).toBe(true);
  });

  it('generates evenly spaced revision topics before exam date', () => {
    const plan = generateExamRevisionSchedule(
      ['Graphs', 'Dynamic Programming', 'Greedy'],
      '2026-12-01',
      '2026-12-10'
    );
    expect(plan).toHaveLength(3);
    expect(plan[0].targetDateIso).toBe('2026-12-01');
    expect(plan[2].targetDateIso < '2026-12-10').toBe(true);
  });
});

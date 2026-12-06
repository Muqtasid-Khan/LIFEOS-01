import type { AttendanceLogInput, GradeEntryInput } from '../../shared/schemas.ts';

export interface GradeScaleMapping {
  minPct: number;
  letter: string;
  pointsRatio: number; // fraction of scale max (e.g. 1.0 -> 4.0 on 4.0 scale)
}

export const DEFAULT_GRADE_MAPPING: GradeScaleMapping[] = [
  { minPct: 93, letter: 'A', pointsRatio: 1.0 },
  { minPct: 90, letter: 'A-', pointsRatio: 0.925 },
  { minPct: 87, letter: 'B+', pointsRatio: 0.825 },
  { minPct: 83, letter: 'B', pointsRatio: 0.75 },
  { minPct: 80, letter: 'B-', pointsRatio: 0.675 },
  { minPct: 77, letter: 'C+', pointsRatio: 0.575 },
  { minPct: 73, letter: 'C', pointsRatio: 0.5 },
  { minPct: 70, letter: 'C-', pointsRatio: 0.425 },
  { minPct: 60, letter: 'D', pointsRatio: 0.25 },
  { minPct: 0, letter: 'F', pointsRatio: 0 },
];

export function scorePctToGrade(scorePct: number, scaleMax = 4.0): { letter: string; points: number } {
  const clamped = Math.max(0, Math.min(100, scorePct));
  const row = DEFAULT_GRADE_MAPPING.find((m) => clamped >= m.minPct) ?? DEFAULT_GRADE_MAPPING[DEFAULT_GRADE_MAPPING.length - 1];
  return {
    letter: row.letter,
    points: Number((row.pointsRatio * scaleMax).toFixed(2)),
  };
}

export function calculateWeightedGpa(grades: Pick<GradeEntryInput, 'credits' | 'gradePoints'>[]): number {
  let totalWeighted = 0;
  let totalCredits = 0;
  for (const g of grades) {
    if (g.credits <= 0) continue;
    totalWeighted += g.credits * g.gradePoints;
    totalCredits += g.credits;
  }
  if (totalCredits === 0) return 0;
  return Number((totalWeighted / totalCredits).toFixed(2));
}

export function calculateAttendanceSummary(
  logs: Pick<AttendanceLogInput, 'status'>[],
  targetPct: number
): {
  totalSessions: number;
  attendedCount: number;
  percentage: number;
  belowTarget: boolean;
} {
  const active = logs.filter((l) => l.status !== 'cancelled');
  if (active.length === 0) {
    return { totalSessions: 0, attendedCount: 0, percentage: 100, belowTarget: false };
  }
  const attendedCount = active.filter((l) => l.status === 'present' || l.status === 'late').length;
  const percentage = Math.round((attendedCount / active.length) * 100);
  return {
    totalSessions: active.length,
    attendedCount,
    percentage,
    belowTarget: percentage < targetPct,
  };
}

export interface RevisionPlanItem {
  topic: string;
  targetDateIso: string;
  completed: boolean;
}

export function generateExamRevisionSchedule(
  topics: string[],
  startDateIso: string,
  examDateIso: string
): RevisionPlanItem[] {
  const cleanedTopics = topics.map((t) => t.trim()).filter(Boolean);
  if (cleanedTopics.length === 0) return [];

  const startMs = new Date(`${startDateIso}T00:00:00Z`).getTime();
  const examMs = new Date(`${examDateIso}T00:00:00Z`).getTime();
  // Leave the final day before exam for review if possible
  const availableDays = Math.max(1, Math.floor((examMs - startMs) / 86_400_000));

  return cleanedTopics.map((topic, idx) => {
    const dayOffset = Math.min(
      availableDays - 1,
      Math.floor((idx * availableDays) / cleanedTopics.length)
    );
    const d = new Date(startMs + Math.max(0, dayOffset) * 86_400_000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return {
      topic,
      targetDateIso: `${y}-${m}-${day}`,
      completed: false,
    };
  });
}

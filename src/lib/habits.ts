import type { HabitItemInput, HabitLogInput } from '../../shared/schemas.ts';

export interface HabitMetrics {
  consistency30d: number;
  currentStreak: number;
  graceDaysUsedThisWeek: number;
  todayStatus: HabitLogInput['status'] | 'pending';
  supportiveMessageKey: 'habits.supportiveKeepGoing' | 'habits.supportiveGraceProtected' | 'habits.supportiveRestDay' | 'habits.supportiveDoneToday';
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeHabitMetrics(
  habit: HabitItemInput,
  logs: HabitLogInput[],
  todayIso: string
): HabitMetrics {
  const byDate = new Map<string, HabitLogInput>();
  for (const log of logs) {
    byDate.set(log.date, log);
  }

  const restDays = new Set(habit.restDays ?? []);
  const maxGracePer7Days = Math.max(0, Math.min(3, habit.graceDays ?? 1));
  const todayUtc = new Date(`${todayIso}T00:00:00Z`);

  // 1) Compute 30-day rolling consistency (percentage of non-rest days completed or covered by rest)
  let activeDays30 = 0;
  let completedDays30 = 0;

  for (let i = 0; i < 30; i++) {
    const d = new Date(todayUtc.getTime());
    d.setUTCDate(todayUtc.getUTCDate() - i);
    const iso = toIsoDate(d);
    const dow = d.getUTCDay();
    const log = byDate.get(iso);

    if (restDays.has(dow) || log?.status === 'rest') {
      continue; // Rest days never penalize consistency
    }

    activeDays30 += 1;
    if (log?.status === 'done' || log?.status === 'grace') {
      completedDays30 += 1;
    }
  }

  const consistency30d =
    activeDays30 === 0 ? 100 : Math.round((completedDays30 / activeDays30) * 100);

  // 2) Compute forgiving streak walking backwards from today (allowing up to graceDays per 7-day block)
  let streak = 0;
  let graceUsedInCurrentWindow = 0;
  let usedGraceRecently = false;

  for (let i = 0; i < 365; i++) {
    const d = new Date(todayUtc.getTime());
    d.setUTCDate(todayUtc.getUTCDate() - i);
    const iso = toIsoDate(d);
    const dow = d.getUTCDay();
    const log = byDate.get(iso);

    if (i > 0 && i % 7 === 0) {
      graceUsedInCurrentWindow = 0;
    }

    if (restDays.has(dow) || log?.status === 'rest') {
      continue;
    }

    if (log?.status === 'done') {
      streak += 1;
      continue;
    }

    // If today is still pending (not yet logged), don't break streak from yesterday
    if (i === 0 && !log) {
      continue;
    }

    if (log?.status === 'grace' || graceUsedInCurrentWindow < maxGracePer7Days) {
      graceUsedInCurrentWindow += 1;
      if (i <= 2) usedGraceRecently = true;
      continue;
    }

    break;
  }

  // Count grace used in last 7 days
  let graceDaysUsedThisWeek = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(todayUtc.getTime());
    d.setUTCDate(todayUtc.getUTCDate() - i);
    const iso = toIsoDate(d);
    const dow = d.getUTCDay();
    const log = byDate.get(iso);
    if (restDays.has(dow) || log?.status === 'rest') continue;
    if (log?.status === 'grace' || (i > 0 && !log)) {
      graceDaysUsedThisWeek += 1;
    }
  }

  const todayDow = todayUtc.getUTCDay();
  const todayLog = byDate.get(todayIso);
  const todayStatus: HabitMetrics['todayStatus'] =
    todayLog?.status ?? (restDays.has(todayDow) ? 'rest' : 'pending');

  let supportiveMessageKey: HabitMetrics['supportiveMessageKey'] = 'habits.supportiveKeepGoing';
  if (todayStatus === 'done') supportiveMessageKey = 'habits.supportiveDoneToday';
  else if (todayStatus === 'rest') supportiveMessageKey = 'habits.supportiveRestDay';
  else if (usedGraceRecently) supportiveMessageKey = 'habits.supportiveGraceProtected';

  return {
    consistency30d,
    currentStreak: streak,
    graceDaysUsedThisWeek,
    todayStatus,
    supportiveMessageKey,
  };
}

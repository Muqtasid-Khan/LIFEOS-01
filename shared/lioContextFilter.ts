import type { ModuleId } from './constants.ts';

export type SensitiveAiCategory = 'spiritual' | 'finance' | 'journal';

export interface MinimalTaskForContext {
  title: string;
  priority: string;
  status: string;
  dueDate: string | null;
}

export interface MinimalEventForContext {
  title: string;
  startHhmm: string;
  endHhmm: string;
  allDay: boolean;
}

const SPIRITUAL_KEYWORDS = [
  'prayer',
  'prayers',
  'salah',
  'salat',
  'namaz',
  'fajr',
  'dhuhr',
  'zuhr',
  'asr',
  'maghrib',
  'isha',
  'tahajjud',
  'taraweeh',
  'quran',
  'ramadan',
  'fasting',
  'iftar',
  'suhoor',
  'dhikr',
  'dua',
  'hijri',
  'spiritual',
  'faith',
  'نماز',
  'فجر',
  'ظہر',
  'عصر',
  'مغرب',
  'عشاء',
  'قرآن',
  'روزہ',
  'افطار',
  'سحری',
  'دعا',
  'تسبیح',
] as const;

const FINANCE_KEYWORDS = [
  'finance',
  'money',
  'budget',
  'budgets',
  'expense',
  'expenses',
  'income',
  'saving',
  'savings',
  'bill',
  'bills',
  'net worth',
  'spend',
  'spent',
  'spending',
  'salary',
  'wage',
  'wages',
  'earnings',
  'pending pay',
  'rupee',
  'rupees',
  'pkr',
  'usd',
  'kharcha',
  'hisab',
  'خرچہ',
  'بجٹ',
  'آمدنی',
  'بچت',
] as const;

const JOURNAL_KEYWORDS = [
  'journal',
  'diary',
  'reflection',
  'reflections',
  'mood',
  'note',
  'notes',
  'wrote',
  'ڈائری',
  'نوٹس',
] as const;

export function detectNeededSensitiveCategories(queryText: string): Set<SensitiveAiCategory> {
  const lower = queryText.toLowerCase();
  const needed = new Set<SensitiveAiCategory>();

  if (SPIRITUAL_KEYWORDS.some((kw) => lower.includes(kw))) {
    needed.add('spiritual');
  }
  if (FINANCE_KEYWORDS.some((kw) => lower.includes(kw))) {
    needed.add('finance');
  }
  if (JOURNAL_KEYWORDS.some((kw) => lower.includes(kw))) {
    needed.add('journal');
  }
  return needed;
}

export function shouldIncludeSensitiveContext(
  category: SensitiveAiCategory,
  allowedCategories: readonly string[] | undefined,
  queryText: string
): boolean {
  if (!allowedCategories || !allowedCategories.includes(category)) {
    return false;
  }
  return detectNeededSensitiveCategories(queryText).has(category);
}

export function selectRelevantTasksForToday<
  T extends { data: { title: string; priority: string; status: string; dueDate: string | null } },
>(
  tasks: readonly T[],
  todayIso: string,
  allowedCategories: readonly string[] | undefined,
  limit = 8
): MinimalTaskForContext[] {
  if (!allowedCategories?.includes('tasks')) {
    return [];
  }

  const open = tasks.filter((t) => t.data.status !== 'done' && t.data.status !== 'cancelled');
  const priorityScore: Record<string, number> = {
    urgent: 4,
    high: 3,
    normal: 2,
    low: 1,
  };

  return open
    .filter((t) => {
      if (t.data.dueDate && t.data.dueDate <= todayIso) return true;
      if (t.data.status === 'in_progress') return true;
      return t.data.priority === 'urgent' || t.data.priority === 'high';
    })
    .sort((a, b) => {
      const aDueToday = a.data.dueDate && a.data.dueDate <= todayIso ? 1 : 0;
      const bDueToday = b.data.dueDate && b.data.dueDate <= todayIso ? 1 : 0;
      if (aDueToday !== bDueToday) return bDueToday - aDueToday;
      return (priorityScore[b.data.priority] ?? 0) - (priorityScore[a.data.priority] ?? 0);
    })
    .slice(0, limit)
    .map((t) => ({
      title: t.data.title.slice(0, 160),
      priority: t.data.priority,
      status: t.data.status,
      dueDate: t.data.dueDate,
    }));
}

export function getMinimalModuleHint(enabledModules?: readonly ModuleId[]): string {
  if (!enabledModules || enabledModules.length === 0) {
    return 'Core modules active';
  }
  return enabledModules.join(', ');
}

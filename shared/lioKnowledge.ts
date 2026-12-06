import type { LocaleCode, ModuleId } from './constants.ts';

export interface LifeosRouteEntry {
  path: string;
  labelKey: string;
  moduleId?: ModuleId;
  requiresAuth: boolean;
  summary: string;
  keywords: readonly string[];
}

export const LIFEOS_ROUTES: readonly LifeosRouteEntry[] = [
  {
    path: '/',
    labelKey: 'lio.routes.home',
    requiresAuth: false,
    summary: 'LIFEOS public overview, founder attribution (Muqtasid Khan), role showcase, and language selection.',
    keywords: ['home', 'landing', 'about', 'lifeos', 'founder', 'overview', 'muqtasid'],
  },
  {
    path: '/privacy',
    labelKey: 'lio.routes.privacy',
    requiresAuth: false,
    summary: 'Privacy and data governance details explaining account isolation and user data controls.',
    keywords: ['privacy policy', 'governance', 'data protection', 'security'],
  },
  {
    path: '/auth/signin',
    labelKey: 'lio.routes.signIn',
    requiresAuth: false,
    summary: 'Sign in with email/password or Google account.',
    keywords: ['sign in', 'login', 'account access'],
  },
  {
    path: '/auth/register',
    labelKey: 'lio.routes.register',
    requiresAuth: false,
    summary: 'Create a new LIFEOS account.',
    keywords: ['register', 'sign up', 'create account'],
  },
  {
    path: '/onboarding',
    labelKey: 'lio.routes.onboarding',
    requiresAuth: true,
    summary: 'Guided setup for language, country, timezone, roles, responsibilities, modules, and theme.',
    keywords: ['onboarding', 'initial setup', 'welcome setup'],
  },
  {
    path: '/app',
    labelKey: 'nav.today',
    moduleId: 'today',
    requiresAuth: true,
    summary:
      'Today Dashboard with customizable drag/reorder widgets, quick task add, Today glance stats, schedule, priority tasks, habit check-ins, goal progress, and Plan & Assist card.',
    keywords: ['today', 'dashboard', 'overview', 'widgets', 'customize', 'home screen', 'aaj'],
  },
  {
    path: '/app/tasks',
    labelKey: 'nav.tasks',
    moduleId: 'tasks',
    requiresAuth: true,
    summary:
      'Tasks workspace with List, Board (Kanban), and Matrix (Eisenhower quadrants) views, filters (All, Today, Upcoming, Overdue, Completed), quick-add syntax (today, tomorrow, !urgent, !high), subtasks, bulk complete, and 1-hour calendar block scheduling.',
    keywords: ['task', 'tasks', 'todo', 'kanban', 'matrix', 'eisenhower', 'subtask', 'priority', 'kaam'],
  },
  {
    path: '/app/calendar',
    labelKey: 'nav.calendar',
    moduleId: 'calendar',
    requiresAuth: true,
    summary:
      'Calendar with Day, Week, Month, Agenda, and Year views, multiple color-coded calendars, recurring events, overlap conflict detection, Hijri dates (when enabled), and a side panel to time-block open tasks.',
    keywords: ['calendar', 'schedule', 'event', 'time block', 'meeting', 'recurrence', 'agenda', 'hijri'],
  },
  {
    path: '/app/goals',
    labelKey: 'nav.goals',
    moduleId: 'goals',
    requiresAuth: true,
    summary:
      'Goals tracker with short/medium/long-term horizons, numeric targets or percentage tracking, and interactive milestones that recalculate goal progress automatically.',
    keywords: ['goal', 'goals', 'milestone', 'target', 'horizon', 'maqsad', 'hadaf'],
  },
  {
    path: '/app/habits',
    labelKey: 'nav.habits',
    moduleId: 'habits',
    requiresAuth: true,
    summary:
      'Habits & routines tracker supporting daily/weekly/monthly frequencies, yes/no, count, or duration habits, scheduled rest days, weekly grace days, 30-day consistency %, and streak tracking.',
    keywords: ['habit', 'habits', 'routine', 'streak', 'grace day', 'rest day', 'consistency', 'aadat'],
  },
  {
    path: '/app/notes',
    labelKey: 'nav.notes',
    moduleId: 'notes',
    requiresAuth: true,
    summary:
      'Notes & Journal with All/Notes/Journal tabs, pinning, mood & tag search, reflection prompts, and an optional local Journal PIN lock.',
    keywords: ['note', 'notes', 'journal', 'diary', 'reflection', 'pin lock', 'mood', 'tags'],
  },
  {
    path: '/app/reports',
    labelKey: 'nav.reports',
    moduleId: 'reports',
    requiresAuth: true,
    summary:
      'Analytics & Reports with 7d/30d/90d/All-time range selector, Chart and Table views, real task/habit/study/finance summaries, Summarize week AI trigger, CSV export, and Print.',
    keywords: ['report', 'reports', 'analytics', 'csv', 'print', 'chart', 'weekly review', 'statistics'],
  },
  {
    path: '/app/study',
    labelKey: 'nav.study',
    moduleId: 'study_core',
    requiresAuth: true,
    summary:
      'Study hub with 8 tabs: Subjects, Timetable, Assignments, Exams (with revision schedule generator), Attendance (threshold warning), Grades & GPA, Research stages, and Focus Timer.',
    keywords: ['study', 'subject', 'timetable', 'assignment', 'exam', 'attendance', 'gpa', 'research', 'timer', 'parhai'],
  },
  {
    path: '/app/work',
    labelKey: 'nav.work',
    moduleId: 'work',
    requiresAuth: true,
    summary:
      'Work & Career module for tracking projects (status, client/team, deadline), meetings with agenda notes, and skills growth.',
    keywords: ['work', 'project', 'meeting', 'agenda', 'skill', 'career', 'freelance', 'business'],
  },
  {
    path: '/app/home',
    labelKey: 'nav.home',
    moduleId: 'home',
    requiresAuth: true,
    summary:
      'Home & Household module with 4 tabs: recurring Chores, Groceries list, Meal plan (with one-tap add ingredients to grocery list), and linked Home bills from Finance.',
    keywords: ['home', 'household', 'chore', 'grocery', 'groceries', 'meal', 'home bill', 'ghar'],
  },
  {
    path: '/app/wage',
    labelKey: 'nav.wage',
    moduleId: 'wage',
    requiresAuth: true,
    summary:
      'Daily Work & Wages module built for simple large-button tracking of worked or rest days, agreed daily pay, pending vs received earnings, and one-tap mark paid.',
    keywords: ['wage', 'daily work', 'pay', 'pending pay', 'worked', 'earnings', 'mazdoori', 'dihadi'],
  },
  {
    path: '/app/spiritual',
    labelKey: 'nav.spiritual',
    moduleId: 'spiritual',
    requiresAuth: true,
    summary:
      'Optional Spiritual & Faith module with offline Adhan prayer times by city or coordinates, Asr/method settings, Hijri calendar, Ramadan mode, Quran reading tracker, 5-prayer log, and Duas/Dhikr/Reflection counters.',
    keywords: ['spiritual', 'prayer', 'namaz', 'salah', 'adhan', 'quran', 'ramadan', 'dhikr', 'dua', 'hijri'],
  },
  {
    path: '/app/finance',
    labelKey: 'nav.finance',
    moduleId: 'finance',
    requiresAuth: true,
    summary:
      'Optional Personal Finance module with Ledger (income/expense/transfer + CSV export), Budgets, Savings goals, Recurring Bills (can link to Home), Net Worth tracker, and optional Finance PIN lock. Never stores bank or card numbers.',
    keywords: ['finance', 'money', 'budget', 'expense', 'income', 'savings', 'bill', 'net worth', 'ledger', 'kharcha'],
  },
  {
    path: '/app/family',
    labelKey: 'nav.family',
    moduleId: 'family',
    requiresAuth: true,
    summary:
      'Optional Family & Child Space for family groups (72h invite codes), shared chores/groceries/meals/events, and Supervised Child Profiles with a star-reward Child Mode (where AI is disabled).',
    keywords: ['family', 'child mode', 'kids', 'invite', 'shared chores', 'stars', 'rewards', 'khandan'],
  },
  {
    path: '/app/notifications',
    labelKey: 'nav.notifications',
    moduleId: 'notifications',
    requiresAuth: true,
    summary:
      'Reminders & Notifications inbox to create, filter, acknowledge, or delete reminders by category and view configured Quiet Hours.',
    keywords: ['notification', 'notifications', 'reminder', 'reminders', 'quiet hours', 'alert', 'yaad'],
  },
  {
    path: '/app/settings',
    labelKey: 'nav.settings',
    requiresAuth: true,
    summary:
      'Settings with 6 tabs: Profile (name, roles, responsibilities), Modules & Layout, Localization (16 languages + RTL, country, timezone, formats, currency, numerals), Appearance (Light/Dark/System, text size, reduced motion, celebrations), Privacy & Data (AI toggles, JSON export, account deletion), and Demo Data.',
    keywords: [
      'setting',
      'settings',
      'language',
      'urdu',
      'rtl',
      'theme',
      'dark mode',
      'module',
      'export',
      'delete account',
      'privacy',
      'demo data',
    ],
  },
] as const;

export const LIFEOS_ROUTE_MAP: ReadonlyMap<string, LifeosRouteEntry> = new Map(
  LIFEOS_ROUTES.map((entry) => [entry.path, entry])
);

export function isValidLifeosRoute(path: string): boolean {
  return LIFEOS_ROUTE_MAP.has(path);
}

export function getPageContextSummary(pathname: string): LifeosRouteEntry | null {
  const cleanPath = pathname.split('?')[0]?.replace(/\/+$/, '') || '/';
  return LIFEOS_ROUTE_MAP.get(cleanPath) ?? null;
}

export function findRelevantRoutes(params: {
  queryText: string;
  currentPath?: string;
  isAuthenticated: boolean;
  enabledModules?: readonly ModuleId[];
  limit?: number;
}): LifeosRouteEntry[] {
  const { queryText, currentPath, isAuthenticated, enabledModules, limit = 3 } = params;
  const text = queryText.toLowerCase();
  const enabledSet = enabledModules ? new Set<ModuleId>(enabledModules) : null;

  const scored: Array<{ entry: LifeosRouteEntry; score: number }> = [];

  for (const entry of LIFEOS_ROUTES) {
    if (entry.requiresAuth && !isAuthenticated) continue;
    if (!entry.requiresAuth && isAuthenticated && (entry.path === '/auth/signin' || entry.path === '/auth/register')) {
      continue;
    }
    if (entry.path === currentPath) continue;

    // Respect optional module gating when enabledModules is supplied
    if (entry.moduleId && enabledSet) {
      const isStudy = entry.path === '/app/study';
      const hasStudy = enabledSet.has('study_core') || enabledSet.has('study_higher');
      const isOptional = [
        'study_core',
        'study_higher',
        'work',
        'home',
        'wage',
        'spiritual',
        'finance',
        'family',
      ].includes(entry.moduleId);
      if (isOptional && !(isStudy ? hasStudy : enabledSet.has(entry.moduleId))) {
        continue;
      }
    }

    let score = 0;
    if (text.includes(entry.path.toLowerCase())) {
      score += 10;
    }
    for (const kw of entry.keywords) {
      if (kw.length > 2 && text.includes(kw)) {
        score += kw.includes(' ') ? 4 : 2;
      }
    }
    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

export const LIFEOS_KNOWLEDGE_BASE = `
LIFEOS OFFICIAL KNOWLEDGE BASE (STRICTLY FACTUAL — DO NOT INVENT FEATURES):

1. OVERVIEW & BRAND:
- Name: LIFEOS ("Your Life, Organized.")
- Official Website: https://lifeos-01.ai.studio/
- Creator & Developer: Muqtasid Khan
- Purpose: Adaptive, multilingual personal life-management platform for schoolchildren, university students, researchers, teachers, professionals, freelancers, business owners, homemakers, parents, daily-wage workers, retirees, and individuals globally.
- Supported Languages (16): English, Urdu (RTL), Simplified Chinese, Arabic (RTL), Spanish, French, German, Japanese, Korean, Hindi, Portuguese, Russian, Bengali, Indonesian, Turkish, Italian.

2. CORE WORKSPACE MODULES (Always Available Under /app):
- Today Dashboard (/app): Drag/reorder or hide/show widgets via Customize toggle; quick task add; Today glance stats; Today schedule; priority tasks; upcoming deadlines; habit check-ins; goal progress; weekly progress; Plan & Assist shortcut; load/remove Demo Data button when workspace is empty.
- Tasks (/app/tasks): Switch between List, Board (Kanban: todo, in_progress, done, cancelled), and Matrix (Eisenhower quadrants: do_first, schedule, delegate, eliminate). Filter by All, Today, Upcoming, Overdue, Completed, plus search. Quick-add syntax supports "today", "tomorrow", "!urgent", "!high". Supports subtasks, editing priority/due date/category/notes, bulk select + Complete selected, undo toast, and one-click "Schedule block" (adds a 1h block to Calendar).
- Calendar (/app/calendar): Day, Week, Month, Agenda, and Year views. Multiple color-coded calendars with visibility toggles. All-day or timed events with location and recurrence (Daily, Weekly, Monthly, Yearly). Overlap conflict warnings. Side panel "Time-block tasks" to place open tasks onto the calendar. Shows Hijri date alongside Gregorian when Muslim spiritual mode is enabled.
- Goals (/app/goals): Short-term, medium-term, and long-term horizons; statuses (active, paused, achieved, archived); track progress by 0-100% or numeric targetValue + unit; interactive milestones checklist that automatically updates progress percentage.
- Habits (/app/habits): Daily, weekly, or monthly habits tracked as Yes/No, Count, or Duration. Supports weekly Grace Days and scheduled Rest Days (Sun-Sat) that protect streak/momentum without penalty. Shows current streak and 30-day consistency %.
- Notes & Journal (/app/notes): All, Notes, and Journal tabs; search by title, tags, or mood; reflection prompts; pin notes to top; optional local Journal PIN lock for the Journal tab.
- Reports (/app/reports): Select 7d, 30d, 90d, or All time. Switch between Chart view and Table view. Summarizes completed tasks, completion rate %, average 30-day habit consistency %, study focus minutes, class attendance %, and finance totals by currency. Includes "Summarize week" (opens Plan & Assist), Export CSV, and Print.
- Notifications & Reminders (/app/notifications): Create reminders by category (task, event, habit, prayer, bill, exam, system) and date/time; filter All/Unread; Acknowledge, Acknowledge all, or Delete; displays configured Quiet Hours.

3. OPTIONAL MODULES (Enable/Disable Anytime in Settings -> Modules & Layout):
- Study (/app/study, enabled by study_core or study_higher): 8 tabs — Subjects (credits, target attendance %), Timetable (weekly class slots), Assignments (statuses: todo, in_progress, submitted, graded), Exams (auto-generates revision blocks), Attendance (logs Present/Absent/Late/Cancelled with warning below target %), Grades & GPA (semester GPA + chart), Research (stages: proposal -> literature -> methodology -> writing -> defense -> published), Focus Timer (logs study sessions).
- Work (/app/work): Projects (client/team, deadline, active/on_hold/completed), Meetings (date, time, agenda), Skills growth log.
- Home & Household (/app/home): 4 tabs — Chores (recurring due-date rotation), Groceries (checkoff & clear checked), Meal plan ("Add ingredients to grocery list" button), Home bills (synced from Finance bills flagged "Show in Home & Household module").
- Daily Work & Wages (/app/wage): Large-button tracker for daily-wage workers; log Worked or Rest days with agreed daily amount; filter All entries vs Pending pay; one-tap mark paid; multi-currency worked-days and pending/received totals.
- Spiritual & Faith (/app/spiritual, opt-in): Offline Adhan prayer times via city presets or manual latitude/longitude, calculation method & Asr juristic setting (Standard vs Hanafi), Hijri calendar, Ramadan panel (Suhoor/Iftar, fasting status, Taraweeh, Sadaqah), Quran reading page tracker, 5-prayer daily log & chart, Duas/Dhikr/Reflection counters, or Other reflective mode. Can be completely hidden/disabled in Settings -> Privacy & Data or Modules.
- Personal Finance (/app/finance, opt-in): 5 tabs — Ledger (income/expense/transfer + CSV export), Budgets (monthly limits per category), Savings goals, Recurring Bills (optional link to Home module), Net Worth (assets minus liabilities). Optional Finance PIN lock. IMPORTANT: LIFEOS never collects or stores bank account numbers, card numbers, or banking credentials.
- Family & Child Space (/app/family, opt-in): Create a family group or join via single-use 72-hour invite code; shared chores, groceries, meals, and events board; Supervised Child Profiles (ages 3-5, 6-9, 10-12) with Child Mode overlay (daily routines earning stars, reading log, star rewards, optional Guardian Exit PIN). Note: AI assistant features are strictly disabled inside Child Mode.

4. GLOBAL TOOLS, AI PLANNER & SETTINGS:
- Command Palette (Cmd+K / Ctrl+K button in top bar): Search across pages/tasks/notes and quick-add tasks.
- Plan & Assist Drawer ("Plan & Assist" in sidebar/header or Today card): Structured AI planner (Plan my day, Break down a task, Prioritize open tasks, Summarize this week). All proposals are previewed before saving, with "Undo last applied batch". Requires user sign-in, server GEMINI_API_KEY, and AI enabled in Privacy & Data.
- LIO (LifeOS Intelligent Operator): Floating voice & text companion for guidance, feature explanations, troubleshooting, and safe direct navigation links. LIO does not directly modify, create, or delete user records.
- Settings (/app/settings) has 6 tabs:
  1. Profile: Display name, multi-role selection, custom responsibilities, "Apply recommended modules".
  2. Modules & Layout: Simplified Wage Mode, Elderly/Large Mode, enable/disable optional modules, show/hide Today dashboard widgets.
  3. Localization: 16 languages (instant LTR/RTL switch), country, timezone, date format, week start (Mon/Sun/Sat), 12h/24h clock, 3-letter currency, Metric/Imperial units, Latin/Eastern Arabic numerals.
  4. Appearance: Theme (Light, Dark, System), Text Size (Normal, Large, Extra Large), Celebrations toggle, Reduced Motion toggle.
  5. Privacy & Data: Export all user Firestore data as JSON, disable Spiritual mode, toggle AI Assistant & allowed AI data categories (tasks, calendar, goals, habits, study, spiritual, finance, journal), and Permanent Account Deletion (requires re-authentication + typing DELETE).
  6. Demo Data: Load or remove sample data (tagged as demo).
`.trim();

export function getLocaleDisplayName(locale: LocaleCode): string {
  const map: Record<LocaleCode, string> = {
    en: 'English',
    ur: 'Urdu (اردو)',
    zh: 'Chinese Simplified (简体中文)',
    ar: 'Arabic (العربية)',
    es: 'Spanish (Español)',
    fr: 'French (Français)',
    de: 'German (Deutsch)',
    ja: 'Japanese (日本語)',
    ko: 'Korean (한국어)',
    hi: 'Hindi (हिन्दी)',
    pt: 'Portuguese (Português)',
    ru: 'Russian (Русский)',
    bn: 'Bengali (বাংলা)',
    id: 'Indonesian (Bahasa Indonesia)',
    tr: 'Turkish (Türkçe)',
    it: 'Italian (Italiano)',
  };
  return map[locale] ?? 'English';
}

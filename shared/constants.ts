export const ROLE_IDS = [
  'nursery_preschool',
  'primary_student',
  'middle_student',
  'high_school_student',
  'college_student',
  'university_student',
  'researcher',
  'teacher',
  'job_holder',
  'freelancer',
  'business_owner',
  'homemaker',
  'parent',
  'wage_worker',
  'retired',
  'general',
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export const FOCUS_AREAS = [
  'study',
  'work',
  'home',
  'health',
  'faith',
  'finances',
  'family',
  'learning',
  'creativity',
] as const;

export type FocusAreaId = (typeof FOCUS_AREAS)[number];

export const CORE_MODULE_IDS = [
  'today',
  'schedule',
  'tasks',
  'calendar',
  'goals',
  'habits',
  'reminders',
  'notes',
  'reports',
  'notifications',
] as const;

export const OPTIONAL_MODULE_IDS = [
  'study_core',
  'study_higher',
  'work',
  'home',
  'wage',
  'spiritual',
  'finance',
  'family',
] as const;

export const MODULE_IDS = [...CORE_MODULE_IDS, ...OPTIONAL_MODULE_IDS] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const WIDGET_IDS = [
  'today_glance',
  'today_schedule',
  'priority_tasks',
  'upcoming_deadlines',
  'habit_checkins',
  'goal_progress',
  'weekly_progress',
  'ai_plan_day',
  'study_focus',
  'work_focus',
  'home_snapshot',
  'wage_quick_panel',
  'prayer_times',
  'finance_snapshot',
  'family_snapshot',
] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

export const SPIRITUAL_MODES = ['none', 'muslim', 'other'] as const;
export type SpiritualMode = (typeof SPIRITUAL_MODES)[number];

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const TEXT_SIZES = ['normal', 'large', 'extra_large'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const CLOCK_FORMATS = ['12h', '24h'] as const;
export type ClockFormat = (typeof CLOCK_FORMATS)[number];

export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const DATE_FORMATS = ['yyyy-MM-dd', 'dd/MM/yyyy', 'MM/dd/yyyy', 'dd MMM yyyy'] as const;
export type DateFormatOption = (typeof DATE_FORMATS)[number];

export const NUMERAL_SYSTEMS = ['latn', 'arab'] as const;
export type NumeralSystem = (typeof NUMERAL_SYSTEMS)[number];

export const LOCALES = [
  'en',
  'ur',
  'zh',
  'ar',
  'es',
  'fr',
  'de',
  'ja',
  'ko',
  'hi',
  'pt',
  'ru',
  'bn',
  'id',
  'tr',
  'it',
] as const;
export type LocaleCode = (typeof LOCALES)[number];

export interface LanguageMeta {
  code: LocaleCode;
  nativeName: string;
  englishName: string;
  flag: string;
  dir: 'ltr' | 'rtl';
  bcp47: string;
  defaultCountry: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', flag: '🇺🇸', dir: 'ltr', bcp47: 'en-US', defaultCountry: 'US' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', flag: '🇵🇰', dir: 'rtl', bcp47: 'ur-PK', defaultCountry: 'PK' },
  { code: 'zh', nativeName: '简体中文', englishName: 'Chinese (Simplified)', flag: '🇨🇳', dir: 'ltr', bcp47: 'zh-CN', defaultCountry: 'CN' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', flag: '🇸🇦', dir: 'rtl', bcp47: 'ar-SA', defaultCountry: 'SA' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', flag: '🇪🇸', dir: 'ltr', bcp47: 'es-ES', defaultCountry: 'ES' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', flag: '🇫🇷', dir: 'ltr', bcp47: 'fr-FR', defaultCountry: 'FR' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', flag: '🇩🇪', dir: 'ltr', bcp47: 'de-DE', defaultCountry: 'DE' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', flag: '🇯🇵', dir: 'ltr', bcp47: 'ja-JP', defaultCountry: 'JP' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', flag: '🇰🇷', dir: 'ltr', bcp47: 'ko-KR', defaultCountry: 'KR' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', flag: '🇮🇳', dir: 'ltr', bcp47: 'hi-IN', defaultCountry: 'IN' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', flag: '🇧🇷', dir: 'ltr', bcp47: 'pt-BR', defaultCountry: 'BR' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', flag: '🇷🇺', dir: 'ltr', bcp47: 'ru-RU', defaultCountry: 'RU' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', flag: '🇧🇩', dir: 'ltr', bcp47: 'bn-BD', defaultCountry: 'BD' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', flag: '🇮🇩', dir: 'ltr', bcp47: 'id-ID', defaultCountry: 'ID' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', flag: '🇹🇷', dir: 'ltr', bcp47: 'tr-TR', defaultCountry: 'TR' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', flag: '🇮🇹', dir: 'ltr', bcp47: 'it-IT', defaultCountry: 'IT' },
] as const;

export const RTL_LOCALES: ReadonlySet<LocaleCode> = new Set(['ur', 'ar']);

export function isRtlLocale(locale: LocaleCode): boolean {
  return RTL_LOCALES.has(locale);
}

export function getLanguageMeta(code: LocaleCode): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export function normalizeLocaleCode(raw: string | null | undefined): LocaleCode | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  return (LOCALES as readonly string[]).includes(base) ? (base as LocaleCode) : null;
}

export const TASK_STATUSES = ['todo', 'in_progress', 'done', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_QUADRANTS = ['do_first', 'schedule', 'delegate', 'eliminate'] as const;
export type TaskQuadrant = (typeof TASK_QUADRANTS)[number];

export const GOAL_STATUSES = ['active', 'paused', 'achieved', 'archived'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_HORIZONS = ['short', 'medium', 'long'] as const;
export type GoalHorizon = (typeof GOAL_HORIZONS)[number];

export const HABIT_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

export const HABIT_TYPES = ['yes_no', 'count', 'duration'] as const;
export type HabitType = (typeof HABIT_TYPES)[number];

export const HABIT_LOG_STATUSES = ['done', 'rest', 'missed', 'grace'] as const;
export type HabitLogStatus = (typeof HABIT_LOG_STATUSES)[number];

export const WAGE_ATTENDANCE_STATUSES = ['worked', 'missed', 'rest'] as const;
export type WageAttendanceStatus = (typeof WAGE_ATTENDANCE_STATUSES)[number];

export const WAGE_PAYMENT_STATUSES = ['paid', 'pending', 'partial'] as const;
export type WagePaymentStatus = (typeof WAGE_PAYMENT_STATUSES)[number];

export const NOTE_TYPES = ['note', 'journal'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

export const NOTIFICATION_KINDS = ['task', 'event', 'habit', 'prayer', 'bill', 'exam', 'system'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const SEMESTER_STATUSES = ['active', 'completed', 'planned'] as const;
export type SemesterStatus = (typeof SEMESTER_STATUSES)[number];

export const ASSIGNMENT_STATUSES = ['todo', 'in_progress', 'submitted', 'graded'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'cancelled'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const RESEARCH_STAGES = ['proposal', 'literature', 'methodology', 'writing', 'defense', 'published'] as const;
export type ResearchStage = (typeof RESEARCH_STAGES)[number];

export const WORK_PROJECT_STATUSES = ['active', 'on_hold', 'completed'] as const;
export type WorkProjectStatus = (typeof WORK_PROJECT_STATUSES)[number];

export const CHORE_FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly'] as const;
export type ChoreFrequency = (typeof CHORE_FREQUENCIES)[number];

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const PRAYER_CALC_METHODS = [
  'MuslimWorldLeague',
  'NorthAmerica',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'MoonsightingCommittee',
  'Qatar',
  'Kuwait',
  'Singapore',
  'Tehran',
  'Turkey',
] as const;
export type PrayerCalcMethod = (typeof PRAYER_CALC_METHODS)[number];

export const PRAYER_LOG_STATUSES = ['none', 'on_time', 'late', 'missed', 'exempt'] as const;
export type PrayerLogStatus = (typeof PRAYER_LOG_STATUSES)[number];

export const FASTING_STATUSES = ['none', 'fasted', 'exempt', 'missed'] as const;
export type FastingStatus = (typeof FASTING_STATUSES)[number];

export const FINANCE_TX_TYPES = ['income', 'expense', 'transfer'] as const;
export type FinanceTxType = (typeof FINANCE_TX_TYPES)[number];

export const FAMILY_ROLES = ['owner', 'guardian', 'adult', 'teen'] as const;
export type FamilyRole = (typeof FAMILY_ROLES)[number];

export const CHILD_AGE_BANDS = ['3-5', '6-9', '10-12'] as const;
export type ChildAgeBand = (typeof CHILD_AGE_BANDS)[number];

export const AI_ACTION_TYPES = [
  'plan_day',
  'break_down_task',
  'weekly_review',
  'prioritize_tasks',
  'child_helper',
] as const;
export type AiActionType = (typeof AI_ACTION_TYPES)[number];

export const SCHEMA_VERSION = 1;

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

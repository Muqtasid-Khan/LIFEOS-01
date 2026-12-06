import { z } from 'zod';
import {
  AI_ACTION_TYPES,
  ASSIGNMENT_STATUSES,
  ATTENDANCE_STATUSES,
  CHILD_AGE_BANDS,
  CHORE_FREQUENCIES,
  CLOCK_FORMATS,
  DATE_FORMATS,
  FAMILY_ROLES,
  FASTING_STATUSES,
  FINANCE_TX_TYPES,
  FOCUS_AREAS,
  GOAL_HORIZONS,
  GOAL_STATUSES,
  HABIT_FREQUENCIES,
  HABIT_LOG_STATUSES,
  HABIT_TYPES,
  ID_REGEX,
  LOCALES,
  MEAL_TYPES,
  MODULE_IDS,
  NOTE_TYPES,
  NOTIFICATION_KINDS,
  NUMERAL_SYSTEMS,
  PRAYER_LOG_STATUSES,
  RESEARCH_STAGES,
  ROLE_IDS,
  SCHEMA_VERSION,
  SEMESTER_STATUSES,
  SPIRITUAL_MODES,
  TASK_PRIORITIES,
  TASK_QUADRANTS,
  TASK_STATUSES,
  TEXT_SIZES,
  THEME_MODES,
  UNIT_SYSTEMS,
  WAGE_ATTENDANCE_STATUSES,
  WAGE_PAYMENT_STATUSES,
  WIDGET_IDS,
  WORK_PROJECT_STATUSES,
} from './constants.ts';

export const ValidIdSchema = z.string().min(1).max(128).regex(ID_REGEX, 'Invalid identifier format');
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const CurrencySchema = z.string().trim().length(3).regex(/^[A-Z]{3}$/);

export const WeekStartSchema = z.union([z.literal(0), z.literal(1), z.literal(6)]);

export const UserProfileSchema = z.object({
  uid: ValidIdSchema,
  displayName: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  locale: z.enum(LOCALES),
  country: z.string().trim().min(2).max(10),
  timeZone: z.string().trim().min(1).max(100),
  dateFormat: z.enum(DATE_FORMATS),
  weekStart: WeekStartSchema,
  clock: z.enum(CLOCK_FORMATS),
  currency: CurrencySchema,
  units: z.enum(UNIT_SYSTEMS),
  numeralSystem: z.enum(NUMERAL_SYSTEMS),
  roles: z.array(z.enum(ROLE_IDS)).max(16),
  responsibilities: z.array(z.string().trim().min(1).max(60)).max(20),
  focusAreas: z.array(z.enum(FOCUS_AREAS)).max(9),
  onboardingCompleted: z.boolean(),
  onboardingStep: z.number().int().min(0).max(8),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type UserProfileInput = z.infer<typeof UserProfileSchema>;

export const ModulesSettingsSchema = z.object({
  uid: ValidIdSchema,
  enabledModules: z.array(z.enum(MODULE_IDS)).max(30),
  moduleOrder: z.array(z.enum(MODULE_IDS)).max(30),
  simplifiedWageMode: z.boolean(),
  elderlyLargeMode: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ModulesSettingsInput = z.infer<typeof ModulesSettingsSchema>;

export const DashboardLayoutSettingsSchema = z.object({
  uid: ValidIdSchema,
  widgetOrder: z.array(z.enum(WIDGET_IDS)).max(30),
  hiddenWidgets: z.array(z.enum(WIDGET_IDS)).max(30),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type DashboardLayoutSettingsInput = z.infer<typeof DashboardLayoutSettingsSchema>;

export const AppearanceSettingsSchema = z.object({
  uid: ValidIdSchema,
  theme: z.enum(THEME_MODES),
  textSize: z.enum(TEXT_SIZES),
  celebrationsEnabled: z.boolean(),
  reducedMotion: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type AppearanceSettingsInput = z.infer<typeof AppearanceSettingsSchema>;

export const NotificationsSettingsSchema = z.object({
  uid: ValidIdSchema,
  inAppEnabled: z.boolean(),
  browserNotificationsEnabled: z.boolean(),
  quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type NotificationsSettingsInput = z.infer<typeof NotificationsSettingsSchema>;

export const SpiritualSettingsSchema = z.object({
  uid: ValidIdSchema,
  mode: z.enum(SPIRITUAL_MODES),
  cityName: z.string().trim().max(120),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  locationMethod: z.enum(['none', 'manual', 'geolocation']),
  calculationMethod: z.string().trim().min(1).max(40),
  asrMethod: z.enum(['standard', 'hanafi']),
  adjustmentsJson: z.string().max(400).optional(),
  ramadanOverride: z.enum(['auto', 'on', 'off']).optional(),
  quranTotalPages: z.number().int().min(1).max(2000).optional(),
  quranCurrentPage: z.number().int().min(0).max(2000).optional(),
  quranPagesPerDay: z.number().int().min(1).max(200).optional(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SpiritualSettingsInput = z.infer<typeof SpiritualSettingsSchema>;

export const AiSettingsSchema = z.object({
  uid: ValidIdSchema,
  enabled: z.boolean(),
  allowedCategories: z
    .array(z.enum(['tasks', 'calendar', 'goals', 'habits', 'study', 'spiritual', 'finance', 'journal']))
    .max(8),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type AiSettingsInput = z.infer<typeof AiSettingsSchema>;

export const SecurityPinSettingsSchema = z.object({
  uid: ValidIdSchema,
  pinSalt: z.string().max(128),
  journalPinHash: z.string().max(128).nullable(),
  financePinHash: z.string().max(128).nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SecurityPinSettingsInput = z.infer<typeof SecurityPinSettingsSchema>;

export const SubtaskSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  done: z.boolean(),
});

export const TaskItemSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(4000),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  dueDate: z.string().max(40).nullable(),
  category: z.string().trim().min(1).max(60),
  subtasks: z.array(SubtaskSchema).max(30).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
  quadrant: z.enum(TASK_QUADRANTS).optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).nullable().optional(),
  scheduledStart: z.string().max(40).nullable().optional(),
  scheduledEnd: z.string().max(40).nullable().optional(),
  linkedGoalId: z.string().max(128).nullable().optional(),
  linkedSubjectId: z.string().max(128).nullable().optional(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
  rrule: z.string().max(200).nullable().optional(),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type TaskItemInput = z.infer<typeof TaskItemSchema>;

export const CalendarSchema = z.object({
  uid: ValidIdSchema,
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  visible: z.boolean(),
  isDefault: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type CalendarInput = z.infer<typeof CalendarSchema>;

export const CalendarEventSchema = z.object({
  uid: ValidIdSchema,
  calendarId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000),
  startIso: z.string().min(10).max(40),
  endIso: z.string().min(10).max(40),
  allDay: z.boolean(),
  timeZone: z.string().min(1).max(100),
  rrule: z.string().max(240).nullable(),
  exdates: z.array(z.string().max(40)).max(100),
  overridesJson: z.string().max(4000),
  location: z.string().max(200),
  reminderMinutes: z.number().int().min(0).max(10080).nullable(),
  linkedTaskId: z.string().max(128).nullable(),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type CalendarEventInput = z.infer<typeof CalendarEventSchema>;

export const GoalMilestoneSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  done: z.boolean(),
});

export const GoalItemSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(60),
  progress: z.number().int().min(0).max(100),
  targetDate: z.string().max(40).nullable(),
  status: z.enum(GOAL_STATUSES),
  horizon: z.enum(GOAL_HORIZONS).optional(),
  targetValue: z.number().min(0).max(1_000_000_000).nullable().optional(),
  currentValue: z.number().min(0).max(1_000_000_000).nullable().optional(),
  unit: z.string().max(32).optional(),
  milestones: z.array(GoalMilestoneSchema).max(30).optional(),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type GoalItemInput = z.infer<typeof GoalItemSchema>;

export const HabitItemSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(160),
  frequency: z.enum(HABIT_FREQUENCIES),
  graceDays: z.number().int().min(0).max(3),
  currentStreak: z.number().int().min(0).max(10000),
  consistency30d: z.number().int().min(0).max(100),
  lastCompletedDate: z.string().max(20).nullable(),
  habitType: z.enum(HABIT_TYPES).optional(),
  targetValue: z.number().int().min(1).max(10000).optional(),
  unit: z.string().max(32).optional(),
  restDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type HabitItemInput = z.infer<typeof HabitItemSchema>;

export const HabitLogSchema = z.object({
  uid: ValidIdSchema,
  habitId: ValidIdSchema,
  date: IsoDateSchema,
  status: z.enum(HABIT_LOG_STATUSES),
  value: z.number().min(0).max(10000),
  note: z.string().max(400),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type HabitLogInput = z.infer<typeof HabitLogSchema>;

export const NoteItemSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(200),
  contentHtml: z.string().max(30000),
  entryType: z.enum(NOTE_TYPES),
  mood: z.string().max(40),
  tags: z.array(z.string().trim().min(1).max(32)).max(15),
  dateIso: IsoDateSchema,
  pinned: z.boolean(),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type NoteItemInput = z.infer<typeof NoteItemSchema>;

export const NotificationItemSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(160),
  body: z.string().max(500),
  scheduledAtIso: z.string().min(10).max(40),
  delivered: z.boolean(),
  acknowledged: z.boolean(),
  kind: z.enum(NOTIFICATION_KINDS),
  linkRoute: z.string().max(120),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type NotificationItemInput = z.infer<typeof NotificationItemSchema>;

export const WageJobSchema = z.object({
  uid: ValidIdSchema,
  date: IsoDateSchema,
  clientOrNote: z.string().trim().min(1).max(160),
  attendanceStatus: z.enum(WAGE_ATTENDANCE_STATUSES),
  amountAgreedMinor: z.number().int().min(0).max(1_000_000_000),
  amountReceivedMinor: z.number().int().min(0).max(1_000_000_000),
  currency: CurrencySchema,
  paymentStatus: z.enum(WAGE_PAYMENT_STATUSES),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type WageJobInput = z.infer<typeof WageJobSchema>;

// Study Module Schemas
export const SemesterSchema = z.object({
  uid: ValidIdSchema,
  name: z.string().trim().min(1).max(100),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  status: z.enum(SEMESTER_STATUSES),
  gpaScale: z.number().min(1).max(10),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SemesterInput = z.infer<typeof SemesterSchema>;

export const SubjectSchema = z.object({
  uid: ValidIdSchema,
  semesterId: z.string().max(128).nullable(),
  code: z.string().trim().max(32),
  name: z.string().trim().min(1).max(140),
  instructor: z.string().trim().max(100),
  credits: z.number().min(0).max(30),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  targetAttendancePct: z.number().int().min(0).max(100),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SubjectInput = z.infer<typeof SubjectSchema>;

export const TimetableSlotSchema = z.object({
  uid: ValidIdSchema,
  subjectId: ValidIdSchema,
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  room: z.string().trim().max(80),
  slotType: z.enum(['lecture', 'lab', 'tutorial', 'study']),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type TimetableSlotInput = z.infer<typeof TimetableSlotSchema>;

export const AssignmentSchema = z.object({
  uid: ValidIdSchema,
  subjectId: ValidIdSchema,
  title: z.string().trim().min(1).max(180),
  dueDate: IsoDateSchema,
  status: z.enum(ASSIGNMENT_STATUSES),
  weightPct: z.number().min(0).max(100),
  scorePct: z.number().min(0).max(100).nullable(),
  notes: z.string().max(2000),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type AssignmentInput = z.infer<typeof AssignmentSchema>;

export const ExamSchema = z.object({
  uid: ValidIdSchema,
  subjectId: ValidIdSchema,
  title: z.string().trim().min(1).max(180),
  examDate: IsoDateSchema,
  examTime: z.string().max(16),
  location: z.string().max(120),
  syllabusTopics: z.array(z.string().trim().min(1).max(140)).max(50),
  revisionPlanJson: z.string().max(8000),
  readinessPct: z.number().int().min(0).max(100),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ExamInput = z.infer<typeof ExamSchema>;

export const AttendanceLogSchema = z.object({
  uid: ValidIdSchema,
  subjectId: ValidIdSchema,
  date: IsoDateSchema,
  status: z.enum(ATTENDANCE_STATUSES),
  note: z.string().max(300),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type AttendanceLogInput = z.infer<typeof AttendanceLogSchema>;

export const GradeEntrySchema = z.object({
  uid: ValidIdSchema,
  semesterId: z.string().max(128).nullable(),
  subjectId: ValidIdSchema,
  title: z.string().trim().min(1).max(140),
  credits: z.number().min(0).max(30),
  scorePct: z.number().min(0).max(100),
  letterGrade: z.string().trim().min(1).max(8),
  gradePoints: z.number().min(0).max(10),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type GradeEntryInput = z.infer<typeof GradeEntrySchema>;

export const ResearchProjectSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(200),
  supervisor: z.string().trim().max(120),
  stage: z.enum(RESEARCH_STAGES),
  targetDate: IsoDateSchema.nullable(),
  milestonesJson: z.string().max(8000),
  readingListJson: z.string().max(8000),
  notes: z.string().max(4000),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ResearchProjectInput = z.infer<typeof ResearchProjectSchema>;

export const StudySessionSchema = z.object({
  uid: ValidIdSchema,
  subjectId: z.string().max(128).nullable(),
  durationMinutes: z.number().int().min(1).max(600),
  dateIso: IsoDateSchema,
  mode: z.enum(['pomodoro', 'deep_work']),
  notes: z.string().max(500),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type StudySessionInput = z.infer<typeof StudySessionSchema>;

// Work & Home Module Schemas
export const WorkProjectSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(180),
  clientOrTeam: z.string().trim().max(120),
  status: z.enum(WORK_PROJECT_STATUSES),
  deadline: IsoDateSchema.nullable(),
  progress: z.number().int().min(0).max(100),
  notes: z.string().max(2000),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type WorkProjectInput = z.infer<typeof WorkProjectSchema>;

export const MeetingSchema = z.object({
  uid: ValidIdSchema,
  projectId: z.string().max(128).nullable(),
  title: z.string().trim().min(1).max(180),
  dateIso: IsoDateSchema,
  timeStr: z.string().max(16),
  attendees: z.array(z.string().trim().min(1).max(80)).max(20),
  agenda: z.string().max(2000),
  notes: z.string().max(4000),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type MeetingInput = z.infer<typeof MeetingSchema>;

export const SkillItemSchema = z.object({
  uid: ValidIdSchema,
  name: z.string().trim().min(1).max(120),
  currentLevel: z.string().trim().min(1).max(40),
  targetLevel: z.string().trim().min(1).max(40),
  hoursLogged: z.number().min(0).max(100000),
  nextStep: z.string().max(240),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SkillItemInput = z.infer<typeof SkillItemSchema>;

export const ChoreSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(160),
  frequency: z.enum(CHORE_FREQUENCIES),
  assignee: z.string().trim().max(80),
  lastDoneDate: IsoDateSchema.nullable(),
  nextDueDate: IsoDateSchema.nullable(),
  completed: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ChoreInput = z.infer<typeof ChoreSchema>;

export const GroceryItemSchema = z.object({
  uid: ValidIdSchema,
  name: z.string().trim().min(1).max(140),
  quantity: z.string().trim().max(40),
  category: z.string().trim().max(60),
  checked: z.boolean(),
  fromMealPlanId: z.string().max(128).nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type GroceryItemInput = z.infer<typeof GroceryItemSchema>;

export const MealPlanSchema = z.object({
  uid: ValidIdSchema,
  dateIso: IsoDateSchema,
  mealType: z.enum(MEAL_TYPES),
  title: z.string().trim().min(1).max(160),
  ingredients: z.array(z.string().trim().min(1).max(80)).max(30),
  notes: z.string().max(500),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type MealPlanInput = z.infer<typeof MealPlanSchema>;

// Spiritual Module Schemas
export const SpiritualPrayerLogSchema = z.object({
  uid: ValidIdSchema,
  date: IsoDateSchema,
  fajr: z.enum(PRAYER_LOG_STATUSES),
  dhuhr: z.enum(PRAYER_LOG_STATUSES),
  asr: z.enum(PRAYER_LOG_STATUSES),
  maghrib: z.enum(PRAYER_LOG_STATUSES),
  isha: z.enum(PRAYER_LOG_STATUSES),
  tahajjud: z.boolean(),
  taraweeh: z.boolean(),
  fastingStatus: z.enum(FASTING_STATUSES),
  sadaqahMinor: z.number().int().min(0).max(1_000_000_000),
  sadaqahCurrency: CurrencySchema,
  notes: z.string().max(500),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SpiritualPrayerLogInput = z.infer<typeof SpiritualPrayerLogSchema>;

export const SpiritualPracticeSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(160),
  kind: z.enum(['dua', 'dhikr', 'reflection', 'custom']),
  textBody: z.string().max(2000),
  targetCount: z.number().int().min(1).max(10000),
  completedTodayCount: z.number().int().min(0).max(10000),
  lastDate: IsoDateSchema.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type SpiritualPracticeInput = z.infer<typeof SpiritualPracticeSchema>;

// Finance Module Schemas (integer minor units strictly)
export const FinanceTransactionSchema = z.object({
  uid: ValidIdSchema,
  txType: z.enum(FINANCE_TX_TYPES),
  amountMinor: z.number().int().min(0).max(10_000_000_000),
  currency: CurrencySchema,
  exchangeRateToPrimary: z.number().positive().max(1_000_000).nullable(),
  category: z.string().trim().min(1).max(60),
  walletLabel: z.string().trim().min(1).max(60),
  dateIso: IsoDateSchema,
  note: z.string().max(400),
  isDemo: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FinanceTransactionInput = z.infer<typeof FinanceTransactionSchema>;

export const FinanceBudgetSchema = z.object({
  uid: ValidIdSchema,
  category: z.string().trim().min(1).max(60),
  monthKey: z.string().regex(/^\d{4}-\d{2}$/),
  limitMinor: z.number().int().min(0).max(10_000_000_000),
  currency: CurrencySchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FinanceBudgetInput = z.infer<typeof FinanceBudgetSchema>;

export const FinanceSavingSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(140),
  targetMinor: z.number().int().min(0).max(10_000_000_000),
  currentMinor: z.number().int().min(0).max(10_000_000_000),
  currency: CurrencySchema,
  targetDate: IsoDateSchema.nullable(),
  notes: z.string().max(400),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FinanceSavingInput = z.infer<typeof FinanceSavingSchema>;

export const FinanceBillSchema = z.object({
  uid: ValidIdSchema,
  title: z.string().trim().min(1).max(140),
  amountMinor: z.number().int().min(0).max(10_000_000_000),
  currency: CurrencySchema,
  dueDate: IsoDateSchema,
  frequency: z.enum(['once', 'monthly', 'yearly']),
  paidForCurrentCycle: z.boolean(),
  linkToHome: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FinanceBillInput = z.infer<typeof FinanceBillSchema>;

export const FinanceAssetSchema = z.object({
  uid: ValidIdSchema,
  entryKind: z.enum(['asset', 'liability']),
  title: z.string().trim().min(1).max(140),
  amountMinor: z.number().int().min(0).max(100_000_000_000),
  currency: CurrencySchema,
  category: z.string().trim().min(1).max(60),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FinanceAssetInput = z.infer<typeof FinanceAssetSchema>;

// Family & Child Schemas
export const FamilyGroupSchema = z.object({
  ownerUid: ValidIdSchema,
  name: z.string().trim().min(1).max(100),
  memberIds: z.array(ValidIdSchema).min(1).max(12),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FamilyGroupInput = z.infer<typeof FamilyGroupSchema>;

export const FamilyMemberSchema = z.object({
  uid: ValidIdSchema,
  displayName: z.string().trim().min(1).max(100),
  role: z.enum(FAMILY_ROLES),
  inviteCodeUsed: z.string().max(128).nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FamilyMemberInput = z.infer<typeof FamilyMemberSchema>;

export const FamilyChildProfileSchema = z.object({
  familyId: ValidIdSchema,
  firstNameOrNickname: z.string().trim().min(1).max(60),
  ageBand: z.enum(CHILD_AGE_BANDS),
  guardianConsentAtIso: z.string().min(10).max(40),
  stars: z.number().int().min(0).max(100000),
  avatarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  pinHash: z.string().max(128).nullable(),
  screenTimeScheduleNote: z.string().max(240),
  aiAllowed: z.literal(false),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FamilyChildProfileInput = z.infer<typeof FamilyChildProfileSchema>;

export const ChildTaskSchema = z.object({
  familyId: ValidIdSchema,
  childId: ValidIdSchema,
  title: z.string().trim().min(1).max(120),
  starsReward: z.number().int().min(1).max(20),
  completedToday: z.boolean(),
  lastCompletedDate: IsoDateSchema.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ChildTaskInput = z.infer<typeof ChildTaskSchema>;

export const ChildRewardSchema = z.object({
  familyId: ValidIdSchema,
  childId: ValidIdSchema,
  title: z.string().trim().min(1).max(120),
  starCost: z.number().int().min(1).max(1000),
  status: z.enum(['available', 'requested', 'approved', 'redeemed']),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ChildRewardInput = z.infer<typeof ChildRewardSchema>;

export const ChildReadingLogSchema = z.object({
  familyId: ValidIdSchema,
  childId: ValidIdSchema,
  bookTitle: z.string().trim().min(1).max(140),
  minutesRead: z.number().int().min(1).max(600),
  dateIso: IsoDateSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type ChildReadingLogInput = z.infer<typeof ChildReadingLogSchema>;

export const FamilySharedItemSchema = z.object({
  familyId: ValidIdSchema,
  createdByUid: ValidIdSchema,
  kind: z.enum(['event', 'chore', 'grocery', 'meal']),
  title: z.string().trim().min(1).max(180),
  dateIso: IsoDateSchema.nullable(),
  assignedToName: z.string().max(80),
  done: z.boolean(),
  notes: z.string().max(400),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FamilySharedItemInput = z.infer<typeof FamilySharedItemSchema>;

export const FamilyInviteSchema = z.object({
  familyId: ValidIdSchema,
  familyName: z.string().trim().min(1).max(100),
  createdByUid: ValidIdSchema,
  targetRole: z.enum(['guardian', 'adult', 'teen']),
  expiresAtMs: z.number().int().positive(),
  used: z.boolean(),
  usedByUid: ValidIdSchema.nullable(),
  signature: z.string().min(16).max(128),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type FamilyInviteInput = z.infer<typeof FamilyInviteSchema>;

// AI Plans
export const AiPlanRecordSchema = z.object({
  uid: ValidIdSchema,
  actionType: z.enum(AI_ACTION_TYPES),
  promptSummary: z.string().trim().min(1).max(300),
  proposalJson: z.string().max(16000),
  applied: z.boolean(),
  undone: z.boolean(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type AiPlanRecordInput = z.infer<typeof AiPlanRecordSchema>;

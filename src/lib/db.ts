import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  CORE_MODULE_IDS,
  MODULE_IDS,
  SCHEMA_VERSION,
  WIDGET_IDS,
  type ModuleId,
  type RoleId,
  type WidgetId,
} from '../../shared/constants.ts';
import {
  AiSettingsSchema,
  AppearanceSettingsSchema,
  DashboardLayoutSettingsSchema,
  GoalItemSchema,
  HabitItemSchema,
  ModulesSettingsSchema,
  NotificationsSettingsSchema,
  SecurityPinSettingsSchema,
  SpiritualSettingsSchema,
  TaskItemSchema,
  UserProfileSchema,
  WageJobSchema,
  type AiSettingsInput,
  type AppearanceSettingsInput,
  type DashboardLayoutSettingsInput,
  type GoalItemInput,
  type HabitItemInput,
  type ModulesSettingsInput,
  type NotificationsSettingsInput,
  type SecurityPinSettingsInput,
  type SpiritualSettingsInput,
  type TaskItemInput,
  type UserProfileInput,
  type WageJobInput,
} from '../../shared/schemas.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { getCountryDefaults } from './formatting.ts';
import { getLanguageMeta, normalizeLocaleCode, type LocaleCode } from '../../shared/constants.ts';

export type SettingsDocId =
  | 'modules'
  | 'dashboardLayout'
  | 'appearance'
  | 'notifications'
  | 'spiritual'
  | 'ai'
  | 'security';

export interface WithId<T> {
  id: string;
  data: T;
}

export function detectBrowserSuggestedLocale(): LocaleCode {
  if (typeof navigator === 'undefined') return 'en';
  const candidates = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  for (const cand of candidates) {
    const normalized = normalizeLocaleCode(cand);
    if (normalized) return normalized;
  }
  return 'en';
}

function detectBrowserDefaults() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let savedLocale: LocaleCode | null = null;
  try {
    savedLocale = normalizeLocaleCode(localStorage.getItem('lifeos_locale'));
  } catch {
    savedLocale = null;
  }
  const locale = savedLocale ?? detectBrowserSuggestedLocale();
  const navLang = (typeof navigator !== 'undefined' ? navigator.language : 'en-US') || 'en-US';
  const parts = navLang.split('-');
  const country = parts[1] ? parts[1].toUpperCase().slice(0, 2) : getLanguageMeta(locale).defaultCountry;
  const countryDefaults = getCountryDefaults(country);
  return {
    locale,
    country,
    timeZone,
    dateFormat: country === 'US' ? ('MM/dd/yyyy' as const) : ('dd/MM/yyyy' as const),
    weekStart: countryDefaults.weekStart,
    clock: countryDefaults.clock,
    currency: countryDefaults.currency,
    units: countryDefaults.units,
    numeralSystem: 'latn' as const,
  };
}

export function buildDefaultUserProfile(authUser: User): UserProfileInput {
  const defaults = detectBrowserDefaults();
  return UserProfileSchema.parse({
    uid: authUser.uid,
    displayName: authUser.displayName?.trim() || authUser.email?.split('@')[0] || 'User',
    email: authUser.email || 'user@example.com',
    locale: defaults.locale,
    country: defaults.country,
    timeZone: defaults.timeZone,
    dateFormat: defaults.dateFormat,
    weekStart: defaults.weekStart,
    clock: defaults.clock,
    currency: defaults.currency,
    units: defaults.units,
    numeralSystem: defaults.numeralSystem,
    roles: [],
    responsibilities: [],
    focusAreas: [],
    onboardingCompleted: false,
    onboardingStep: 0,
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultModulesSettings(uid: string): ModulesSettingsInput {
  return ModulesSettingsSchema.parse({
    uid,
    enabledModules: [...CORE_MODULE_IDS],
    moduleOrder: [...MODULE_IDS],
    simplifiedWageMode: false,
    elderlyLargeMode: false,
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultDashboardLayout(uid: string): DashboardLayoutSettingsInput {
  return DashboardLayoutSettingsSchema.parse({
    uid,
    widgetOrder: [...WIDGET_IDS],
    hiddenWidgets: [],
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultAppearance(uid: string): AppearanceSettingsInput {
  return AppearanceSettingsSchema.parse({
    uid,
    theme: 'system',
    textSize: 'normal',
    celebrationsEnabled: true,
    reducedMotion: false,
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultNotifications(uid: string): NotificationsSettingsInput {
  return NotificationsSettingsSchema.parse({
    uid,
    inAppEnabled: true,
    browserNotificationsEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultSpiritual(uid: string): SpiritualSettingsInput {
  return SpiritualSettingsSchema.parse({
    uid,
    mode: 'none',
    cityName: '',
    latitude: null,
    longitude: null,
    locationMethod: 'none',
    calculationMethod: 'MuslimWorldLeague',
    asrMethod: 'standard',
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultAiSettings(uid: string): AiSettingsInput {
  return AiSettingsSchema.parse({
    uid,
    enabled: true,
    allowedCategories: ['tasks', 'calendar', 'goals', 'habits', 'study'],
    schemaVersion: SCHEMA_VERSION,
  });
}

export function buildDefaultSecurityPinSettings(uid: string): SecurityPinSettingsInput {
  return SecurityPinSettingsSchema.parse({
    uid,
    pinSalt: '',
    journalPinHash: null,
    financePinHash: null,
    schemaVersion: SCHEMA_VERSION,
  });
}

export async function ensureUserDocument(authUser: User): Promise<UserProfileInput> {
  const userRef = doc(db, 'users', authUser.uid);
  const path = `users/${authUser.uid}`;
  try {
    const profile = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (snap.exists()) {
        return snap.data() as UserProfileInput;
      }
      const initial = buildDefaultUserProfile(authUser);
      tx.set(userRef, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return initial;
    });

    // Ensure baseline settings docs exist idempotently
    const defaultsMap: Record<SettingsDocId, Record<string, unknown>> = {
      modules: buildDefaultModulesSettings(authUser.uid),
      dashboardLayout: buildDefaultDashboardLayout(authUser.uid),
      appearance: buildDefaultAppearance(authUser.uid),
      notifications: buildDefaultNotifications(authUser.uid),
      spiritual: buildDefaultSpiritual(authUser.uid),
      ai: buildDefaultAiSettings(authUser.uid),
      security: buildDefaultSecurityPinSettings(authUser.uid),
    };

    await Promise.all(
      (Object.keys(defaultsMap) as SettingsDocId[]).map(async (docId) => {
        const sRef = doc(db, 'users', authUser.uid, 'settings', docId);
        const sSnap = await getDoc(sRef);
        if (!sSnap.exists()) {
          await setDoc(sRef, {
            ...defaultsMap[docId],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      })
    );

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfileInput | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as UserProfileInput);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updateUserProfile(
  uid: string,
  current: UserProfileInput,
  patch: Partial<Omit<UserProfileInput, 'uid' | 'email' | 'schemaVersion'>>
): Promise<void> {
  const path = `users/${uid}`;
  const merged = UserProfileSchema.parse({
    ...current,
    ...patch,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });

  // Only send updatable fields allowed by rules
  const updatePayload: Record<string, unknown> = {
    displayName: merged.displayName,
    locale: merged.locale,
    country: merged.country,
    timeZone: merged.timeZone,
    dateFormat: merged.dateFormat,
    weekStart: merged.weekStart,
    clock: merged.clock,
    currency: merged.currency,
    units: merged.units,
    numeralSystem: merged.numeralSystem,
    roles: merged.roles,
    responsibilities: merged.responsibilities,
    focusAreas: merged.focusAreas,
    onboardingCompleted: merged.onboardingCompleted,
    onboardingStep: merged.onboardingStep,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSettingsDoc<T>(
  uid: string,
  docId: SettingsDocId,
  onData: (data: T | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/settings/${docId}`;
  return onSnapshot(
    doc(db, 'users', uid, 'settings', docId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as T) : null);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveModulesSettings(
  uid: string,
  data: Omit<ModulesSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/modules`;
  const validated = ModulesSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'modules');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        enabledModules: validated.enabledModules,
        moduleOrder: validated.moduleOrder,
        simplifiedWageMode: validated.simplifiedWageMode,
        elderlyLargeMode: validated.elderlyLargeMode,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDashboardLayout(
  uid: string,
  widgetOrder: WidgetId[],
  hiddenWidgets: WidgetId[]
): Promise<void> {
  const path = `users/${uid}/settings/dashboardLayout`;
  const validated = DashboardLayoutSettingsSchema.parse({
    uid,
    widgetOrder,
    hiddenWidgets,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'dashboardLayout');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        widgetOrder: validated.widgetOrder,
        hiddenWidgets: validated.hiddenWidgets,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAppearanceSettings(
  uid: string,
  data: Omit<AppearanceSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/appearance`;
  const validated = AppearanceSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'appearance');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        theme: validated.theme,
        textSize: validated.textSize,
        celebrationsEnabled: validated.celebrationsEnabled,
        reducedMotion: validated.reducedMotion,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveNotificationsSettings(
  uid: string,
  data: Omit<NotificationsSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/notifications`;
  const validated = NotificationsSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'notifications');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        inAppEnabled: validated.inAppEnabled,
        browserNotificationsEnabled: validated.browserNotificationsEnabled,
        quietHoursStart: validated.quietHoursStart,
        quietHoursEnd: validated.quietHoursEnd,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSpiritualSettings(
  uid: string,
  data: Omit<SpiritualSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/spiritual`;
  const validated = SpiritualSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'spiritual');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        mode: validated.mode,
        cityName: validated.cityName,
        latitude: validated.latitude,
        longitude: validated.longitude,
        locationMethod: validated.locationMethod,
        calculationMethod: validated.calculationMethod,
        asrMethod: validated.asrMethod,
        ...(validated.adjustmentsJson !== undefined ? { adjustmentsJson: validated.adjustmentsJson } : {}),
        ...(validated.ramadanOverride !== undefined ? { ramadanOverride: validated.ramadanOverride } : {}),
        ...(validated.quranTotalPages !== undefined ? { quranTotalPages: validated.quranTotalPages } : {}),
        ...(validated.quranCurrentPage !== undefined ? { quranCurrentPage: validated.quranCurrentPage } : {}),
        ...(validated.quranPagesPerDay !== undefined ? { quranPagesPerDay: validated.quranPagesPerDay } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAiSettings(
  uid: string,
  data: Omit<AiSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/ai`;
  const validated = AiSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'ai');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        enabled: validated.enabled,
        allowedCategories: validated.allowedCategories,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSecurityPinSettings(
  uid: string,
  data: Omit<SecurityPinSettingsInput, 'uid' | 'schemaVersion'>
): Promise<void> {
  const path = `users/${uid}/settings/security`;
  const validated = SecurityPinSettingsSchema.parse({
    ...data,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    const ref = doc(db, 'users', uid, 'settings', 'security');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        pinSalt: validated.pinSalt,
        journalPinHash: validated.journalPinHash,
        financePinHash: validated.financePinHash,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------------------
// User Subcollections (Tasks, Goals, Habits, Wage Jobs)
// -------------------------------------------------------------------------

export function subscribeTasks(
  uid: string,
  onData: (items: Array<WithId<TaskItemInput>>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/tasks`;
  const q = query(collection(db, 'users', uid, 'tasks'), where('uid', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() as TaskItemInput })));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createTask(
  uid: string,
  input: Omit<TaskItemInput, 'uid' | 'schemaVersion'>
): Promise<string> {
  const validated = TaskItemSchema.parse({
    ...input,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'users', uid, 'tasks'));
  const path = `users/${uid}/tasks/${ref.id}`;
  try {
    await setDoc(ref, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleTaskStatus(
  uid: string,
  taskId: string,
  nextStatus: TaskItemInput['status'],
  current: TaskItemInput
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  const validated = TaskItemSchema.parse({
    ...current,
    status: nextStatus,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title: validated.title,
      notes: validated.notes,
      status: validated.status,
      priority: validated.priority,
      dueDate: validated.dueDate,
      category: validated.category,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeGoals(
  uid: string,
  onData: (items: Array<WithId<GoalItemInput>>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/goals`;
  const q = query(collection(db, 'users', uid, 'goals'), where('uid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() as GoalItemInput })));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeHabits(
  uid: string,
  onData: (items: Array<WithId<HabitItemInput>>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/habits`;
  const q = query(collection(db, 'users', uid, 'habits'), where('uid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() as HabitItemInput })));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function checkInHabitToday(
  uid: string,
  habitId: string,
  current: HabitItemInput,
  todayIso: string
): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  const alreadyDone = current.lastCompletedDate === todayIso;
  const validated = HabitItemSchema.parse({
    ...current,
    lastCompletedDate: alreadyDone ? null : todayIso,
    currentStreak: alreadyDone ? Math.max(0, current.currentStreak - 1) : current.currentStreak + 1,
    consistency30d: alreadyDone
      ? Math.max(0, current.consistency30d - 3)
      : Math.min(100, current.consistency30d + 3),
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    await updateDoc(doc(db, 'users', uid, 'habits', habitId), {
      title: validated.title,
      frequency: validated.frequency,
      graceDays: validated.graceDays,
      currentStreak: validated.currentStreak,
      consistency30d: validated.consistency30d,
      lastCompletedDate: validated.lastCompletedDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWageJobs(
  uid: string,
  onData: (items: Array<WithId<WageJobInput>>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/wageJobs`;
  const q = query(
    collection(db, 'users', uid, 'wageJobs'),
    where('uid', '==', uid),
    orderBy('date', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() as WageJobInput })));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createWageJob(
  uid: string,
  input: Omit<WageJobInput, 'uid' | 'schemaVersion'>
): Promise<string> {
  const validated = WageJobSchema.parse({
    ...input,
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'users', uid, 'wageJobs'));
  const path = `users/${uid}/wageJobs/${ref.id}`;
  try {
    await setDoc(ref, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markWageJobPaid(
  uid: string,
  entryId: string,
  current: WageJobInput
): Promise<void> {
  const path = `users/${uid}/wageJobs/${entryId}`;
  const validated = WageJobSchema.parse({
    ...current,
    amountReceivedMinor: current.amountAgreedMinor,
    paymentStatus: 'paid',
    uid,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    await updateDoc(doc(db, 'users', uid, 'wageJobs', entryId), {
      date: validated.date,
      clientOrNote: validated.clientOrNote,
      attendanceStatus: validated.attendanceStatus,
      amountAgreedMinor: validated.amountAgreedMinor,
      amountReceivedMinor: validated.amountReceivedMinor,
      currency: validated.currency,
      paymentStatus: validated.paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -------------------------------------------------------------------------
// Opt-in Demo Data Tooling (isDemo: true)
// -------------------------------------------------------------------------

export async function loadDemoData(
  uid: string,
  currency: string,
  roles: RoleId[]
): Promise<void> {
  const batch = writeBatch(db);
  const todayIso = new Date().toISOString().slice(0, 10);

  const demoTasks: Array<Omit<TaskItemInput, 'uid' | 'schemaVersion'>> = [
    {
      title: 'Review weekly priorities & calendar blocks',
      notes: 'Demo task — safe to edit or remove.',
      status: 'todo',
      priority: 'high',
      dueDate: todayIso,
      category: 'Personal',
      isDemo: true,
    },
    {
      title: 'Prepare project outline for tomorrow morning',
      notes: 'Demo task — includes a realistic deadline.',
      status: 'in_progress',
      priority: 'urgent',
      dueDate: todayIso,
      category: roles.includes('university_student') ? 'Study' : 'Work',
      isDemo: true,
    },
    {
      title: 'Pick up household essentials',
      notes: 'Demo task — completed sample.',
      status: 'done',
      priority: 'normal',
      dueDate: todayIso,
      category: 'Home',
      isDemo: true,
    },
  ];

  for (const t of demoTasks) {
    const validated = TaskItemSchema.parse({ ...t, uid, schemaVersion: SCHEMA_VERSION });
    const ref = doc(collection(db, 'users', uid, 'tasks'));
    batch.set(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }

  const demoGoals: Array<Omit<GoalItemInput, 'uid' | 'schemaVersion'>> = [
    {
      title: 'Build a consistent morning planning routine',
      category: 'Personal',
      progress: 45,
      targetDate: null,
      status: 'active',
      isDemo: true,
    },
    {
      title: roles.includes('university_student')
        ? 'Finish semester coursework ahead of finals'
        : 'Complete quarterly skill milestone',
      category: roles.includes('university_student') ? 'Study' : 'Career',
      progress: 65,
      targetDate: null,
      status: 'active',
      isDemo: true,
    },
  ];

  for (const g of demoGoals) {
    const validated = GoalItemSchema.parse({ ...g, uid, schemaVersion: SCHEMA_VERSION });
    const ref = doc(collection(db, 'users', uid, 'goals'));
    batch.set(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }

  const demoHabits: Array<Omit<HabitItemInput, 'uid' | 'schemaVersion'>> = [
    {
      title: '15-minute evening reset',
      frequency: 'daily',
      graceDays: 1,
      currentStreak: 4,
      consistency30d: 78,
      lastCompletedDate: null,
      isDemo: true,
    },
    {
      title: 'Read 10 pages',
      frequency: 'daily',
      graceDays: 1,
      currentStreak: 6,
      consistency30d: 84,
      lastCompletedDate: todayIso,
      isDemo: true,
    },
  ];

  for (const h of demoHabits) {
    const validated = HabitItemSchema.parse({ ...h, uid, schemaVersion: SCHEMA_VERSION });
    const ref = doc(collection(db, 'users', uid, 'habits'));
    batch.set(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }

  const demoWage = WageJobSchema.parse({
    uid,
    date: todayIso,
    clientOrNote: 'Sample site maintenance shift',
    attendanceStatus: 'worked',
    amountAgreedMinor: 350000,
    amountReceivedMinor: 0,
    currency,
    paymentStatus: 'pending',
    isDemo: true,
    schemaVersion: SCHEMA_VERSION,
  });
  batch.set(doc(collection(db, 'users', uid, 'wageJobs')), {
    ...demoWage,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function removeDemoData(uid: string): Promise<number> {
  const collectionsToClean = ['tasks', 'goals', 'habits', 'wageJobs'] as const;
  let removedCount = 0;

  try {
    const batch = writeBatch(db);
    for (const colName of collectionsToClean) {
      const q = query(
        collection(db, 'users', uid, colName),
        where('uid', '==', uid),
        where('isDemo', '==', true),
        limit(100)
      );
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
        removedCount += 1;
      }
    }
    if (removedCount > 0) {
      await batch.commit();
    }
    return removedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export function isModuleEnabled(enabledModules: ModuleId[], moduleId: ModuleId): boolean {
  return enabledModules.includes(moduleId);
}

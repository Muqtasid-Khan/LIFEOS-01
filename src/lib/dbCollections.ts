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
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { z } from 'zod';
import { SCHEMA_VERSION } from '../../shared/constants.ts';
import {
  AiPlanRecordSchema,
  AssignmentSchema,
  AttendanceLogSchema,
  CalendarEventSchema,
  CalendarSchema,
  ChildReadingLogSchema,
  ChildRewardSchema,
  ChildTaskSchema,
  ChoreSchema,
  ExamSchema,
  FamilyChildProfileSchema,
  FamilyGroupSchema,
  FamilyInviteSchema,
  FamilyMemberSchema,
  FamilySharedItemSchema,
  FinanceAssetSchema,
  FinanceBillSchema,
  FinanceBudgetSchema,
  FinanceSavingSchema,
  FinanceTransactionSchema,
  GoalItemSchema,
  GradeEntrySchema,
  GroceryItemSchema,
  HabitItemSchema,
  HabitLogSchema,
  MealPlanSchema,
  MeetingSchema,
  NoteItemSchema,
  NotificationItemSchema,
  ResearchProjectSchema,
  SemesterSchema,
  SkillItemSchema,
  SpiritualPracticeSchema,
  SpiritualPrayerLogSchema,
  StudySessionSchema,
  SubjectSchema,
  TaskItemSchema,
  TimetableSlotSchema,
  WorkProjectSchema,
  type AiPlanRecordInput,
  type AssignmentInput,
  type AttendanceLogInput,
  type CalendarEventInput,
  type CalendarInput,
  type ChildReadingLogInput,
  type ChildRewardInput,
  type ChildTaskInput,
  type ChoreInput,
  type ExamInput,
  type FamilyChildProfileInput,
  type FamilyGroupInput,
  type FamilyInviteInput,
  type FamilyMemberInput,
  type FamilySharedItemInput,
  type FinanceAssetInput,
  type FinanceBillInput,
  type FinanceBudgetInput,
  type FinanceSavingInput,
  type FinanceTransactionInput,
  type GoalItemInput,
  type GradeEntryInput,
  type GroceryItemInput,
  type HabitItemInput,
  type HabitLogInput,
  type MealPlanInput,
  type MeetingInput,
  type NoteItemInput,
  type NotificationItemInput,
  type ResearchProjectInput,
  type SemesterInput,
  type SkillItemInput,
  type SpiritualPracticeInput,
  type SpiritualPrayerLogInput,
  type StudySessionInput,
  type SubjectInput,
  type TaskItemInput,
  type TimetableSlotInput,
  type WorkProjectInput,
} from '../../shared/schemas.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type { WithId } from './db.ts';

// Generic user-subcollection helpers (Strictly uid-scoped)
function subscribeUserSubcollection<T>(
  uid: string,
  colName: string,
  onData: (items: Array<WithId<T>>) => void,
  maxItems = 100,
  orderField?: string,
  orderDir: 'asc' | 'desc' = 'asc'
): Unsubscribe {
  const path = `users/${uid}/${colName}`;
  const colRef = collection(db, 'users', uid, colName);
  const q = orderField
    ? query(colRef, where('uid', '==', uid), orderBy(orderField, orderDir), limit(maxItems))
    : query(colRef, where('uid', '==', uid), limit(maxItems));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() as T })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

async function createUserDoc<T extends Record<string, unknown>>(
  uid: string,
  colName: string,
  schema: z.ZodType<T>,
  input: Omit<T, 'uid' | 'schemaVersion'>,
  customId?: string
): Promise<string> {
  const validated = schema.parse({
    ...input,
    uid,
    schemaVersion: SCHEMA_VERSION,
  } as unknown as T);
  const colRef = collection(db, 'users', uid, colName);
  const ref = customId ? doc(colRef, customId) : doc(colRef);
  const path = `users/${uid}/${colName}/${ref.id}`;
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

async function updateUserDoc<T extends Record<string, unknown>>(
  uid: string,
  colName: string,
  docId: string,
  schema: z.ZodType<T>,
  mergedData: Omit<T, 'uid' | 'schemaVersion'>
): Promise<void> {
  const validated = schema.parse({
    ...mergedData,
    uid,
    schemaVersion: SCHEMA_VERSION,
  } as unknown as T);
  const path = `users/${uid}/${colName}/${docId}`;
  // Strip immutable fields so update rule never rejects
  const mutable: Record<string, unknown> = { ...validated };
  delete mutable.uid;
  delete mutable.schemaVersion;
  delete mutable.isDemo;
  try {
    await updateDoc(doc(db, 'users', uid, colName, docId), {
      ...mutable,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function deleteUserDoc(uid: string, colName: string, docId: string): Promise<void> {
  const path = `users/${uid}/${colName}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, colName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------------------
// Phase 3: Tasks, Calendars, Events, Goals, Habits, HabitLogs, Notes, Notifications
// -------------------------------------------------------------------------

export const updateTaskFull = (uid: string, id: string, next: Omit<TaskItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'tasks', id, TaskItemSchema, next);

export const subscribeCalendars = (uid: string, cb: (items: Array<WithId<CalendarInput>>) => void) =>
  subscribeUserSubcollection<CalendarInput>(uid, 'calendars', cb, 20);
export const createCalendar = (uid: string, input: Omit<CalendarInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'calendars', CalendarSchema, input);
export const updateCalendar = (uid: string, id: string, next: Omit<CalendarInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'calendars', id, CalendarSchema, next);
export const deleteCalendar = (uid: string, id: string) => deleteUserDoc(uid, 'calendars', id);

export const subscribeEvents = (uid: string, cb: (items: Array<WithId<CalendarEventInput>>) => void) =>
  subscribeUserSubcollection<CalendarEventInput>(uid, 'events', cb, 200, 'startIso', 'asc');
export const createEvent = (uid: string, input: Omit<CalendarEventInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'events', CalendarEventSchema, input);
export const updateEvent = (uid: string, id: string, next: Omit<CalendarEventInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'events', id, CalendarEventSchema, next);
export const deleteEvent = (uid: string, id: string) => deleteUserDoc(uid, 'events', id);

export const createGoal = (uid: string, input: Omit<GoalItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'goals', GoalItemSchema, input);
export const updateGoal = (uid: string, id: string, next: Omit<GoalItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'goals', id, GoalItemSchema, next);
export const deleteGoal = (uid: string, id: string) => deleteUserDoc(uid, 'goals', id);

export const createHabit = (uid: string, input: Omit<HabitItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'habits', HabitItemSchema, input);
export const updateHabit = (uid: string, id: string, next: Omit<HabitItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'habits', id, HabitItemSchema, next);
export const deleteHabit = (uid: string, id: string) => deleteUserDoc(uid, 'habits', id);

export const subscribeHabitLogs = (uid: string, cb: (items: Array<WithId<HabitLogInput>>) => void) =>
  subscribeUserSubcollection<HabitLogInput>(uid, 'habitLogs', cb, 300);
export const saveHabitLog = async (
  uid: string,
  habitId: string,
  date: string,
  status: HabitLogInput['status'],
  value = 1,
  note = ''
) => {
  const docId = `${habitId}_${date}`;
  const ref = doc(db, 'users', uid, 'habitLogs', docId);
  const validated = HabitLogSchema.parse({
    uid,
    habitId,
    date,
    status,
    value,
    note,
    schemaVersion: SCHEMA_VERSION,
  });
  try {
    await setDoc(
      ref,
      {
        ...validated,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/habitLogs/${docId}`);
  }
};

export const subscribeNotes = (uid: string, cb: (items: Array<WithId<NoteItemInput>>) => void) =>
  subscribeUserSubcollection<NoteItemInput>(uid, 'notes', cb, 150, 'dateIso', 'desc');
export const createNote = (uid: string, input: Omit<NoteItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'notes', NoteItemSchema, input);
export const updateNote = (uid: string, id: string, next: Omit<NoteItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'notes', id, NoteItemSchema, next);
export const deleteNote = (uid: string, id: string) => deleteUserDoc(uid, 'notes', id);

export const subscribeNotifications = (uid: string, cb: (items: Array<WithId<NotificationItemInput>>) => void) =>
  subscribeUserSubcollection<NotificationItemInput>(uid, 'notifications', cb, 100);
export const createNotification = (uid: string, input: Omit<NotificationItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'notifications', NotificationItemSchema, input);
export const updateNotification = (uid: string, id: string, next: Omit<NotificationItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'notifications', id, NotificationItemSchema, next);
export const deleteNotification = (uid: string, id: string) => deleteUserDoc(uid, 'notifications', id);

// -------------------------------------------------------------------------
// Phase 4: Study, Work, Home
// -------------------------------------------------------------------------

export const subscribeSemesters = (uid: string, cb: (items: Array<WithId<SemesterInput>>) => void) =>
  subscribeUserSubcollection<SemesterInput>(uid, 'semesters', cb, 30);
export const createSemester = (uid: string, input: Omit<SemesterInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'semesters', SemesterSchema, input);
export const updateSemester = (uid: string, id: string, next: Omit<SemesterInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'semesters', id, SemesterSchema, next);
export const deleteSemester = (uid: string, id: string) => deleteUserDoc(uid, 'semesters', id);

export const subscribeSubjects = (uid: string, cb: (items: Array<WithId<SubjectInput>>) => void) =>
  subscribeUserSubcollection<SubjectInput>(uid, 'subjects', cb, 60);
export const createSubject = (uid: string, input: Omit<SubjectInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'subjects', SubjectSchema, input);
export const updateSubject = (uid: string, id: string, next: Omit<SubjectInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'subjects', id, SubjectSchema, next);
export const deleteSubject = (uid: string, id: string) => deleteUserDoc(uid, 'subjects', id);

export const subscribeTimetableSlots = (uid: string, cb: (items: Array<WithId<TimetableSlotInput>>) => void) =>
  subscribeUserSubcollection<TimetableSlotInput>(uid, 'timetableSlots', cb, 100);
export const createTimetableSlot = (uid: string, input: Omit<TimetableSlotInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'timetableSlots', TimetableSlotSchema, input);
export const deleteTimetableSlot = (uid: string, id: string) => deleteUserDoc(uid, 'timetableSlots', id);

export const subscribeAssignments = (uid: string, cb: (items: Array<WithId<AssignmentInput>>) => void) =>
  subscribeUserSubcollection<AssignmentInput>(uid, 'assignments', cb, 120);
export const createAssignment = (uid: string, input: Omit<AssignmentInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'assignments', AssignmentSchema, input);
export const updateAssignment = (uid: string, id: string, next: Omit<AssignmentInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'assignments', id, AssignmentSchema, next);
export const deleteAssignment = (uid: string, id: string) => deleteUserDoc(uid, 'assignments', id);

export const subscribeExams = (uid: string, cb: (items: Array<WithId<ExamInput>>) => void) =>
  subscribeUserSubcollection<ExamInput>(uid, 'exams', cb, 80);
export const createExam = (uid: string, input: Omit<ExamInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'exams', ExamSchema, input);
export const updateExam = (uid: string, id: string, next: Omit<ExamInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'exams', id, ExamSchema, next);
export const deleteExam = (uid: string, id: string) => deleteUserDoc(uid, 'exams', id);

export const subscribeAttendanceLogs = (uid: string, cb: (items: Array<WithId<AttendanceLogInput>>) => void) =>
  subscribeUserSubcollection<AttendanceLogInput>(uid, 'attendanceLogs', cb, 250);
export const createAttendanceLog = (uid: string, input: Omit<AttendanceLogInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'attendanceLogs', AttendanceLogSchema, input);
export const deleteAttendanceLog = (uid: string, id: string) => deleteUserDoc(uid, 'attendanceLogs', id);

export const subscribeGrades = (uid: string, cb: (items: Array<WithId<GradeEntryInput>>) => void) =>
  subscribeUserSubcollection<GradeEntryInput>(uid, 'grades', cb, 150);
export const createGrade = (uid: string, input: Omit<GradeEntryInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'grades', GradeEntrySchema, input);
export const deleteGrade = (uid: string, id: string) => deleteUserDoc(uid, 'grades', id);

export const subscribeResearchProjects = (uid: string, cb: (items: Array<WithId<ResearchProjectInput>>) => void) =>
  subscribeUserSubcollection<ResearchProjectInput>(uid, 'researchProjects', cb, 30);
export const createResearchProject = (uid: string, input: Omit<ResearchProjectInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'researchProjects', ResearchProjectSchema, input);
export const updateResearchProject = (uid: string, id: string, next: Omit<ResearchProjectInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'researchProjects', id, ResearchProjectSchema, next);
export const deleteResearchProject = (uid: string, id: string) => deleteUserDoc(uid, 'researchProjects', id);

export const subscribeStudySessions = (uid: string, cb: (items: Array<WithId<StudySessionInput>>) => void) =>
  subscribeUserSubcollection<StudySessionInput>(uid, 'studySessions', cb, 120);
export const createStudySession = (uid: string, input: Omit<StudySessionInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'studySessions', StudySessionSchema, input);

export const subscribeWorkProjects = (uid: string, cb: (items: Array<WithId<WorkProjectInput>>) => void) =>
  subscribeUserSubcollection<WorkProjectInput>(uid, 'workProjects', cb, 60);
export const createWorkProject = (uid: string, input: Omit<WorkProjectInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'workProjects', WorkProjectSchema, input);
export const updateWorkProject = (uid: string, id: string, next: Omit<WorkProjectInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'workProjects', id, WorkProjectSchema, next);
export const deleteWorkProject = (uid: string, id: string) => deleteUserDoc(uid, 'workProjects', id);

export const subscribeMeetings = (uid: string, cb: (items: Array<WithId<MeetingInput>>) => void) =>
  subscribeUserSubcollection<MeetingInput>(uid, 'meetings', cb, 80);
export const createMeeting = (uid: string, input: Omit<MeetingInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'meetings', MeetingSchema, input);
export const updateMeeting = (uid: string, id: string, next: Omit<MeetingInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'meetings', id, MeetingSchema, next);
export const deleteMeeting = (uid: string, id: string) => deleteUserDoc(uid, 'meetings', id);

export const subscribeSkills = (uid: string, cb: (items: Array<WithId<SkillItemInput>>) => void) =>
  subscribeUserSubcollection<SkillItemInput>(uid, 'skills', cb, 60);
export const createSkill = (uid: string, input: Omit<SkillItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'skills', SkillItemSchema, input);
export const updateSkill = (uid: string, id: string, next: Omit<SkillItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'skills', id, SkillItemSchema, next);
export const deleteSkill = (uid: string, id: string) => deleteUserDoc(uid, 'skills', id);

export const subscribeChores = (uid: string, cb: (items: Array<WithId<ChoreInput>>) => void) =>
  subscribeUserSubcollection<ChoreInput>(uid, 'chores', cb, 80);
export const createChore = (uid: string, input: Omit<ChoreInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'chores', ChoreSchema, input);
export const updateChore = (uid: string, id: string, next: Omit<ChoreInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'chores', id, ChoreSchema, next);
export const deleteChore = (uid: string, id: string) => deleteUserDoc(uid, 'chores', id);

export const subscribeGroceryItems = (uid: string, cb: (items: Array<WithId<GroceryItemInput>>) => void) =>
  subscribeUserSubcollection<GroceryItemInput>(uid, 'groceryItems', cb, 150);
export const createGroceryItem = (uid: string, input: Omit<GroceryItemInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'groceryItems', GroceryItemSchema, input);
export const updateGroceryItem = (uid: string, id: string, next: Omit<GroceryItemInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'groceryItems', id, GroceryItemSchema, next);
export const deleteGroceryItem = (uid: string, id: string) => deleteUserDoc(uid, 'groceryItems', id);

export const subscribeMealPlans = (uid: string, cb: (items: Array<WithId<MealPlanInput>>) => void) =>
  subscribeUserSubcollection<MealPlanInput>(uid, 'mealPlans', cb, 120);
export const createMealPlan = (uid: string, input: Omit<MealPlanInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'mealPlans', MealPlanSchema, input);
export const deleteMealPlan = (uid: string, id: string) => deleteUserDoc(uid, 'mealPlans', id);

export const deleteWageJob = (uid: string, id: string) => deleteUserDoc(uid, 'wageJobs', id);

// -------------------------------------------------------------------------
// Phase 5: Spiritual
// -------------------------------------------------------------------------

export const subscribePrayerLogs = (uid: string, cb: (items: Array<WithId<SpiritualPrayerLogInput>>) => void) =>
  subscribeUserSubcollection<SpiritualPrayerLogInput>(uid, 'spiritualPrayerLogs', cb, 90);

export async function upsertPrayerLog(
  uid: string,
  dateStr: string,
  input: Omit<SpiritualPrayerLogInput, 'uid' | 'date' | 'schemaVersion'>,
  exists: boolean
): Promise<void> {
  const validated = SpiritualPrayerLogSchema.parse({
    ...input,
    uid,
    date: dateStr,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(db, 'users', uid, 'spiritualPrayerLogs', dateStr);
  const path = `users/${uid}/spiritualPrayerLogs/${dateStr}`;
  try {
    if (!exists) {
      await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      const mutable: Record<string, unknown> = { ...validated };
      delete mutable.uid;
      delete mutable.date;
      delete mutable.schemaVersion;
      await updateDoc(ref, { ...mutable, updatedAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const subscribeSpiritualPractices = (uid: string, cb: (items: Array<WithId<SpiritualPracticeInput>>) => void) =>
  subscribeUserSubcollection<SpiritualPracticeInput>(uid, 'spiritualPractices', cb, 80);
export const createSpiritualPractice = (uid: string, input: Omit<SpiritualPracticeInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'spiritualPractices', SpiritualPracticeSchema, input);
export const updateSpiritualPractice = (uid: string, id: string, next: Omit<SpiritualPracticeInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'spiritualPractices', id, SpiritualPracticeSchema, next);
export const deleteSpiritualPractice = (uid: string, id: string) => deleteUserDoc(uid, 'spiritualPractices', id);

export async function deleteAllSpiritualUserData(uid: string): Promise<number> {
  let deleted = 0;
  const batch = writeBatch(db);
  for (const colName of ['spiritualPrayerLogs', 'spiritualPractices'] as const) {
    const q = query(collection(db, 'users', uid, colName), where('uid', '==', uid), limit(250));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      batch.delete(d.ref);
      deleted += 1;
    }
  }
  if (deleted > 0) await batch.commit();
  return deleted;
}

// -------------------------------------------------------------------------
// Phase 6: Personal Finance
// -------------------------------------------------------------------------

export const subscribeFinanceTransactions = (uid: string, cb: (items: Array<WithId<FinanceTransactionInput>>) => void) =>
  subscribeUserSubcollection<FinanceTransactionInput>(uid, 'financeTransactions', cb, 250, 'dateIso', 'desc');
export const createFinanceTransaction = (uid: string, input: Omit<FinanceTransactionInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'financeTransactions', FinanceTransactionSchema, input);
export const deleteFinanceTransaction = (uid: string, id: string) => deleteUserDoc(uid, 'financeTransactions', id);

export const subscribeFinanceBudgets = (uid: string, cb: (items: Array<WithId<FinanceBudgetInput>>) => void) =>
  subscribeUserSubcollection<FinanceBudgetInput>(uid, 'financeBudgets', cb, 80);
export const createFinanceBudget = (uid: string, input: Omit<FinanceBudgetInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'financeBudgets', FinanceBudgetSchema, input);
export const deleteFinanceBudget = (uid: string, id: string) => deleteUserDoc(uid, 'financeBudgets', id);

export const subscribeFinanceSavings = (uid: string, cb: (items: Array<WithId<FinanceSavingInput>>) => void) =>
  subscribeUserSubcollection<FinanceSavingInput>(uid, 'financeSavings', cb, 60);
export const createFinanceSaving = (uid: string, input: Omit<FinanceSavingInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'financeSavings', FinanceSavingSchema, input);
export const updateFinanceSaving = (uid: string, id: string, next: Omit<FinanceSavingInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'financeSavings', id, FinanceSavingSchema, next);
export const deleteFinanceSaving = (uid: string, id: string) => deleteUserDoc(uid, 'financeSavings', id);

export const subscribeFinanceBills = (uid: string, cb: (items: Array<WithId<FinanceBillInput>>) => void) =>
  subscribeUserSubcollection<FinanceBillInput>(uid, 'financeBills', cb, 80);
export const createFinanceBill = (uid: string, input: Omit<FinanceBillInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'financeBills', FinanceBillSchema, input);
export const updateFinanceBill = (uid: string, id: string, next: Omit<FinanceBillInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'financeBills', id, FinanceBillSchema, next);
export const deleteFinanceBill = (uid: string, id: string) => deleteUserDoc(uid, 'financeBills', id);

export const subscribeFinanceAssets = (uid: string, cb: (items: Array<WithId<FinanceAssetInput>>) => void) =>
  subscribeUserSubcollection<FinanceAssetInput>(uid, 'financeAssets', cb, 80);
export const createFinanceAsset = (uid: string, input: Omit<FinanceAssetInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'financeAssets', FinanceAssetSchema, input);
export const deleteFinanceAsset = (uid: string, id: string) => deleteUserDoc(uid, 'financeAssets', id);

// -------------------------------------------------------------------------
// Phase 6: Family Groups, Members, Invites, Shared Items, Children
// -------------------------------------------------------------------------

export function subscribeUserFamilies(uid: string, cb: (items: Array<WithId<FamilyGroupInput>>) => void): Unsubscribe {
  const q = query(collection(db, 'families'), where('memberIds', 'array-contains', uid), limit(10));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as FamilyGroupInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'families')
  );
}

export async function createFamilyGroup(
  ownerUid: string,
  ownerName: string,
  familyName: string
): Promise<string> {
  const familyRef = doc(collection(db, 'families'));
  const validatedFamily = FamilyGroupSchema.parse({
    ownerUid,
    name: familyName.trim(),
    memberIds: [ownerUid],
    schemaVersion: SCHEMA_VERSION,
  });
  const validatedMember = FamilyMemberSchema.parse({
    uid: ownerUid,
    displayName: ownerName,
    role: 'owner',
    inviteCodeUsed: null,
    schemaVersion: SCHEMA_VERSION,
  });
  await setDoc(familyRef, {
    ...validatedFamily,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'families', familyRef.id, 'members', ownerUid), {
    ...validatedMember,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return familyRef.id;
}

export async function createFamilyInviteRecord(
  familyId: string,
  inviteCode: string,
  payload: Omit<FamilyInviteInput, 'familyId' | 'schemaVersion'>
): Promise<void> {
  const validated = FamilyInviteSchema.parse({
    ...payload,
    familyId,
    schemaVersion: SCHEMA_VERSION,
  });
  await setDoc(doc(db, 'families', familyId, 'invites', inviteCode), {
    ...validated,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function redeemFamilyInvite(
  familyId: string,
  inviteCode: string,
  uid: string,
  displayName: string
): Promise<void> {
  const inviteRef = doc(db, 'families', familyId, 'invites', inviteCode);
  const famRef = doc(db, 'families', familyId);
  const memberRef = doc(db, 'families', familyId, 'members', uid);

  const invSnap = await getDoc(inviteRef);
  if (!invSnap.exists()) throw new Error('Invite not found or invalid.');
  const inv = invSnap.data() as FamilyInviteInput;
  if (inv.used) throw new Error('This invite has already been used.');
  if (inv.expiresAtMs < Date.now()) throw new Error('This invite has expired.');

  const famSnap = await getDoc(famRef);
  if (!famSnap.exists()) throw new Error('Family group no longer exists.');
  const fam = famSnap.data() as FamilyGroupInput;
  if (fam.memberIds.includes(uid)) throw new Error('You are already a member of this family.');

  // Step 1: mark invite used by self
  await updateDoc(inviteRef, {
    used: true,
    usedByUid: uid,
    updatedAt: serverTimestamp(),
  });

  // Step 2: create member document referencing claimed inviteCode
  const memberData = FamilyMemberSchema.parse({
    uid,
    displayName,
    role: inv.targetRole,
    inviteCodeUsed: inviteCode,
    schemaVersion: SCHEMA_VERSION,
  });
  await setDoc(memberRef, {
    ...memberData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Step 3: append self to family memberIds
  await updateDoc(famRef, {
    memberIds: [...fam.memberIds, uid],
    updatedAt: serverTimestamp(),
  });
}

export function subscribeFamilyMembers(
  familyId: string,
  cb: (items: Array<WithId<FamilyMemberInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'members'), limit(20)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as FamilyMemberInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/members`)
  );
}

export function subscribeFamilySharedItems(
  familyId: string,
  cb: (items: Array<WithId<FamilySharedItemInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'sharedItems'), limit(100)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as FamilySharedItemInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/sharedItems`)
  );
}

export async function createFamilySharedItem(
  familyId: string,
  input: Omit<FamilySharedItemInput, 'familyId' | 'schemaVersion'>
): Promise<string> {
  const validated = FamilySharedItemSchema.parse({
    ...input,
    familyId,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'families', familyId, 'sharedItems'));
  await setDoc(ref, {
    ...validated,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleFamilySharedItem(
  familyId: string,
  itemId: string,
  done: boolean
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'sharedItems', itemId), {
    done,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteFamilySharedItem(familyId: string, itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'sharedItems', itemId));
}

export function subscribeFamilyChildren(
  familyId: string,
  cb: (items: Array<WithId<FamilyChildProfileInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'children'), limit(12)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as FamilyChildProfileInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/children`)
  );
}

export async function createFamilyChild(
  familyId: string,
  input: Omit<FamilyChildProfileInput, 'familyId' | 'aiAllowed' | 'schemaVersion'>
): Promise<string> {
  const validated = FamilyChildProfileSchema.parse({
    ...input,
    familyId,
    aiAllowed: false,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'families', familyId, 'children'));
  await setDoc(ref, {
    ...validated,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateFamilyChildStars(
  familyId: string,
  childId: string,
  stars: number
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'children', childId), {
    stars: Math.max(0, Math.round(stars)),
    updatedAt: serverTimestamp(),
  });
}

export function subscribeChildTasks(
  familyId: string,
  childId: string,
  cb: (items: Array<WithId<ChildTaskInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'children', childId, 'childTasks'), limit(50)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as ChildTaskInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/children/${childId}/childTasks`)
  );
}

export async function createChildTask(
  familyId: string,
  childId: string,
  title: string,
  starsReward: number
): Promise<string> {
  const validated = ChildTaskSchema.parse({
    familyId,
    childId,
    title,
    starsReward,
    completedToday: false,
    lastCompletedDate: null,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'families', familyId, 'children', childId, 'childTasks'));
  await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

export async function toggleChildTask(
  familyId: string,
  childId: string,
  taskId: string,
  completedToday: boolean,
  todayIso: string
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'children', childId, 'childTasks', taskId), {
    completedToday,
    lastCompletedDate: completedToday ? todayIso : null,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeChildRewards(
  familyId: string,
  childId: string,
  cb: (items: Array<WithId<ChildRewardInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'children', childId, 'childRewards'), limit(50)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as ChildRewardInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/children/${childId}/childRewards`)
  );
}

export async function createChildReward(
  familyId: string,
  childId: string,
  title: string,
  starCost: number
): Promise<string> {
  const validated = ChildRewardSchema.parse({
    familyId,
    childId,
    title,
    starCost,
    status: 'available',
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'families', familyId, 'children', childId, 'childRewards'));
  await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

export async function updateChildRewardStatus(
  familyId: string,
  childId: string,
  rewardId: string,
  status: ChildRewardInput['status']
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'children', childId, 'childRewards', rewardId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeChildReadingLogs(
  familyId: string,
  childId: string,
  cb: (items: Array<WithId<ChildReadingLogInput>>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'families', familyId, 'children', childId, 'childReadingLogs'), limit(50)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as ChildReadingLogInput }))),
    (err) => handleFirestoreError(err, OperationType.LIST, `families/${familyId}/children/${childId}/childReadingLogs`)
  );
}

export async function createChildReadingLog(
  familyId: string,
  childId: string,
  bookTitle: string,
  minutesRead: number,
  dateIso: string
): Promise<string> {
  const validated = ChildReadingLogSchema.parse({
    familyId,
    childId,
    bookTitle,
    minutesRead,
    dateIso,
    schemaVersion: SCHEMA_VERSION,
  });
  const ref = doc(collection(db, 'families', familyId, 'children', childId, 'childReadingLogs'));
  await setDoc(ref, { ...validated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

// -------------------------------------------------------------------------
// Phase 7: AI Plans
// -------------------------------------------------------------------------

export const subscribeAiPlans = (uid: string, cb: (items: Array<WithId<AiPlanRecordInput>>) => void) =>
  subscribeUserSubcollection<AiPlanRecordInput>(uid, 'aiPlans', cb, 30);
export const createAiPlan = (uid: string, input: Omit<AiPlanRecordInput, 'uid' | 'schemaVersion'>) =>
  createUserDoc(uid, 'aiPlans', AiPlanRecordSchema, input);
export const updateAiPlan = (uid: string, id: string, next: Omit<AiPlanRecordInput, 'uid' | 'schemaVersion'>) =>
  updateUserDoc(uid, 'aiPlans', id, AiPlanRecordSchema, next);

// Full client-side user data collector (for JSON Export & Starter-Tier fallback deletion)
export const USER_SUBCOLLECTIONS_ALL = [
  'tasks',
  'calendars',
  'events',
  'goals',
  'habits',
  'habitLogs',
  'notes',
  'notifications',
  'wageJobs',
  'semesters',
  'subjects',
  'timetableSlots',
  'assignments',
  'exams',
  'attendanceLogs',
  'grades',
  'researchProjects',
  'studySessions',
  'workProjects',
  'meetings',
  'skills',
  'chores',
  'groceryItems',
  'mealPlans',
  'spiritualPrayerLogs',
  'spiritualPractices',
  'financeTransactions',
  'financeBudgets',
  'financeSavings',
  'financeBills',
  'financeAssets',
  'aiPlans',
] as const;

export async function exportAllUserFirestoreData(uid: string): Promise<Record<string, unknown>> {
  const exportObj: Record<string, unknown> = {
    exportedAtIso: new Date().toISOString(),
    uid,
    settings: {},
    collections: {},
  };

  const userSnap = await getDoc(doc(db, 'users', uid));
  exportObj.profile = userSnap.exists() ? userSnap.data() : null;

  const settingsMap: Record<string, unknown> = {};
  for (const sId of ['modules', 'dashboardLayout', 'appearance', 'notifications', 'spiritual', 'ai', 'security']) {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', sId));
    if (snap.exists()) settingsMap[sId] = snap.data();
  }
  exportObj.settings = settingsMap;

  const colsMap: Record<string, Array<{ id: string; data: unknown }>> = {};
  for (const colName of USER_SUBCOLLECTIONS_ALL) {
    const snap = await getDocs(query(collection(db, 'users', uid, colName), where('uid', '==', uid), limit(500)));
    colsMap[colName] = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  }
  exportObj.collections = colsMap;
  return exportObj;
}

export async function deleteAllUserSubcollectionsClientSide(uid: string): Promise<void> {
  const docsToDelete: Array<ReturnType<typeof doc>> = [];
  for (const sId of ['modules', 'dashboardLayout', 'appearance', 'notifications', 'spiritual', 'ai', 'security']) {
    docsToDelete.push(doc(db, 'users', uid, 'settings', sId));
  }
  for (const colName of USER_SUBCOLLECTIONS_ALL) {
    const snap = await getDocs(query(collection(db, 'users', uid, colName), where('uid', '==', uid), limit(500)));
    for (const d of snap.docs) docsToDelete.push(d.ref);
  }
  docsToDelete.push(doc(db, 'users', uid));

  // Commit in chunks of 400
  for (let i = 0; i < docsToDelete.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of docsToDelete.slice(i, i + 400)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

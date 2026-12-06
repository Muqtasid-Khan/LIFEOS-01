import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, BookOpen, CalendarPlus, GraduationCap, Play, Plus, Pause, RotateCcw, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ASSIGNMENT_STATUSES,
  ATTENDANCE_STATUSES,
  RESEARCH_STAGES,
  type AssignmentStatus,
  type AttendanceStatus,
  type ResearchStage,
} from '../../../shared/constants.ts';
import type {
  AssignmentInput,
  AttendanceLogInput,
  ExamInput,
  GradeEntryInput,
  ResearchProjectInput,
  SemesterInput,
  StudySessionInput,
  SubjectInput,
  TimetableSlotInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import type { WithId } from '../../lib/db.ts';
import {
  createAssignment,
  createAttendanceLog,
  createCalendar,
  createEvent,
  createExam,
  createGrade,
  createResearchProject,
  createSemester,
  createStudySession,
  createSubject,
  createTimetableSlot,
  deleteAssignment,
  deleteExam,
  deleteGrade,
  deleteResearchProject,
  deleteSubject,
  deleteTimetableSlot,
  subscribeAssignments,
  subscribeAttendanceLogs,
  subscribeCalendars,
  subscribeExams,
  subscribeGrades,
  subscribeResearchProjects,
  subscribeSemesters,
  subscribeStudySessions,
  subscribeSubjects,
  subscribeTimetableSlots,
  updateAssignment,
  updateExam,
  updateResearchProject,
} from '../../lib/dbCollections.ts';
import {
  calculateAttendanceSummary,
  calculateWeightedGpa,
  generateExamRevisionSchedule,
  scorePctToGrade,
  type RevisionPlanItem,
} from '../../lib/studyCalc.ts';

import { getIntlLocale } from '../../lib/formatting.ts';

type StudyTab = 'subjects' | 'timetable' | 'assignments' | 'exams' | 'attendance' | 'grades' | 'research' | 'timer';

const COLORS = ['#183D32', '#9A7B4F', '#3A6B5C', '#6B4C6E', '#8F3A32'];

export function StudyPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, modulesSettings } = useUser();
  const { showToast } = useToast();

  const weekdays = useMemo(() => {
    const intlLoc = getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn');
    const fmt = new Intl.DateTimeFormat(intlLoc, { weekday: 'long' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2026, 0, 4 + i)));
  }, [profile?.locale, profile?.numeralSystem]);

  const [tab, setTab] = useState<StudyTab>('subjects');
  const [semesters, setSemesters] = useState<Array<WithId<SemesterInput>>>([]);
  const [subjects, setSubjects] = useState<Array<WithId<SubjectInput>>>([]);
  const [slots, setSlots] = useState<Array<WithId<TimetableSlotInput>>>([]);
  const [assignments, setAssignments] = useState<Array<WithId<AssignmentInput>>>([]);
  const [exams, setExams] = useState<Array<WithId<ExamInput>>>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<Array<WithId<AttendanceLogInput>>>([]);
  const [grades, setGrades] = useState<Array<WithId<GradeEntryInput>>>([]);
  const [research, setResearch] = useState<Array<WithId<ResearchProjectInput>>>([]);
  const [sessions, setSessions] = useState<Array<WithId<StudySessionInput>>>([]);
  const [calendars, setCalendars] = useState<Array<WithId<{ name: string }>>>([]);
  const [ready, setReady] = useState(false);

  // Forms state
  const [semName, setSemName] = useState('');
  const [gpaScale, setGpaScale] = useState(4.0);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subCredits, setSubCredits] = useState(3);
  const [subTargetAtt, setSubTargetAtt] = useState(75);
  const [subColor, setSubColor] = useState(COLORS[0]);
  const [subSemId, setSubSemId] = useState('');

  const [slotSubId, setSlotSubId] = useState('');
  const [slotDow, setSlotDow] = useState(1);
  const [slotStart, setSlotStart] = useState('09:00');
  const [slotEnd, setSlotEnd] = useState('10:00');
  const [slotRoom, setSlotRoom] = useState('');

  const [assTitle, setAssTitle] = useState('');
  const [assSubId, setAssSubId] = useState('');
  const [assDue, setAssDue] = useState(() => new Date().toISOString().slice(0, 10));

  const [examTitle, setExamTitle] = useState('');
  const [examSubId, setExamSubId] = useState('');
  const [examDate, setExamDate] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const [examTopicsRaw, setExamTopicsRaw] = useState('');

  const [attSubId, setAttSubId] = useState('');
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');

  const [gradeTitle, setGradeTitle] = useState('');
  const [gradeSubId, setGradeSubId] = useState('');
  const [gradeSemId, setGradeSemId] = useState('');
  const [gradeScore, setGradeScore] = useState(88);
  const [gradeCredits, setGradeCredits] = useState(3);

  const [resTitle, setResTitle] = useState('');
  const [resSupervisor, setResSupervisor] = useState('');
  const [resStage, setResStage] = useState<ResearchStage>('proposal');

  // Focus timer state
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSubId, setTimerSubId] = useState('');

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeSemesters(user.uid, setSemesters),
      subscribeSubjects(user.uid, (rows) => {
        setSubjects(rows);
        setReady(true);
      }),
      subscribeTimetableSlots(user.uid, setSlots),
      subscribeAssignments(user.uid, setAssignments),
      subscribeExams(user.uid, setExams),
      subscribeAttendanceLogs(user.uid, setAttendanceLogs),
      subscribeGrades(user.uid, setGrades),
      subscribeResearchProjects(user.uid, setResearch),
      subscribeStudySessions(user.uid, setSessions),
      subscribeCalendars(user.uid, setCalendars),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (user) {
            void createStudySession(user.uid, {
              subjectId: timerSubId || null,
              durationMinutes: 25,
              dateIso: new Date().toISOString().slice(0, 10),
              mode: 'pomodoro',
              notes: 'Completed 25-minute focus sprint',
            });
            showToast({ message: t('studyPage.sessionLogged'), variant: 'success' });
          }
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, user, timerSubId, showToast, t]);

  const higherEd = modulesSettings?.enabledModules.includes('study_higher') ?? false;
  const subNameMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.data.name])), [subjects]);

  const cgpa = useMemo(() => calculateWeightedGpa(grades.map((g) => g.data)), [grades]);
  const gpaChartData = useMemo(() => {
    if (semesters.length === 0) return [];
    return semesters.map((sem) => {
      const semGrades = grades.filter((g) => g.data.semesterId === sem.id).map((g) => g.data);
      return { name: sem.data.name, gpa: calculateWeightedGpa(semGrades) };
    });
  }, [semesters, grades]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const activeSubjectId = (val: string) => val || subjects[0]?.id || '';
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleSyncSlotToCalendar = async (slot: WithId<TimetableSlotInput>) => {
    let calId = calendars[0]?.id;
    if (!calId) {
      calId = await createCalendar(user.uid, { name: 'Study', color: '#183D32', visible: true, isDefault: true });
    }
    const dayCodes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    await createEvent(user.uid, {
      calendarId: calId,
      title: `${subNameMap.get(slot.data.subjectId) ?? 'Class'} (${slot.data.slotType})`,
      description: slot.data.room ? `Room: ${slot.data.room}` : '',
      startIso: `${todayIso}T${slot.data.startTime}`,
      endIso: `${todayIso}T${slot.data.endTime}`,
      allDay: false,
      timeZone: profile.timeZone,
      rrule: `FREQ=WEEKLY;BYDAY=${dayCodes[slot.data.dayOfWeek]}`,
      exdates: [],
      overridesJson: '{}',
      location: slot.data.room,
      reminderMinutes: 15,
      linkedTaskId: null,
      isDemo: false,
    });
    showToast({ message: t('tasksPage.scheduledToast'), variant: 'success' });
  };

  const tabs: Array<{ id: StudyTab; label: string }> = [
    { id: 'subjects', label: t('studyPage.tabs.subjects') },
    { id: 'timetable', label: t('studyPage.tabs.timetable') },
    { id: 'assignments', label: t('studyPage.tabs.assignments') },
    { id: 'exams', label: t('studyPage.tabs.exams') },
    { id: 'attendance', label: t('studyPage.tabs.attendance') },
    { id: 'grades', label: t('studyPage.tabs.grades') },
    ...(higherEd ? [{ id: 'research' as const, label: t('studyPage.tabs.research') }] : []),
    { id: 'timer', label: t('studyPage.tabs.timer') },
  ];

  const totalStudyMins = sessions.reduce((acc, s) => acc + s.data.durationMinutes, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.study')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t('studyPage.subtitle', { minutes: totalStudyMins, cgpa })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* SUBJECTS & SEMESTERS */}
      {tab === 'subjects' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-display text-base font-semibold">{t('studyPage.addSemester')}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!semName.trim()) return;
                void createSemester(user.uid, {
                  name: semName.trim(),
                  startDate: todayIso,
                  endDate: todayIso,
                  status: 'active',
                  gpaScale,
                });
                setSemName('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end"
            >
              <Input label={t('studyPage.semesterName')} value={semName} onChange={(e) => setSemName(e.target.value)} placeholder={t('extraUi.placeholders.semesterName')} />
              <Input type="number" step="0.1" label={t('studyPage.gpaScaleLabel')} value={String(gpaScale)} onChange={(e) => setGpaScale(Number(e.target.value) || 4)} />
              <Button type="submit">{t('common.add')}</Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-display text-base font-semibold">{t('studyPage.addSubject')}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!subName.trim()) return;
                void createSubject(user.uid, {
                  semesterId: subSemId || semesters[0]?.id || null,
                  code: subCode.trim(),
                  name: subName.trim(),
                  instructor: '',
                  credits: subCredits,
                  color: subColor,
                  targetAttendancePct: subTargetAtt,
                });
                setSubName('');
                setSubCode('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end"
            >
              <Input label={t('studyPage.subjectCode')} value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder={t('extraUi.placeholders.subjectCode')} />
              <div className="sm:col-span-2">
                <Input label={t('studyPage.subjectName')} value={subName} onChange={(e) => setSubName(e.target.value)} required />
              </div>
              <Input type="number" min={0} max={30} label={t('studyPage.creditsLabel')} value={String(subCredits)} onChange={(e) => setSubCredits(Number(e.target.value) || 0)} />
              <Button type="submit"><Plus className="h-4 w-4" />{t('common.add')}</Button>
              <Select label={t('studyPage.semesterLabel')} value={subSemId} onChange={(e) => setSubSemId(e.target.value)}>
                <option value="">{t('common.optional')}</option>
                {semesters.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Input type="number" min={0} max={100} label={t('studyPage.targetAttLabel')} value={String(subTargetAtt)} onChange={(e) => setSubTargetAtt(Number(e.target.value) || 75)} />
              <div className="flex items-center gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSubColor(c)}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer ${subColor === c ? 'border-[var(--text-primary)]' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </form>
          </Card>

          {subjects.length === 0 ? (
            <EmptyState icon={<GraduationCap className="h-5 w-5" />} title={t('studyPage.emptySubjects')} description={t('studyPage.emptySubjectsDesc')} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((sub) => (
                <Card key={sub.id} className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: sub.data.color }} />
                    <div>
                      <p className="font-semibold text-sm">{sub.data.code ? `${sub.data.code} · ` : ''}{sub.data.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t('extraUi.studySubjectMeta', { credits: sub.data.credits, target: sub.data.targetAttendancePct })}
                      </p>
                    </div>
                  </div>
                  <button type="button" onClick={() => void deleteSubject(user.uid, sub.id)} className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TIMETABLE */}
      {tab === 'timetable' && (
        <div className="space-y-6">
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sid = activeSubjectId(slotSubId);
                if (!sid) return;
                void createTimetableSlot(user.uid, {
                  subjectId: sid,
                  dayOfWeek: slotDow,
                  startTime: slotStart,
                  endTime: slotEnd,
                  room: slotRoom.trim(),
                  slotType: 'lecture',
                });
                setSlotRoom('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end"
            >
              <Select label={t('studyPage.subjectName')} value={activeSubjectId(slotSubId)} onChange={(e) => setSlotSubId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Select label={t('studyPage.dayLabel')} value={String(slotDow)} onChange={(e) => setSlotDow(Number(e.target.value))}>
                {weekdays.map((w, idx) => <option key={idx} value={idx}>{w}</option>)}
              </Select>
              <Input type="time" label={t('calendarPage.startTimeLabel')} value={slotStart} onChange={(e) => setSlotStart(e.target.value)} />
              <Input type="time" label={t('calendarPage.endTimeLabel')} value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} />
              <div className="flex gap-2">
                <Input label={t('studyPage.roomLabel')} value={slotRoom} onChange={(e) => setSlotRoom(e.target.value)} placeholder={t('extraUi.placeholders.room')} />
                <Button type="submit" disabled={subjects.length === 0}>{t('common.add')}</Button>
              </div>
            </form>
          </Card>

          <div className="space-y-2">
            {slots.map((slot) => (
              <Card key={slot.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold">{subNameMap.get(slot.data.subjectId) ?? t('studyPage.subjectName')}</p>
                  <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                    {weekdays[slot.data.dayOfWeek]} · {slot.data.startTime}–{slot.data.endTime} {slot.data.room ? `· ${slot.data.room}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void handleSyncSlotToCalendar(slot)}>
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>{t('tasksPage.scheduleAction')}</span>
                  </Button>
                  <button type="button" onClick={() => void deleteTimetableSlot(user.uid, slot.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ASSIGNMENTS */}
      {tab === 'assignments' && (
        <div className="space-y-6">
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sid = activeSubjectId(assSubId);
                if (!sid || !assTitle.trim()) return;
                void createAssignment(user.uid, {
                  subjectId: sid,
                  title: assTitle.trim(),
                  dueDate: assDue,
                  status: 'todo',
                  weightPct: 10,
                  scorePct: null,
                  notes: '',
                });
                setAssTitle('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
            >
              <Select label={t('studyPage.subjectName')} value={activeSubjectId(assSubId)} onChange={(e) => setAssSubId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Input label={t('tasksPage.titleLabel')} value={assTitle} onChange={(e) => setAssTitle(e.target.value)} required />
              <Input type="date" label={t('tasksPage.dueDateLabel')} value={assDue} onChange={(e) => setAssDue(e.target.value)} />
              <Button type="submit" disabled={subjects.length === 0}>{t('common.add')}</Button>
            </form>
          </Card>

          <Card className="divide-y divide-[var(--border-hairline)]">
            {assignments.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-4">{t('studyPage.emptyAssignments')}</p>
            ) : (
              assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold">{a.data.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">{subNameMap.get(a.data.subjectId) ?? ''} · {a.data.dueDate}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={a.data.status}
                      onChange={(e) =>
                        void updateAssignment(user.uid, a.id, { ...a.data, status: e.target.value as AssignmentStatus })
                      }
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                    >
                      {ASSIGNMENT_STATUSES.map((st) => (
                        <option key={st} value={st}>{t(`extraUi.assignmentStatuses.${st}`)}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => void deleteAssignment(user.uid, a.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* EXAMS & REVISION PLAN */}
      {tab === 'exams' && (
        <div className="space-y-6">
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sid = activeSubjectId(examSubId);
                if (!sid || !examTitle.trim()) return;
                const topics = examTopicsRaw.split(',').map((s) => s.trim()).filter(Boolean);
                const plan = generateExamRevisionSchedule(topics, todayIso, examDate);
                void createExam(user.uid, {
                  subjectId: sid,
                  title: examTitle.trim(),
                  examDate,
                  examTime: '09:00',
                  location: '',
                  syllabusTopics: topics,
                  revisionPlanJson: JSON.stringify(plan),
                  readinessPct: 0,
                });
                setExamTitle('');
                setExamTopicsRaw('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
            >
              <Select label={t('studyPage.subjectName')} value={activeSubjectId(examSubId)} onChange={(e) => setExamSubId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Input label={t('tasksPage.titleLabel')} value={examTitle} onChange={(e) => setExamTitle(e.target.value)} placeholder={t('extraUi.placeholders.examTitle')} required />
              <Input type="date" label={t('calendarPage.dateLabel')} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
              <Button type="submit" disabled={subjects.length === 0}>{t('studyPage.addExam')}</Button>
              <div className="sm:col-span-4">
                <Input label={t('studyPage.topicsLabel')} value={examTopicsRaw} onChange={(e) => setExamTopicsRaw(e.target.value)} placeholder={t('extraUi.placeholders.examTopics')} />
              </div>
            </form>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {exams.map((ex) => {
              let plan: RevisionPlanItem[] = [];
              try { plan = JSON.parse(ex.data.revisionPlanJson) as RevisionPlanItem[]; } catch { plan = []; }
              return (
                <Card key={ex.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-base">{ex.data.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {subNameMap.get(ex.data.subjectId) ?? ''} · {ex.data.examDate} · {t('extraUi.readinessPct', { pct: ex.data.readinessPct })}
                      </p>
                    </div>
                    <button type="button" onClick={() => void deleteExam(user.uid, ex.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {plan.length > 0 && (
                    <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2">
                      {plan.map((item, idx) => (
                        <label key={`${item.topic}_${idx}`} className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={item.completed}
                              onChange={(e) => {
                                const nextPlan = [...plan];
                                nextPlan[idx] = { ...item, completed: e.target.checked };
                                const done = nextPlan.filter((x) => x.completed).length;
                                const readinessPct = Math.round((done / nextPlan.length) * 100);
                                void updateExam(user.uid, ex.id, {
                                  ...ex.data,
                                  revisionPlanJson: JSON.stringify(nextPlan),
                                  readinessPct,
                                });
                              }}
                              className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                            />
                            <span className={item.completed ? 'line-through text-[var(--text-muted)]' : ''}>{item.topic}</span>
                          </span>
                          <span className="font-mono-tabular text-[var(--text-muted)]">{item.targetDateIso}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="space-y-6">
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sid = activeSubjectId(attSubId);
                if (!sid) return;
                void createAttendanceLog(user.uid, {
                  subjectId: sid,
                  date: todayIso,
                  status: attStatus,
                  note: '',
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end"
            >
              <Select label={t('studyPage.subjectName')} value={activeSubjectId(attSubId)} onChange={(e) => setAttSubId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Select label={t('tasksPage.statusLabel')} value={attStatus} onChange={(e) => setAttStatus(e.target.value as AttendanceStatus)}>
                {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{t(`extraUi.attendanceStatuses.${s}`)}</option>)}
              </Select>
              <Button type="submit" disabled={subjects.length === 0}>{t('studyPage.logAttendance')}</Button>
            </form>
          </Card>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {subjects.map((s) => {
              const subLogs = attendanceLogs.filter((l) => l.data.subjectId === s.id).map((l) => l.data);
              const summary = calculateAttendanceSummary(subLogs, s.data.targetAttendancePct);
              return (
                <Card key={s.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{s.data.name}</span>
                    <span className="font-mono-tabular text-lg font-bold">{summary.percentage}%</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t('extraUi.attendanceSessionsMeta', {
                      attended: summary.attendedCount,
                      total: summary.totalSessions,
                      target: s.data.targetAttendancePct,
                    })}
                  </p>
                  {summary.belowTarget && summary.totalSessions > 0 && (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-warning)]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{t('studyPage.belowThresholdWarning')}</span>
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* GRADES & CGPA */}
      {tab === 'grades' && (
        <div className="space-y-6">
          <Card variant="sand" className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">{t('studyPage.cumulativeGpa')}</p>
              <p className="font-mono-tabular text-3xl sm:text-4xl font-semibold text-[var(--accent-text)]">{cgpa.toFixed(2)}</p>
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {t('extraUi.recordedAssessmentsCount', { count: grades.length })}
            </div>
          </Card>

          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sid = activeSubjectId(gradeSubId);
                if (!sid || !gradeTitle.trim()) return;
                const semObj = semesters.find((s) => s.id === (gradeSemId || semesters[0]?.id));
                const mapped = scorePctToGrade(gradeScore, semObj?.data.gpaScale ?? 4.0);
                void createGrade(user.uid, {
                  semesterId: semObj?.id ?? null,
                  subjectId: sid,
                  title: gradeTitle.trim(),
                  credits: gradeCredits,
                  scorePct: gradeScore,
                  letterGrade: mapped.letter,
                  gradePoints: mapped.points,
                });
                setGradeTitle('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end"
            >
              <Select label={t('studyPage.subjectName')} value={activeSubjectId(gradeSubId)} onChange={(e) => setGradeSubId(e.target.value)}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
              <Input label={t('tasksPage.titleLabel')} value={gradeTitle} onChange={(e) => setGradeTitle(e.target.value)} placeholder={t('extraUi.placeholders.gradeTitle')} required />
              <Input type="number" min={0} max={100} label={t('studyPage.scorePctLabel')} value={String(gradeScore)} onChange={(e) => setGradeScore(Number(e.target.value) || 0)} />
              <Input type="number" min={0} max={30} label={t('studyPage.creditsLabel')} value={String(gradeCredits)} onChange={(e) => setGradeCredits(Number(e.target.value) || 0)} />
              <Button type="submit" disabled={subjects.length === 0}>{t('common.add')}</Button>
              <Select label={t('studyPage.semesterLabel')} value={gradeSemId} onChange={(e) => setGradeSemId(e.target.value)}>
                <option value="">{t('common.optional')}</option>
                {semesters.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
              </Select>
            </form>
          </Card>

          {gpaChartData.length > 0 && (
            <Card className="space-y-3">
              <h2 className="font-display text-base font-semibold">{t('studyPage.gpaTrendTitle')}</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gpaChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis domain={[0, 4]} stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                      cursor={{ fill: 'var(--bg-subtle)', opacity: 0.45 }}
                    />
                    <Bar dataKey="gpa" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Card className="divide-y divide-[var(--border-hairline)]">
            {grades.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium">{g.data.title} · {subNameMap.get(g.data.subjectId) ?? ''}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('extraUi.gradeEntryMeta', {
                      score: g.data.scorePct,
                      letter: g.data.letterGrade,
                      points: g.data.gradePoints,
                      credits: g.data.credits,
                    })}
                  </p>
                </div>
                <button type="button" onClick={() => void deleteGrade(user.uid, g.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* RESEARCH */}
      {tab === 'research' && (
        <div className="space-y-6">
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!resTitle.trim()) return;
                void createResearchProject(user.uid, {
                  title: resTitle.trim(),
                  supervisor: resSupervisor.trim(),
                  stage: resStage,
                  targetDate: null,
                  milestonesJson: '[]',
                  readingListJson: '[]',
                  notes: '',
                });
                setResTitle('');
                setResSupervisor('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
            >
              <Input label={t('tasksPage.titleLabel')} value={resTitle} onChange={(e) => setResTitle(e.target.value)} required />
              <Input label={t('studyPage.supervisorLabel')} value={resSupervisor} onChange={(e) => setResSupervisor(e.target.value)} />
              <Select label={t('studyPage.stageLabel')} value={resStage} onChange={(e) => setResStage(e.target.value as ResearchStage)}>
                {RESEARCH_STAGES.map((st) => <option key={st} value={st}>{t(`extraUi.researchStages.${st}`)}</option>)}
              </Select>
              <Button type="submit">{t('common.add')}</Button>
            </form>
          </Card>

          <div className="space-y-3">
            {research.map((proj) => (
              <Card key={proj.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm flex items-center gap-2"><BookOpen className="h-4 w-4 text-[var(--accent-text)]" />{proj.data.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {proj.data.supervisor || t('extraUi.independentLabel')} · {t(`extraUi.researchStages.${proj.data.stage}`)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={proj.data.stage}
                    onChange={(e) =>
                      void updateResearchProject(user.uid, proj.id, { ...proj.data, stage: e.target.value as ResearchStage })
                    }
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                  >
                    {RESEARCH_STAGES.map((st) => <option key={st} value={st}>{t(`extraUi.researchStages.${st}`)}</option>)}
                  </select>
                  <button type="button" onClick={() => void deleteResearchProject(user.uid, proj.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* FOCUS TIMER */}
      {tab === 'timer' && (
        <Card className="max-w-md space-y-5">
          <h2 className="font-display text-lg font-semibold">{t('studyPage.tabs.timer')}</h2>
          <Select label={t('studyPage.subjectName')} value={timerSubId} onChange={(e) => setTimerSubId(e.target.value)}>
            <option value="">{t('common.optional')}</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.data.name}</option>)}
          </Select>
          <div className="font-mono-tabular text-5xl font-bold text-center text-[var(--text-primary)] py-4">
            {String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:{String(timerSeconds % 60).padStart(2, '0')}
          </div>
          <div className="flex justify-center gap-3">
            <Button onClick={() => setTimerRunning((r) => !r)}>
              {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{timerRunning ? t('studyPage.pauseTimer') : t('studyPage.startTimer')}</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(25 * 60);
              }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('common.reset')}</span>
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

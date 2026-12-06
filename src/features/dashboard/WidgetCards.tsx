import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  GraduationCap,
  Hammer,
  Home,
  Sparkles,
  Target,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WidgetId } from '../../../shared/constants.ts';
import type {
  AssignmentInput,
  CalendarEventInput,
  ChoreInput,
  ExamInput,
  FamilyGroupInput,
  FinanceTransactionInput,
  GoalItemInput,
  GroceryItemInput,
  HabitItemInput,
  MeetingInput,
  SpiritualSettingsInput,
  TaskItemInput,
  UserProfileInput,
  WageJobInput,
  WorkProjectInput,
} from '../../../shared/schemas.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input } from '../../components/ui/FormControls.tsx';
import {
  formatCurrencyMinor,
  formatDisplayTime,
  formatFullDisplayDate,
  formatHijriDate,
  formatNumber,
} from '../../lib/formatting.ts';
import { summarizeTransactionsByCurrency } from '../../lib/financeCalc.ts';
import { calculatePrayerTimesForDate } from '../../lib/prayerService.ts';
import { expandEventInstances } from '../../lib/recurrence.ts';
import type { AssistantAvailabilityStatus } from '../../lib/assistantStatus.ts';
import type { WithId } from '../../lib/db.ts';

export interface DashboardWidgetContextProps {
  profile: UserProfileInput;
  spiritual: SpiritualSettingsInput | null;
  assistantConfigured: boolean;
  assistantStatus: AssistantAvailabilityStatus;
  onRetryAssistantStatus: () => void;
  tasks: Array<WithId<TaskItemInput>>;
  goals: Array<WithId<GoalItemInput>>;
  habits: Array<WithId<HabitItemInput>>;
  wageJobs: Array<WithId<WageJobInput>>;
  events: Array<WithId<CalendarEventInput>>;
  assignments: Array<WithId<AssignmentInput>>;
  exams: Array<WithId<ExamInput>>;
  workProjects: Array<WithId<WorkProjectInput>>;
  meetings: Array<WithId<MeetingInput>>;
  chores: Array<WithId<ChoreInput>>;
  groceries: Array<WithId<GroceryItemInput>>;
  financeTxs: Array<WithId<FinanceTransactionInput>>;
  families: Array<WithId<FamilyGroupInput>>;
  onToggleTask: (taskId: string, current: TaskItemInput) => Promise<void>;
  onDeleteTask: (taskId: string, current: TaskItemInput) => Promise<void>;
  onCheckInHabit: (habitId: string, current: HabitItemInput) => Promise<void>;
  onLogWageQuick: (attendance: 'worked' | 'rest', clientOrNote: string, agreedMajor: number) => Promise<void>;
  onMarkWagePaid: (entryId: string, current: WageJobInput) => Promise<void>;
}

function getGreetingKey(timeZone: string): string {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour < 12) return 'dashboard.greetingMorning';
    if (hour < 17) return 'dashboard.greetingAfternoon';
    return 'dashboard.greetingEvening';
  } catch {
    return 'dashboard.greetingMorning';
  }
}

export function renderWidgetBody(widgetId: WidgetId, ctx: DashboardWidgetContextProps) {
  return <WidgetBody widgetId={widgetId} ctx={ctx} />;
}

function WidgetBody({ widgetId, ctx }: { widgetId: WidgetId; ctx: DashboardWidgetContextProps }) {
  const { t } = useTranslation();
  const { profile, tasks, goals, habits, wageJobs } = ctx;
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);

  const [wageNote, setWageNote] = useState('');
  const [wageAmount, setWageAmount] = useState('');
  const [wageBusy, setWageBusy] = useState(false);

  switch (widgetId) {
    case 'today_glance': {
      const openTasks = tasks.filter((x) => x.data.status === 'todo' || x.data.status === 'in_progress').length;
      const doneTasks = tasks.filter((x) => x.data.status === 'done').length;
      const activeGoals = goals.filter((x) => x.data.status === 'active').length;
      const displayDate = formatFullDisplayDate(now, profile);
      const hijriDate =
        ctx.spiritual?.mode === 'muslim'
          ? formatHijriDate(now, profile.locale, profile.timeZone, profile.numeralSystem)
          : null;

      return (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t(getGreetingKey(profile.timeZone), { name: profile.displayName })}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              <span>{displayDate}</span>
              {hijriDate && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{hijriDate}</span>
                </>
              )}
              {profile.roles.length > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{profile.roles.map((r) => t(`roles.${r}.label`)).join(' / ')}</span>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
              <p className="text-xs text-[var(--text-muted)]">{t('widgets.today_glance.openTasks')}</p>
              <p className="mt-0.5 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {formatNumber(openTasks, profile.locale, profile.numeralSystem)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--accent-soft)]/70 px-3.5 py-2.5">
              <p className="text-xs text-[var(--accent-text)]">{t('widgets.today_glance.completedTasks')}</p>
              <p className="mt-0.5 font-mono-tabular text-2xl font-semibold text-[var(--accent-text)]">
                {formatNumber(doneTasks, profile.locale, profile.numeralSystem)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)]/55 px-3.5 py-2.5">
              <p className="text-xs text-[var(--text-muted)]">{t('widgets.today_glance.activeHabits')}</p>
              <p className="mt-0.5 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {formatNumber(habits.length, profile.locale, profile.numeralSystem)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--sand-soft)]/70 px-3.5 py-2.5">
              <p className="text-xs text-[var(--text-secondary)]">{t('widgets.today_glance.activeGoals')}</p>
              <p className="mt-0.5 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {formatNumber(activeGoals, profile.locale, profile.numeralSystem)}
              </p>
            </div>
          </div>
        </div>
      );
    }

    case 'wage_quick_panel': {
      const receivedMinor = wageJobs.reduce((acc, w) => acc + w.data.amountReceivedMinor, 0);
      const pendingMinor = wageJobs.reduce(
        (acc, w) => acc + Math.max(0, w.data.amountAgreedMinor - w.data.amountReceivedMinor),
        0
      );

      const handleQuickLog = async (status: 'worked' | 'rest') => {
        setWageBusy(true);
        try {
          const amountMajor = Number(wageAmount) || 0;
          await ctx.onLogWageQuick(
            status,
            wageNote.trim() || (status === 'rest' ? t('widgets.wage_quick_panel.restBtn') : t('widgets.wage_quick_panel.workedBtn')),
            status === 'rest' ? 0 : amountMajor
          );
          setWageNote('');
          setWageAmount('');
        } finally {
          setWageBusy(false);
        }
      };

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              size="lg"
              variant="primary"
              className="min-h-14 text-base"
              disabled={wageBusy}
              onClick={() => void handleQuickLog('worked')}
            >
              <Hammer className="h-5 w-5" />
              <span>{t('widgets.wage_quick_panel.workedBtn')}</span>
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="min-h-14 text-base"
              disabled={wageBusy}
              onClick={() => void handleQuickLog('rest')}
            >
              <span>{t('widgets.wage_quick_panel.restBtn')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                value={wageNote}
                onChange={(e) => setWageNote(e.target.value)}
                placeholder={t('widgets.wage_quick_panel.clientPlaceholder')}
              />
            </div>
            <Input
              type="number"
              min="0"
              value={wageAmount}
              onChange={(e) => setWageAmount(e.target.value)}
              placeholder={`${t('widgets.wage_quick_panel.agreedPlaceholder')} (${profile.currency})`}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[var(--border-hairline)] pt-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t('widgets.wage_quick_panel.totalEarned')}</p>
              <p className="font-mono-tabular text-xl font-semibold text-[var(--status-success)]">
                {formatCurrencyMinor(receivedMinor, profile.currency, profile.locale, profile.numeralSystem)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t('widgets.wage_quick_panel.totalPending')}</p>
              <p className="font-mono-tabular text-xl font-semibold text-[var(--status-warning)]">
                {formatCurrencyMinor(pendingMinor, profile.currency, profile.locale, profile.numeralSystem)}
              </p>
            </div>
          </div>

          {wageJobs.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">{t('widgets.wage_quick_panel.empty')}</p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {wageJobs.slice(0, 4).map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="space-y-0.5">
                    <p className="font-medium text-[var(--text-primary)]">
                      {job.data.clientOrNote}
                      {job.data.isDemo && (
                        <span className="ms-2 text-xs text-[var(--text-muted)]">
                          · {t('common.demoBadge')}
                        </span>
                      )}
                    </p>
                    <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {job.data.date} ·{' '}
                      {formatCurrencyMinor(
                        job.data.amountAgreedMinor,
                        job.data.currency,
                        profile.locale,
                        profile.numeralSystem
                      )}
                    </p>
                  </div>
                  {job.data.paymentStatus !== 'paid' && job.data.amountAgreedMinor > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void ctx.onMarkWagePaid(job.id, job.data)}
                    >
                      {t('widgets.wage_quick_panel.markPaid')}
                    </Button>
                  ) : (
                    <span className="text-xs font-medium text-[var(--status-success)]">
                      {job.data.attendanceStatus}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    case 'priority_tasks': {
      const sorted = [...tasks].sort((a, b) => {
        if (a.data.status === 'done' && b.data.status !== 'done') return 1;
        if (a.data.status !== 'done' && b.data.status === 'done') return -1;
        return 0;
      });
      if (sorted.length === 0) {
        return <EmptyState title={t('widgets.priority_tasks.empty')} description={t('widgets.priority_tasks.description')} />;
      }
      return (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {sorted.slice(0, 6).map((item) => {
            const done = item.data.status === 'done';
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => void ctx.onToggleTask(item.id, item.data)}
                  className="flex min-h-10 flex-1 items-center gap-3 text-start cursor-pointer"
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success)]" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                      {item.data.title}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.data.category} · {item.data.priority}
                      {item.data.dueDate ? ` · ${item.data.dueDate}` : ''}
                      {item.data.isDemo ? ` · ${t('common.demoBadge')}` : ''}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  onClick={() => void ctx.onDeleteTask(item.id, item.data)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      );
    }

    case 'upcoming_deadlines': {
      const upcoming = tasks.filter((x) => x.data.dueDate && x.data.status !== 'done');
      if (upcoming.length === 0) {
        return <EmptyState title={t('widgets.upcoming_deadlines.empty')} description={t('widgets.upcoming_deadlines.description')} />;
      }
      return (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {upcoming.slice(0, 5).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <span className="truncate font-medium">{item.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
                {item.data.dueDate}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    case 'habit_checkins': {
      if (habits.length === 0) {
        return <EmptyState title={t('widgets.habit_checkins.empty')} description={t('widgets.habit_checkins.description')} />;
      }
      return (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {habits.map((h) => {
            const doneToday = h.data.lastCompletedDate === todayIso;
            return (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {h.data.title}
                    {h.data.isDemo && (
                      <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">
                        · {t('common.demoBadge')}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {t('widgets.habit_checkins.consistency', { pct: h.data.consistency30d })}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={doneToday ? 'primary' : 'secondary'}
                  onClick={() => void ctx.onCheckInHabit(h.id, h.data)}
                >
                  {doneToday && <Check className="h-3.5 w-3.5" />}
                  <span>{doneToday ? t('widgets.habit_checkins.checkedIn') : t('widgets.habit_checkins.checkIn')}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      );
    }

    case 'goal_progress': {
      if (goals.length === 0) {
        return (
          <EmptyState
            icon={<Target className="h-4 w-4" />}
            title={t('widgets.goal_progress.empty')}
            description={t('widgets.goal_progress.description')}
          />
        );
      }
      return (
        <ul className="space-y-3">
          {goals.map((g) => (
            <li key={g.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">
                  {g.data.title}
                  {g.data.isDemo && (
                    <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">
                      · {t('common.demoBadge')}
                    </span>
                  )}
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                  {g.data.progress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="progress-fill h-full rounded-full bg-[var(--accent-primary)]"
                  style={{ width: `${g.data.progress}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      );
    }

    case 'weekly_progress': {
      const total = tasks.length;
      const done = tasks.filter((x) => x.data.status === 'done').length;
      if (total === 0) {
        return <EmptyState title={t('widgets.weekly_progress.empty')} description={t('widgets.weekly_progress.description')} />;
      }
      const pct = Math.round((done / total) * 100);
      return (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">{pct}%</span>
            <span className="text-xs text-[var(--text-secondary)]">
              {t('widgets.weekly_progress.summary', { done, total })}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="progress-fill h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      );
    }

    case 'today_schedule': {
      const todayEvents = ctx.events.flatMap((ev) =>
        expandEventInstances(ev.id, ev.data, todayIso, todayIso)
      );
      if (todayEvents.length === 0) {
        return (
          <EmptyState
            icon={<Calendar className="h-4 w-4" />}
            title={t('widgets.today_schedule.title')}
            description={t('widgets.today_schedule.noEvents')}
            action={
              <Link to="/app/calendar" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.calendar')}
              </Link>
            }
          />
        );
      }
      return (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {todayEvents.slice(0, 6).map((occ) => (
            <li key={occ.instanceId} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="truncate font-medium">{occ.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
                {occ.allDay ? t('calendarPage.allDay') : occ.startIso.slice(11, 16)}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    case 'study_focus': {
      const openAssignments = ctx.assignments.filter((a) => a.data.status !== 'submitted' && a.data.status !== 'graded');
      if (openAssignments.length === 0 && ctx.exams.length === 0) {
        return (
          <EmptyState
            icon={<GraduationCap className="h-4 w-4" />}
            title={t('widgets.study_focus.title')}
            description={t('widgets.study_focus.noItems')}
            action={
              <Link to="/app/study" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.study')}
              </Link>
            }
          />
        );
      }
      return (
        <div className="space-y-2 text-sm">
          {openAssignments.slice(0, 3).map((a) => (
            <div key={a.id} className="flex items-center justify-between py-1">
              <span className="truncate font-medium">{a.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{a.data.dueDate}</span>
            </div>
          ))}
          {ctx.exams.slice(0, 2).map((ex) => (
            <div key={ex.id} className="flex items-center justify-between py-1">
              <span className="truncate text-[var(--status-warning)] font-medium">{ex.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{ex.data.examDate}</span>
            </div>
          ))}
          <Link to="/app/study" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline pt-1">
            {t('nav.study')}
          </Link>
        </div>
      );
    }

    case 'work_focus': {
      const activeProjs = ctx.workProjects.filter((p) => p.data.status === 'active');
      if (activeProjs.length === 0 && ctx.meetings.length === 0) {
        return (
          <EmptyState
            icon={<Briefcase className="h-4 w-4" />}
            title={t('widgets.work_focus.title')}
            description={t('widgets.work_focus.noItems')}
            action={
              <Link to="/app/work" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.work')}
              </Link>
            }
          />
        );
      }
      return (
        <div className="space-y-2 text-sm">
          {activeProjs.slice(0, 3).map((p) => (
            <div key={p.id} className="flex items-center justify-between py-1">
              <span className="truncate font-medium">{p.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{p.data.progress}%</span>
            </div>
          ))}
          {ctx.meetings.slice(0, 2).map((m) => (
            <div key={m.id} className="flex items-center justify-between py-1">
              <span className="truncate text-xs text-[var(--text-secondary)]">{m.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{m.data.dateIso}</span>
            </div>
          ))}
          <Link to="/app/work" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline pt-1">
            {t('nav.work')}
          </Link>
        </div>
      );
    }

    case 'home_snapshot': {
      const uncheckedGroceries = ctx.groceries.filter((g) => !g.data.checked).length;
      if (ctx.chores.length === 0 && uncheckedGroceries === 0) {
        return (
          <EmptyState
            icon={<Home className="h-4 w-4" />}
            title={t('widgets.home_snapshot.title')}
            description={t('widgets.home_snapshot.noItems')}
            action={
              <Link to="/app/home" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.home')}
              </Link>
            }
          />
        );
      }
      return (
        <div className="space-y-2 text-sm">
          <p className="text-xs text-[var(--text-secondary)]">
            {ctx.chores.length} {t('homePage.choresTab')} · {uncheckedGroceries} {t('homePage.groceriesTab')}
          </p>
          {ctx.chores.slice(0, 3).map((c) => (
            <div key={c.id} className="flex items-center justify-between py-1">
              <span className="truncate font-medium">{c.data.title}</span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{c.data.nextDueDate || ''}</span>
            </div>
          ))}
          <Link to="/app/home" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline pt-1">
            {t('nav.home')}
          </Link>
        </div>
      );
    }

    case 'prayer_times': {
      if (
        ctx.spiritual?.mode === 'muslim' &&
        ctx.spiritual.latitude !== null &&
        ctx.spiritual.longitude !== null
      ) {
        const calc = calculatePrayerTimesForDate(
          now,
          ctx.spiritual.latitude,
          ctx.spiritual.longitude,
          ctx.spiritual.calculationMethod,
          ctx.spiritual.asrMethod,
          ctx.spiritual.adjustmentsJson
        );
        return (
          <div className="space-y-3">
            {calc.nextPrayer !== 'none' && calc.nextPrayerTime && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[var(--accent-text)]">
                  {t(`spiritualPage.prayerNames.${calc.nextPrayer}`)}
                </span>
                <span className="font-mono-tabular font-bold">
                  {formatDisplayTime(calc.nextPrayerTime, profile)}
                </span>
              </div>
            )}
            <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
              {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((p) => (
                <div key={p} className="rounded-lg bg-[var(--bg-subtle)] p-1.5">
                  <p className="text-[10px] text-[var(--text-muted)]">{t(`spiritualPage.prayerNames.${p}`)}</p>
                  <p className="font-mono-tabular font-semibold">{formatDisplayTime(calc[p], profile)}</p>
                </div>
              ))}
            </div>
            <Link to="/app/spiritual" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline">
              {t('nav.spiritual')}
            </Link>
          </div>
        );
      }
      return (
        <EmptyState
          icon={<Compass className="h-4 w-4" />}
          title={t('widgets.prayer_times.title')}
          description={t('spiritualPage.needLocationDesc')}
          action={
            <Link to="/app/spiritual" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
              {t('nav.spiritual')}
            </Link>
          }
        />
      );
    }

    case 'finance_snapshot': {
      const sums = summarizeTransactionsByCurrency(ctx.financeTxs.map((x) => x.data));
      if (sums.length === 0) {
        return (
          <EmptyState
            icon={<Wallet className="h-4 w-4" />}
            title={t('widgets.finance_snapshot.title')}
            description={t('financePage.noTransactions')}
            action={
              <Link to="/app/finance" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.finance')}
              </Link>
            }
          />
        );
      }
      return (
        <div className="space-y-2 text-sm">
          {sums.slice(0, 2).map((s) => (
            <div key={s.currency} className="flex items-center justify-between py-1">
              <span className="font-semibold">{s.currency}</span>
              <span className="font-mono-tabular">
                {formatCurrencyMinor(s.netMinor, s.currency, profile.locale, profile.numeralSystem)}
              </span>
            </div>
          ))}
          <Link to="/app/finance" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline">
            {t('nav.finance')}
          </Link>
        </div>
      );
    }

    case 'family_snapshot': {
      if (ctx.families.length === 0) {
        return (
          <EmptyState
            icon={<Users className="h-4 w-4" />}
            title={t('widgets.family_snapshot.title')}
            description={t('familyPage.noFamilyYet')}
            action={
              <Link to="/app/family" className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.family')}
              </Link>
            }
          />
        );
      }
      return (
        <div className="space-y-2 text-sm">
          {ctx.families.map((f) => (
            <div key={f.id} className="flex items-center justify-between py-1">
              <span className="font-medium">{f.data.name}</span>
              <span className="text-xs text-[var(--text-muted)]">
                {formatNumber(f.data.memberIds.length, profile.locale, profile.numeralSystem)} · {t('familyPage.membersTitle')}
              </span>
            </div>
          ))}
          <Link to="/app/family" className="inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline">
            {t('nav.family')}
          </Link>
        </div>
      );
    }

    case 'ai_plan_day':
      return (
        <div className="flex flex-col items-start gap-4 py-1 text-start">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#f5f1e8]/20 bg-[#f5f1e8]/10 text-[#c6a76c]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-lg font-semibold text-[#f5f1e8]">
              {t('widgets.ai_plan_day.title')}
            </p>
            <p className="text-sm leading-relaxed text-[#d8c5a5]">
              {ctx.assistantStatus === 'not_configured'
                ? t('widgets.ai_plan_day.notConfiguredNote')
                : ctx.assistantStatus === 'server_unavailable'
                  ? t('assistant.serverUnavailable')
                  : ctx.assistantStatus === 'checking'
                    ? t('common.loading')
                    : t('widgets.ai_plan_day.availableLiveNote')}
            </p>
          </div>
          <div>
            {ctx.assistantStatus === 'not_configured' ? (
              <Link to="/app/settings">
                <Button size="sm" variant="sand">
                  {t('widgets.ai_plan_day.actionLabel')}
                </Button>
              </Link>
            ) : ctx.assistantStatus === 'server_unavailable' ? (
              <Button size="sm" variant="sand" onClick={ctx.onRetryAssistantStatus}>
                {t('common.retry')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="sand"
                disabled={ctx.assistantStatus === 'checking'}
                onClick={() =>
                  window.dispatchEvent(new CustomEvent('lifeos-open-assistant', { detail: { action: 'plan_day' } }))
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('widgets.ai_plan_day.openAssistant')}</span>
              </Button>
            )}
          </div>
        </div>
      );

    default:
      return null;
  }
}

export function WidgetContainer({
  title,
  colSpan,
  variant = 'default',
  customizing,
  onMoveUp,
  onMoveDown,
  onHide,
  canMoveUp,
  canMoveDown,
  dragProps,
  children,
}: {
  title: string;
  colSpan: 1 | 2;
  variant?: 'default' | 'sand' | 'forest' | 'subtle';
  customizing: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onHide: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  dragProps?: Record<string, unknown>;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const isForest = variant === 'forest';
  return (
    <Card variant={variant} className={colSpan === 2 ? 'lg:col-span-2' : ''}>
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <h3
          className={`text-xs font-semibold uppercase tracking-[0.08em] ${
            isForest ? 'text-[#d8c5a5]' : 'text-[var(--text-muted)]'
          }`}
        >
          {title}
        </h3>
        {customizing && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              {...dragProps}
              className={`rounded-lg px-2 py-1 text-xs font-medium cursor-grab ${
                isForest
                  ? 'text-[#f5f1e8] hover:bg-[#f5f1e8]/12'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
              aria-label={t('dashboard.dragHandle')}
            >
              ⋮⋮
            </button>
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={onMoveUp}
              className={`rounded-lg px-1.5 py-1 text-xs disabled:opacity-30 cursor-pointer ${
                isForest
                  ? 'text-[#f5f1e8] hover:bg-[#f5f1e8]/12'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
              aria-label={t('common.moveUp')}
            >
              ↑
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={onMoveDown}
              className={`rounded-lg px-1.5 py-1 text-xs disabled:opacity-30 cursor-pointer ${
                isForest
                  ? 'text-[#f5f1e8] hover:bg-[#f5f1e8]/12'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
              aria-label={t('common.moveDown')}
            >
              ↓
            </button>
            <button
              type="button"
              onClick={onHide}
              className={`rounded-lg px-2 py-1 text-xs cursor-pointer ${
                isForest
                  ? 'text-[#d8c5a5] hover:bg-[#f5f1e8]/12'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {t('common.hide')}
            </button>
          </div>
        )}
      </div>
      {children}
    </Card>
  );
}

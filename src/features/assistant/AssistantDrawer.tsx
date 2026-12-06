import { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Sparkles, Square, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { normalizeLocaleCode } from '../../../shared/constants.ts';
import type {
  AssignmentInput,
  CalendarEventInput,
  GoalItemInput,
  HabitItemInput,
  TaskItemInput,
  TimetableSlotInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { createTask, deleteTask, subscribeGoals, subscribeHabits, subscribeTasks, type WithId } from '../../lib/db.ts';
import {
  createAiPlan,
  createEvent,
  deleteEvent,
  subscribeAiPlans,
  subscribeAssignments,
  subscribeEvents,
  subscribeTimetableSlots,
  updateAiPlan,
} from '../../lib/dbCollections.ts';
import { calculatePrayerTimesForDate } from '../../lib/prayerService.ts';
import { hhmmToMinutes } from '../../lib/scheduleEngine.ts';
import { classifyAssistantApiError } from '../../lib/assistantStatus.ts';

type ActionMode = 'plan_day' | 'break_down_task' | 'prioritize_tasks' | 'weekly_review';

interface AssistantProposal {
  summary: string;
  fittedBlocks: Array<{
    title: string;
    startHhmm: string;
    durationMinutes?: number;
    endHhmm: string;
    taskId: string | null;
    shiftedFromOverlap: boolean;
  }>;
  suggestedTasks: Array<{
    title: string;
    priority: 'urgent' | 'high' | 'normal' | 'low';
    category: string;
    estimatedMinutes: number;
  }>;
  insights: string[];
}

export function AssistantDrawer({
  open,
  initialAction = 'plan_day',
  onClose,
}: {
  open: boolean;
  initialAction?: ActionMode;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { profile, spiritual, aiSettings, assistantStatus, refreshAssistantStatus } = useUser();
  const { showToast } = useToast();

  const [actionType, setActionType] = useState<ActionMode>(initialAction);
  const [userPrompt, setUserPrompt] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressStepIdx, setProgressStepIdx] = useState(0);
  const [proposal, setProposal] = useState<AssistantProposal | null>(null);
  const [checkedBlocks, setCheckedBlocks] = useState<boolean[]>([]);
  const [checkedTasks, setCheckedTasks] = useState<boolean[]>([]);

  const abortRef = useRef<AbortController | null>(null);

  const [tasks, setTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [events, setEvents] = useState<Array<WithId<CalendarEventInput>>>([]);
  const [timetable, setTimetable] = useState<Array<WithId<TimetableSlotInput>>>([]);
  const [goals, setGoals] = useState<Array<WithId<GoalItemInput>>>([]);
  const [habits, setHabits] = useState<Array<WithId<HabitItemInput>>>([]);
  const [assignments, setAssignments] = useState<Array<WithId<AssignmentInput>>>([]);
  const [aiPlans, setAiPlans] = useState<Array<WithId<import('../../../shared/schemas.ts').AiPlanRecordInput>>>([]);

  useEffect(() => {
    setActionType(initialAction);
  }, [initialAction]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setProgressStepIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setProgressStepIdx((prev) => (prev < 2 ? prev + 1 : 2));
    }, 1300);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (!open || !user) return;
    const unsubs = [
      subscribeTasks(user.uid, setTasks),
      subscribeEvents(user.uid, setEvents),
      subscribeTimetableSlots(user.uid, setTimetable),
      subscribeGoals(user.uid, setGoals),
      subscribeHabits(user.uid, setHabits),
      subscribeAssignments(user.uid, setAssignments),
      subscribeAiPlans(user.uid, setAiPlans),
    ];
    return () => unsubs.forEach((u) => u());
  }, [open, user]);

  if (!open || !user || !profile) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const allowedCategories = aiSettings?.allowedCategories ?? ['tasks', 'calendar', 'goals', 'habits', 'study'];
  const aiEnabled = aiSettings?.enabled ?? true;
  const openTasks = tasks.filter((x) => x.data.status !== 'done' && x.data.status !== 'cancelled');

  const lastAppliedPlan = [...aiPlans].reverse().find((p) => p.data.applied && !p.data.undone) ?? null;

  const progressLabels = [
    t('assistant.progressSteps.preparing'),
    t('assistant.progressSteps.drafting'),
    t('assistant.progressSteps.fitting'),
  ];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setProgressStepIdx(0);
    setProposal(null);
    try {
      const fixedBlocks: Array<{
        title: string;
        startMinute: number;
        endMinute: number;
        source: 'calendar' | 'timetable' | 'prayer';
      }> = [];

      if (allowedCategories.includes('calendar')) {
        for (const ev of events) {
          if (ev.data.startIso.startsWith(todayIso) && !ev.data.allDay) {
            const sMin = hhmmToMinutes(ev.data.startIso.slice(11, 16));
            const eMin = hhmmToMinutes(ev.data.endIso.slice(11, 16));
            if (sMin >= 0 && eMin > sMin) {
              fixedBlocks.push({ title: ev.data.title, startMinute: sMin, endMinute: eMin, source: 'calendar' });
            }
          }
        }
        const dow = new Date().getDay();
        for (const slot of timetable) {
          if (slot.data.dayOfWeek === dow) {
            const sMin = hhmmToMinutes(slot.data.startTime);
            const eMin = hhmmToMinutes(slot.data.endTime);
            if (sMin >= 0 && eMin > sMin) {
              fixedBlocks.push({ title: slot.data.slotType, startMinute: sMin, endMinute: eMin, source: 'timetable' });
            }
          }
        }
      }

      if (
        allowedCategories.includes('spiritual') &&
        spiritual?.mode === 'muslim' &&
        spiritual.latitude !== null &&
        spiritual.longitude !== null
      ) {
        const pt = calculatePrayerTimesForDate(
          new Date(),
          spiritual.latitude,
          spiritual.longitude,
          spiritual.calculationMethod,
          spiritual.asrMethod,
          spiritual.adjustmentsJson
        );
        for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
          const d = pt[key];
          const min = d.getHours() * 60 + d.getMinutes();
          fixedBlocks.push({
            title: t(`spiritualPage.prayerNames.${key}`),
            startMinute: min,
            endMinute: min + 20,
            source: 'prayer',
          });
        }
      }

      const target = selectedTaskId ? openTasks.find((tItem) => tItem.id === selectedTaskId) : undefined;
      const token = await user.getIdToken();
      if (controller.signal.aborted) return;

      setProgressStepIdx(1);
      const activeLocale = normalizeLocaleCode(i18n.resolvedLanguage || i18n.language) ?? profile.locale;
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          actionType,
          locale: activeLocale,
          timeZone: profile.timeZone,
          todayIso,
          userPrompt: userPrompt.trim(),
          allowedCategories,
          targetTask: target
            ? { id: target.id, title: target.data.title, notes: target.data.notes.slice(0, 300) }
            : undefined,
          context: {
            openTasks: allowedCategories.includes('tasks')
              ? openTasks.slice(0, 20).map((tItem) => ({
                  id: tItem.id,
                  title: tItem.data.title,
                  priority: tItem.data.priority,
                  dueDate: tItem.data.dueDate,
                  estimatedMinutes: tItem.data.estimatedMinutes ?? 30,
                }))
              : [],
            fixedBlocks,
            goalsSummary: allowedCategories.includes('goals')
              ? goals.slice(0, 8).map((g) => ({ title: g.data.title, progress: g.data.progress }))
              : [],
            habitsSummary: allowedCategories.includes('habits')
              ? habits.slice(0, 8).map((h) => ({ title: h.data.title, consistency30d: h.data.consistency30d }))
              : [],
            studySummary: allowedCategories.includes('study')
              ? assignments.slice(0, 8).map((a) => ({ title: a.data.title, dueDate: a.data.dueDate }))
              : [],
          },
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
        const kind = classifyAssistantApiError(res.status, errBody);
        if (kind === 'not_configured') {
          showToast({ message: t('widgets.ai_plan_day.notConfiguredNote'), variant: 'error' });
        } else if (kind === 'rate_limited') {
          showToast({ message: t('lio.errors.rateLimited'), variant: 'error' });
        } else if (errBody?.error === 'invalid_payload' && errBody.message) {
          showToast({ message: errBody.message, variant: 'error' });
        } else {
          showToast({ message: t('assistant.serverUnavailable'), variant: 'error' });
        }
        return;
      }

      const data = (await res.json()) as AssistantProposal;
      setProposal(data);
      setCheckedBlocks(data.fittedBlocks.map(() => true));
      setCheckedTasks(data.suggestedTasks.map(() => true));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      showToast({ message: t('assistant.serverUnavailable'), variant: 'error' });
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const handleApplySelected = async () => {
    if (!proposal) return;
    const createdEventIds: string[] = [];
    const createdTaskIds: string[] = [];

    for (let i = 0; i < proposal.fittedBlocks.length; i++) {
      if (!checkedBlocks[i]) continue;
      const b = proposal.fittedBlocks[i];
      const evId = await createEvent(user.uid, {
        calendarId: 'default',
        title: b.title,
        description: t('assistant.drawerTitle'),
        startIso: `${todayIso}T${b.startHhmm}:00`,
        endIso: `${todayIso}T${b.endHhmm}:00`,
        allDay: false,
        timeZone: profile.timeZone,
        rrule: null,
        exdates: [],
        overridesJson: '{}',
        location: '',
        reminderMinutes: null,
        linkedTaskId: b.taskId,
        isDemo: false,
      });
      createdEventIds.push(evId);
    }

    for (let i = 0; i < proposal.suggestedTasks.length; i++) {
      if (!checkedTasks[i]) continue;
      const tk = proposal.suggestedTasks[i];
      const tId = await createTask(user.uid, {
        title: tk.title,
        notes: '',
        status: 'todo',
        priority: tk.priority,
        dueDate: todayIso,
        category: tk.category || t('extraUi.personalLabel'),
        estimatedMinutes: tk.estimatedMinutes,
        isDemo: false,
      });
      createdTaskIds.push(tId);
    }

    await createAiPlan(user.uid, {
      actionType,
      promptSummary: proposal.summary.slice(0, 280) || actionType,
      proposalJson: JSON.stringify({ createdEventIds, createdTaskIds }),
      applied: true,
      undone: false,
    });

    setProposal(null);
    showToast({ message: t('assistant.appliedToast'), variant: 'success' });
  };

  const handleUndoLast = async () => {
    if (!lastAppliedPlan) return;
    try {
      const parsed = JSON.parse(lastAppliedPlan.data.proposalJson) as {
        createdEventIds?: string[];
        createdTaskIds?: string[];
      };
      await Promise.all([
        ...(parsed.createdEventIds ?? []).map((id) => deleteEvent(user.uid, id).catch(() => undefined)),
        ...(parsed.createdTaskIds ?? []).map((id) => deleteTask(user.uid, id).catch(() => undefined)),
      ]);
      await updateAiPlan(user.uid, lastAppliedPlan.id, {
        ...lastAppliedPlan.data,
        undone: true,
      });
      showToast({ message: t('assistant.undoneToast'), variant: 'info' });
    } catch {
      showToast({ message: t('pages.errorDesc'), variant: 'error' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0f2820]/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <aside
        className="animate-modal-enter flex h-full w-full max-w-lg flex-col border-s border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
        aria-label={t('widgets.ai_plan_day.title')}
      >
        <div className="surface-forest-editorial flex items-center justify-between border-b border-[#2a5446] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f5f1e8]/12 text-[#c6a76c]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="font-display text-lg font-semibold text-[#f5f1e8]">{t('assistant.drawerTitle')}</h2>
          </div>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#d8c5a5] transition-colors hover:bg-[#f5f1e8]/12 hover:text-[#f5f1e8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {assistantStatus === 'not_configured' ? (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
              {t('widgets.ai_plan_day.notConfiguredNote')}
            </div>
          ) : assistantStatus === 'server_unavailable' ? (
            <div className="rounded-xl border border-[var(--status-danger)]/35 bg-[var(--bg-subtle)] p-4 space-y-3 text-sm text-[var(--text-secondary)]">
              <p>{t('assistant.serverUnavailable')}</p>
              <Button size="sm" variant="secondary" onClick={refreshAssistantStatus}>
                {t('common.retry')}
              </Button>
            </div>
          ) : !aiEnabled ? (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-2 text-sm text-[var(--text-secondary)]">
              <p>{t('assistant.disabledInPrivacy')}</p>
              <Link to="/app/settings" onClick={onClose} className="text-xs font-semibold text-[var(--accent-text)] hover:underline">
                {t('nav.settings')}
              </Link>
            </div>
          ) : (
            <>
              <form onSubmit={(e) => void handleGenerate(e)} className="space-y-3">
                <Select
                  label={t('assistant.actionLabel')}
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as ActionMode)}
                >
                  <option value="plan_day">{t('assistant.actions.plan_day')}</option>
                  <option value="break_down_task">{t('assistant.actions.break_down_task')}</option>
                  <option value="prioritize_tasks">{t('assistant.actions.prioritize_tasks')}</option>
                  <option value="weekly_review">{t('assistant.actions.weekly_review')}</option>
                </Select>

                {actionType === 'break_down_task' && (
                  <Select
                    label={t('assistant.selectTaskLabel')}
                    value={selectedTaskId}
                    onChange={(e) => setSelectedTaskId(e.target.value)}
                  >
                    <option value="">-- {t('assistant.chooseTask')} --</option>
                    {openTasks.map((tk) => (
                      <option key={tk.id} value={tk.id}>
                        {tk.data.title}
                      </option>
                    ))}
                  </Select>
                )}

                <Input
                  label={t('assistant.promptLabel')}
                  value={userPrompt}
                  onChange={(e) => setUserPrompt(e.target.value)}
                  placeholder={t('assistant.promptPlaceholder')}
                  maxLength={500}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('assistant.scopeNotice', {
                      categories: allowedCategories.map((c) => t(`extraUi.aiCategories.${c}`)).join(', '),
                    })}
                  </p>
                  <div className="flex items-center gap-2">
                    {loading ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => abortRef.current?.abort()}
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>{t('common.stop')}</span>
                      </Button>
                    ) : null}
                    <Button type="submit" disabled={loading}>
                      <Sparkles className="h-4 w-4" />
                      <span>{loading ? t('assistant.generating') : t('assistant.generateBtn')}</span>
                    </Button>
                  </div>
                </div>
              </form>

              {loading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-primary)]"
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)] animate-pulse" />
                  <span>{progressLabels[progressStepIdx]}</span>
                </div>
              )}

              {lastAppliedPlan && (
                <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs">
                  <span className="truncate">{lastAppliedPlan.data.promptSummary}</span>
                  <Button size="sm" variant="ghost" onClick={() => void handleUndoLast()}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('assistant.undoLastBatch')}</span>
                  </Button>
                </div>
              )}

              {proposal && (
                <div className="space-y-4 rounded-xl border border-[var(--accent-primary)] p-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                      {t('assistant.previewTitle')}
                    </p>
                    <p className="text-sm text-[var(--text-primary)]">{proposal.summary}</p>
                  </div>

                  {proposal.fittedBlocks.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">{t('assistant.proposedBlocks')}</p>
                      {proposal.fittedBlocks.map((b, i) => (
                        <label
                          key={`${b.title}-${i}`}
                          className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] p-2.5 text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checkedBlocks[i] ?? true}
                            onChange={(e) =>
                              setCheckedBlocks((prev) => prev.map((v, idx) => (idx === i ? e.target.checked : v)))
                            }
                            className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                          />
                          <div>
                            <p className="font-medium">{b.title}</p>
                            <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                              {b.startHhmm} - {b.endHhmm}
                              {b.shiftedFromOverlap ? ` · ${t('assistant.shiftedNonOverlap')}` : ''}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  {proposal.suggestedTasks.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">{t('assistant.proposedTasks')}</p>
                      {proposal.suggestedTasks.map((tk, i) => (
                        <label
                          key={`${tk.title}-${i}`}
                          className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] p-2.5 text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checkedTasks[i] ?? true}
                            onChange={(e) =>
                              setCheckedTasks((prev) => prev.map((v, idx) => (idx === i ? e.target.checked : v)))
                            }
                            className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                          />
                          <div>
                            <p className="font-medium">{tk.title}</p>
                            <p className="text-xs text-[var(--text-muted)]">
                              {t(`extraUi.priorities.${tk.priority}`)} · {tk.category || t('extraUi.personalLabel')} · {tk.estimatedMinutes}m
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  {proposal.insights.length > 0 && (
                    <ul className="list-disc ps-5 space-y-1 text-xs text-[var(--text-secondary)]">
                      {proposal.insights.map((ins, i) => (
                        <li key={i}>{ins}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
                    <Button size="sm" variant="ghost" onClick={() => setProposal(null)}>
                      {t('assistant.discardBtn')}
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => void handleApplySelected()}>
                      <Check className="h-3.5 w-3.5" />
                      <span>{t('assistant.applySelectedBtn')}</span>
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

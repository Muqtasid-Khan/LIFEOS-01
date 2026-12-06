import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Circle,
  Columns3,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TASK_PRIORITIES, TASK_QUADRANTS, TASK_STATUSES, type TaskPriority, type TaskQuadrant, type TaskStatus } from '../../../shared/constants.ts';
import type { TaskItemInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { createTask, deleteTask, subscribeTasks, toggleTaskStatus, type WithId } from '../../lib/db.ts';
import { createCalendar, createEvent, subscribeCalendars, updateTaskFull } from '../../lib/dbCollections.ts';

type SmartFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
type ViewMode = 'list' | 'board' | 'matrix';

function parseQuickTaskText(raw: string): { title: string; dueDate: string | null; priority: TaskPriority } {
  let title = raw.trim();
  let dueDate: string | null = null;
  let priority: TaskPriority = 'normal';

  const now = new Date();
  if (/\btoday\b/i.test(title)) {
    dueDate = now.toISOString().slice(0, 10);
    title = title.replace(/\btoday\b/i, '').trim();
  } else if (/\btomorrow\b/i.test(title)) {
    const tom = new Date(now.getTime() + 86_400_000);
    dueDate = tom.toISOString().slice(0, 10);
    title = title.replace(/\btomorrow\b/i, '').trim();
  }

  if (/!urgent\b/i.test(title) || /\burgent\b/i.test(title)) {
    priority = 'urgent';
    title = title.replace(/!urgent\b/i, '').trim();
  } else if (/!high\b/i.test(title)) {
    priority = 'high';
    title = title.replace(/!high\b/i, '').trim();
  }

  return { title: title || raw.trim(), dueDate, priority };
}

export function TasksPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile } = useUser();
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [calendars, setCalendars] = useState<Array<WithId<{ name: string; color: string }>>>([]);
  const [ready, setReady] = useState(false);

  const [filter, setFilter] = useState<SmartFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [quickInput, setQuickInput] = useState('');
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState<WithId<TaskItemInput> | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<WithId<TaskItemInput> | null>(null);
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduleStartTime, setScheduleStartTime] = useState('09:00');
  const [scheduleEndTime, setScheduleEndTime] = useState('10:00');

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeTasks(user.uid, (items) => {
        setTasks(items);
        setReady(true);
      }),
      subscribeCalendars(user.uid, setCalendars),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((item) => {
      const d = item.data;
      if (q && !d.title.toLowerCase().includes(q) && !d.category.toLowerCase().includes(q) && !d.notes.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'completed') return d.status === 'done';
      if (d.status === 'done' && filter !== 'all') return false;
      if (filter === 'today') return d.dueDate === todayIso;
      if (filter === 'overdue') return Boolean(d.dueDate && d.dueDate < todayIso && d.status !== 'done');
      if (filter === 'upcoming') return Boolean(d.dueDate && d.dueDate >= todayIso);
      return true;
    });
  }, [tasks, filter, searchQuery, todayIso]);

  if (!user || !profile || !ready) {
    return <PageSkeleton />;
  }

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    setBusy(true);
    try {
      const parsed = parseQuickTaskText(quickInput);
      await createTask(user.uid, {
        title: parsed.title,
        notes: '',
        status: 'todo',
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        category: profile.responsibilities[0] || 'Personal',
        subtasks: [],
        tags: [],
        isDemo: false,
      });
      setQuickInput('');
      showToast({ message: t('dashboard.quickTaskAdded'), variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (item: WithId<TaskItemInput>) => {
    const prev = item.data.status;
    const next: TaskStatus = prev === 'done' ? 'todo' : 'done';
    await toggleTaskStatus(user.uid, item.id, next, item.data);
    showToast({
      message: next === 'done' ? t('widgets.priority_tasks.markDone') : t('widgets.priority_tasks.reopen'),
      onUndo: () => void toggleTaskStatus(user.uid, item.id, prev, { ...item.data, status: next }),
    });
  };

  const handleDelete = async (item: WithId<TaskItemInput>) => {
    await deleteTask(user.uid, item.id);
    setSelectedIds((ids) => ids.filter((id) => id !== item.id));
    showToast({
      message: t('common.delete'),
      onUndo: () =>
        void createTask(user.uid, {
          ...item.data,
        }),
    });
  };

  const handleBulkComplete = async () => {
    const targets = tasks.filter((x) => selectedIds.includes(x.id));
    await Promise.all(targets.map((x) => toggleTaskStatus(user.uid, x.id, 'done', x.data)));
    setSelectedIds([]);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleBulkDelete = async () => {
    await Promise.all(selectedIds.map((id) => deleteTask(user.uid, id)));
    setSelectedIds([]);
    showToast({ message: t('common.delete'), variant: 'success' });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await updateTaskFull(user.uid, editing.id, {
      ...editing.data,
    });
    setEditing(null);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleScheduleOnCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    let calId = calendars[0]?.id;
    if (!calId) {
      calId = await createCalendar(user.uid, {
        name: 'Personal',
        color: '#183D32',
        visible: true,
        isDefault: true,
      });
    }
    const startIso = `${scheduleDate}T${scheduleStartTime}`;
    const endIso = `${scheduleDate}T${scheduleEndTime}`;
    await createEvent(user.uid, {
      calendarId: calId,
      title: scheduleTarget.data.title,
      description: scheduleTarget.data.notes,
      startIso,
      endIso,
      allDay: false,
      timeZone: profile.timeZone,
      rrule: null,
      exdates: [],
      overridesJson: '{}',
      location: '',
      reminderMinutes: 15,
      linkedTaskId: scheduleTarget.id,
      isDemo: scheduleTarget.data.isDemo,
    });
    await updateTaskFull(user.uid, scheduleTarget.id, {
      ...scheduleTarget.data,
      scheduledStart: startIso,
      scheduledEnd: endIso,
    });
    setScheduleTarget(null);
    showToast({ message: t('tasksPage.scheduledToast'), variant: 'success' });
  };

  const renderTaskRow = (item: WithId<TaskItemInput>) => {
    const done = item.data.status === 'done';
    const checked = selectedIds.includes(item.id);
    const subtasksDone = (item.data.subtasks ?? []).filter((s) => s.done).length;
    const subtasksTotal = (item.data.subtasks ?? []).length;

    return (
      <div
        key={item.id}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 transition-colors hover:border-[var(--border-strong)]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <input
            type="checkbox"
            aria-label={t('extraUi.selectTaskLabel', { title: item.data.title })}
            checked={checked}
            onChange={(e) =>
              setSelectedIds((prev) =>
                e.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)
              )
            }
            className="h-4 w-4 accent-[var(--accent-primary)] shrink-0"
          />
          <button
            type="button"
            onClick={() => void handleToggle(item)}
            aria-label={done ? t('widgets.priority_tasks.reopen') : t('widgets.priority_tasks.markDone')}
            className="shrink-0 cursor-pointer"
          >
            {done ? (
              <CheckCircle2 className="h-5 w-5 text-[var(--status-success)]" />
            ) : (
              <Circle className="h-5 w-5 text-[var(--text-muted)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setEditing({ id: item.id, data: { ...item.data } })}
            className="min-w-0 flex-1 text-start cursor-pointer"
          >
            <p className={`truncate text-sm font-medium ${done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
              {item.data.title}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {item.data.category} · {t(`extraUi.priorities.${item.data.priority}`)}
              {item.data.dueDate ? ` · ${item.data.dueDate}` : ''}
              {subtasksTotal > 0 ? ` · ${subtasksDone}/${subtasksTotal}` : ''}
              {item.data.isDemo ? ` · ${t('common.demoBadge')}` : ''}
            </p>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title={t('tasksPage.scheduleAction')}
            onClick={() => {
              setScheduleDate(item.data.dueDate || todayIso);
              setScheduleTarget(item);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={t('common.delete')}
            onClick={() => void handleDelete(item)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.tasks')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('tasksPage.subtitle')}</p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          {([
            { id: 'list', label: t('tasksPage.viewList'), icon: <List className="h-3.5 w-3.5" /> },
            { id: 'board', label: t('tasksPage.viewBoard'), icon: <Columns3 className="h-3.5 w-3.5" /> },
            { id: 'matrix', label: t('tasksPage.viewMatrix'), icon: null },
          ] as const).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setViewMode(v.id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === v.id
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {v.icon}
              <span>{v.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Add */}
      <form onSubmit={(e) => void handleQuickCreate(e)} className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <Input
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder={t('tasksPage.quickHintPlaceholder')}
          />
        </div>
        <Button type="submit" disabled={busy || !quickInput.trim()}>
          <Plus className="h-4 w-4" />
          <span>{t('dashboard.quickAddTask')}</span>
        </Button>
      </form>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {(['all', 'today', 'upcoming', 'overdue', 'completed'] as SmartFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filter === f
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t(`tasksPage.filters.${f}`)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('common.search')}
            className="min-h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] ps-9 pe-3 text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-sage)]/25"
          />
        </div>
      </div>

      {/* Bulk actions */}
      {selectedIds.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            {t('tasksPage.selectedCount', { count: selectedIds.length })}
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => void handleBulkComplete()}>
              {t('tasksPage.bulkComplete')}
            </Button>
            <Button size="sm" variant="danger" onClick={() => void handleBulkDelete()}>
              {t('common.delete')}
            </Button>
          </div>
        </Card>
      )}

      {/* Views */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          title={t('widgets.priority_tasks.empty')}
          description={t('tasksPage.emptyDesc')}
        />
      ) : viewMode === 'list' ? (
        <div className="space-y-2">{filteredTasks.map(renderTaskRow)}</div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(['todo', 'in_progress', 'done'] as const).map((colStatus) => {
            const colTasks = filteredTasks.filter((x) => x.data.status === colStatus);
            return (
              <Card key={colStatus} className="space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {t(`tasksPage.statuses.${colStatus}`)}
                  </h2>
                  <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{colTasks.length}</span>
                </div>
                <div className="space-y-2">
                  {colTasks.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-3 space-y-2 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <button
                        type="button"
                        onClick={() => setEditing({ id: item.id, data: { ...item.data } })}
                        className="text-start text-sm font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
                      >
                        {item.data.title}
                      </button>
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>{t(`extraUi.priorities.${item.data.priority}`)}</span>
                        <select
                          aria-label={t('tasksPage.statusLabel')}
                          value={item.data.status}
                          onChange={(e) =>
                            void toggleTaskStatus(user.uid, item.id, e.target.value as TaskStatus, item.data)
                          }
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs"
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {t(`tasksPage.statuses.${s}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TASK_QUADRANTS.map((qId) => {
            const qTasks = filteredTasks.filter((x) => (x.data.quadrant ?? 'do_first') === qId);
            return (
              <Card key={qId} className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t(`tasksPage.quadrants.${qId}`)}
                </h2>
                {qTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">{t('tasksPage.quadrantEmpty')}</p>
                ) : (
                  <div className="space-y-2">{qTasks.map(renderTaskRow)}</div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Task Dialog */}
      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={t('tasksPage.editTask')}
      >
        {editing && (
          <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
            <Input
              label={t('tasksPage.titleLabel')}
              value={editing.data.title}
              onChange={(e) => setEditing({ ...editing, data: { ...editing.data, title: e.target.value } })}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label={t('tasksPage.statusLabel')}
                value={editing.data.status}
                onChange={(e) =>
                  setEditing({ ...editing, data: { ...editing.data, status: e.target.value as TaskStatus } })
                }
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{t(`tasksPage.statuses.${s}`)}</option>
                ))}
              </Select>
              <Select
                label={t('tasksPage.priorityLabel')}
                value={editing.data.priority}
                onChange={(e) =>
                  setEditing({ ...editing, data: { ...editing.data, priority: e.target.value as TaskPriority } })
                }
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{t(`extraUi.priorities.${p}`)}</option>
                ))}
              </Select>
              <Input
                label={t('tasksPage.dueDateLabel')}
                type="date"
                value={editing.data.dueDate ?? ''}
                onChange={(e) =>
                  setEditing({ ...editing, data: { ...editing.data, dueDate: e.target.value || null } })
                }
              />
              <Select
                label={t('tasksPage.quadrantLabel')}
                value={editing.data.quadrant ?? 'do_first'}
                onChange={(e) =>
                  setEditing({ ...editing, data: { ...editing.data, quadrant: e.target.value as TaskQuadrant } })
                }
              >
                {TASK_QUADRANTS.map((q) => (
                  <option key={q} value={q}>{t(`tasksPage.quadrants.${q}`)}</option>
                ))}
              </Select>
            </div>
            <Input
              label={t('tasksPage.categoryLabel')}
              value={editing.data.category}
              onChange={(e) => setEditing({ ...editing, data: { ...editing.data, category: e.target.value } })}
            />
            <Textarea
              label={t('tasksPage.notesLabel')}
              rows={3}
              value={editing.data.notes}
              onChange={(e) => setEditing({ ...editing, data: { ...editing.data, notes: e.target.value } })}
            />

            {/* Subtasks editor */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('tasksPage.subtasksLabel')}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      data: {
                        ...editing.data,
                        subtasks: [
                          ...(editing.data.subtasks ?? []),
                          { id: `sub_${Date.now()}`, title: 'New step', done: false },
                        ],
                      },
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('common.add')}</span>
                </Button>
              </div>
              {(editing.data.subtasks ?? []).map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={st.done}
                    onChange={(e) => {
                      const next = [...(editing.data.subtasks ?? [])];
                      next[idx] = { ...st, done: e.target.checked };
                      setEditing({ ...editing, data: { ...editing.data, subtasks: next } });
                    }}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) => {
                      const next = [...(editing.data.subtasks ?? [])];
                      next[idx] = { ...st, title: e.target.value };
                      setEditing({ ...editing, data: { ...editing.data, subtasks: next } });
                    }}
                    className="flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('common.save')}</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Schedule Task on Calendar Dialog */}
      <Dialog
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        title={t('tasksPage.scheduleAction')}
      >
        {scheduleTarget && (
          <form onSubmit={(e) => void handleScheduleOnCalendar(e)} className="space-y-4">
            <p className="text-sm font-medium text-[var(--text-primary)]">{scheduleTarget.data.title}</p>
            <Input
              type="date"
              label={t('calendarPage.dateLabel')}
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="time"
                label={t('calendarPage.startTimeLabel')}
                value={scheduleStartTime}
                onChange={(e) => setScheduleStartTime(e.target.value)}
                required
              />
              <Input
                type="time"
                label={t('calendarPage.endTimeLabel')}
                value={scheduleEndTime}
                onChange={(e) => setScheduleEndTime(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setScheduleTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('common.save')}</Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}

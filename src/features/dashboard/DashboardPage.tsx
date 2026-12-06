import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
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
  TaskItemInput,
  WageJobInput,
  WorkProjectInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Input } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import {
  checkInHabitToday,
  createTask,
  createWageJob,
  deleteTask,
  loadDemoData,
  markWageJobPaid,
  removeDemoData,
  saveDashboardLayout,
  subscribeGoals,
  subscribeHabits,
  subscribeTasks,
  subscribeWageJobs,
  toggleTaskStatus,
  type WithId,
} from '../../lib/db.ts';
import {
  subscribeAssignments,
  subscribeChores,
  subscribeEvents,
  subscribeExams,
  subscribeFinanceTransactions,
  subscribeGroceryItems,
  subscribeMeetings,
  subscribeUserFamilies,
  subscribeWorkProjects,
} from '../../lib/dbCollections.ts';
import { getWidgetDefinition } from '../../modules/widgets.ts';
import { renderWidgetBody, WidgetContainer, type DashboardWidgetContextProps } from './WidgetCards.tsx';

function SortableWidget({
  widgetId,
  customizing,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onHide,
  ctx,
}: {
  widgetId: WidgetId;
  customizing: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onHide: () => void;
  ctx: DashboardWidgetContextProps;
}) {
  const { t } = useTranslation();
  const def = getWidgetDefinition(widgetId);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: widgetId,
    disabled: !customizing,
  });

  if (!def) return null;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const widgetVariant =
    widgetId === 'ai_plan_day'
      ? 'forest'
      : widgetId === 'wage_quick_panel'
        ? 'sand'
        : 'default';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={def.colSpan === 2 ? 'lg:col-span-2' : ''}
    >
      <WidgetContainer
        title={t(def.titleKey)}
        colSpan={def.colSpan}
        variant={widgetVariant}
        customizing={customizing}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onHide={onHide}
        dragProps={{ ...attributes, ...listeners }}
      >
        {renderWidgetBody(widgetId, ctx)}
      </WidgetContainer>
    </div>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const {
    profile,
    modulesSettings,
    dashboardLayout,
    spiritual,
    assistantConfigured,
    assistantStatus,
    refreshAssistantStatus,
  } = useUser();
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [goals, setGoals] = useState<Array<WithId<GoalItemInput>>>([]);
  const [habits, setHabits] = useState<Array<WithId<HabitItemInput>>>([]);
  const [wageJobs, setWageJobs] = useState<Array<WithId<WageJobInput>>>([]);
  const [events, setEvents] = useState<Array<WithId<CalendarEventInput>>>([]);
  const [assignments, setAssignments] = useState<Array<WithId<AssignmentInput>>>([]);
  const [exams, setExams] = useState<Array<WithId<ExamInput>>>([]);
  const [workProjects, setWorkProjects] = useState<Array<WithId<WorkProjectInput>>>([]);
  const [meetings, setMeetings] = useState<Array<WithId<MeetingInput>>>([]);
  const [chores, setChores] = useState<Array<WithId<ChoreInput>>>([]);
  const [groceries, setGroceries] = useState<Array<WithId<GroceryItemInput>>>([]);
  const [financeTxs, setFinanceTxs] = useState<Array<WithId<FinanceTransactionInput>>>([]);
  const [families, setFamilies] = useState<Array<WithId<FamilyGroupInput>>>([]);
  const [dataReady, setDataReady] = useState(false);

  const [customizing, setCustomizing] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!user) return;
    const enabled = modulesSettings?.enabledModules ?? [];
    const unsubs: Array<() => void> = [
      subscribeTasks(user.uid, (items) => {
        setTasks(items);
        setDataReady(true);
      }),
      subscribeGoals(user.uid, setGoals),
      subscribeHabits(user.uid, setHabits),
      subscribeWageJobs(user.uid, setWageJobs),
      subscribeEvents(user.uid, setEvents),
    ];

    if (enabled.includes('study_core') || enabled.includes('study_higher')) {
      unsubs.push(subscribeAssignments(user.uid, setAssignments));
      unsubs.push(subscribeExams(user.uid, setExams));
    }
    if (enabled.includes('work')) {
      unsubs.push(subscribeWorkProjects(user.uid, setWorkProjects));
      unsubs.push(subscribeMeetings(user.uid, setMeetings));
    }
    if (enabled.includes('home')) {
      unsubs.push(subscribeChores(user.uid, setChores));
      unsubs.push(subscribeGroceryItems(user.uid, setGroceries));
    }
    if (enabled.includes('finance')) {
      unsubs.push(subscribeFinanceTransactions(user.uid, setFinanceTxs));
    }
    if (enabled.includes('family')) {
      unsubs.push(subscribeUserFamilies(user.uid, setFamilies));
    }
    return () => unsubs.forEach((u) => u());
  }, [user, modulesSettings?.enabledModules]);

  const enabledModules = modulesSettings?.enabledModules ?? ['today', 'tasks', 'calendar', 'goals', 'habits'];
  const spiritualEnabled = enabledModules.includes('spiritual') && spiritual?.mode !== 'none';

  const visibleWidgetIds = useMemo(() => {
    const order = dashboardLayout?.widgetOrder ?? [];
    const hidden = new Set(dashboardLayout?.hiddenWidgets ?? []);
    return order.filter((wId) => {
      if (hidden.has(wId)) return false;
      const def = getWidgetDefinition(wId);
      if (!def) return false;
      if (def.requiredModule === 'spiritual') return spiritualEnabled;
      return enabledModules.includes(def.requiredModule);
    });
  }, [dashboardLayout, enabledModules, spiritualEnabled]);

  const hiddenWidgetIds = useMemo(() => {
    const hidden = dashboardLayout?.hiddenWidgets ?? [];
    return hidden.filter((wId) => {
      const def = getWidgetDefinition(wId);
      if (!def) return false;
      if (def.requiredModule === 'spiritual') return spiritualEnabled;
      return enabledModules.includes(def.requiredModule);
    });
  }, [dashboardLayout, enabledModules, spiritualEnabled]);

  if (!profile || !dataReady) {
    return <PageSkeleton />;
  }

  const hasAnyData =
    tasks.length > 0 ||
    goals.length > 0 ||
    habits.length > 0 ||
    wageJobs.length > 0 ||
    events.length > 0;
  const hasDemoData =
    tasks.some((x) => x.data.isDemo) ||
    goals.some((x) => x.data.isDemo) ||
    habits.some((x) => x.data.isDemo) ||
    wageJobs.some((x) => x.data.isDemo);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !quickTitle.trim()) return;
    setAddingTask(true);
    try {
      await createTask(user.uid, {
        title: quickTitle.trim(),
        notes: '',
        status: 'todo',
        priority: 'normal',
        dueDate: null,
        category: profile.responsibilities[0] || 'Personal',
        isDemo: false,
      });
      setQuickTitle('');
      showToast({ message: t('dashboard.quickTaskAdded'), variant: 'success' });
    } catch {
      showToast({ message: t('pages.errorDesc'), variant: 'error' });
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleTask = async (taskId: string, current: TaskItemInput) => {
    if (!user) return;
    const prevStatus = current.status;
    const nextStatus = prevStatus === 'done' ? 'todo' : 'done';
    await toggleTaskStatus(user.uid, taskId, nextStatus, current);
    showToast({
      message: nextStatus === 'done' ? t('widgets.priority_tasks.markDone') : t('widgets.priority_tasks.reopen'),
      onUndo: () => {
        void toggleTaskStatus(user.uid, taskId, prevStatus, { ...current, status: nextStatus });
      },
    });
  };

  const handleDeleteTask = async (taskId: string, current: TaskItemInput) => {
    if (!user) return;
    await deleteTask(user.uid, taskId);
    showToast({
      message: t('common.delete'),
      onUndo: () => {
        void createTask(user.uid, {
          title: current.title,
          notes: current.notes,
          status: current.status,
          priority: current.priority,
          dueDate: current.dueDate,
          category: current.category,
          isDemo: current.isDemo,
        });
      },
    });
  };

  const handleCheckInHabit = async (habitId: string, current: HabitItemInput) => {
    if (!user) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    await checkInHabitToday(user.uid, habitId, current, todayIso);
  };

  const handleLogWageQuick = async (
    attendance: 'worked' | 'rest',
    clientOrNote: string,
    agreedMajor: number
  ) => {
    if (!user) return;
    const agreedMinor = Math.max(0, Math.round(agreedMajor * 100));
    await createWageJob(user.uid, {
      date: new Date().toISOString().slice(0, 10),
      clientOrNote,
      attendanceStatus: attendance,
      amountAgreedMinor: agreedMinor,
      amountReceivedMinor: 0,
      currency: profile.currency,
      paymentStatus: agreedMinor === 0 ? 'paid' : 'pending',
      isDemo: false,
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleMarkWagePaid = async (entryId: string, current: WageJobInput) => {
    if (!user) return;
    await markWageJobPaid(user.uid, entryId, current);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!user || !dashboardLayout) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const fullOrder = [...dashboardLayout.widgetOrder];
    const oldIndex = fullOrder.indexOf(active.id as WidgetId);
    const newIndex = fullOrder.indexOf(over.id as WidgetId);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextOrder = arrayMove(fullOrder, oldIndex, newIndex);
    await saveDashboardLayout(user.uid, nextOrder, dashboardLayout.hiddenWidgets);
  };

  const moveWidgetByOffset = async (widgetId: WidgetId, offset: -1 | 1) => {
    if (!user || !dashboardLayout) return;
    const visibleIdx = visibleWidgetIds.indexOf(widgetId);
    const targetVisibleIdx = visibleIdx + offset;
    if (targetVisibleIdx < 0 || targetVisibleIdx >= visibleWidgetIds.length) return;

    const swapWithId = visibleWidgetIds[targetVisibleIdx];
    const fullOrder = [...dashboardLayout.widgetOrder];
    const idxA = fullOrder.indexOf(widgetId);
    const idxB = fullOrder.indexOf(swapWithId);
    if (idxA === -1 || idxB === -1) return;

    const nextOrder = arrayMove(fullOrder, idxA, idxB);
    await saveDashboardLayout(user.uid, nextOrder, dashboardLayout.hiddenWidgets);
  };

  const hideWidget = async (widgetId: WidgetId) => {
    if (!user || !dashboardLayout) return;
    const nextHidden = Array.from(new Set([...dashboardLayout.hiddenWidgets, widgetId]));
    await saveDashboardLayout(user.uid, dashboardLayout.widgetOrder, nextHidden);
  };

  const restoreWidget = async (widgetId: WidgetId) => {
    if (!user || !dashboardLayout) return;
    const nextHidden = dashboardLayout.hiddenWidgets.filter((id) => id !== widgetId);
    await saveDashboardLayout(user.uid, dashboardLayout.widgetOrder, nextHidden);
  };

  const handleLoadDemo = async () => {
    if (!user) return;
    setDemoBusy(true);
    try {
      await loadDemoData(user.uid, profile.currency, profile.roles);
      showToast({ message: t('dashboard.demoLoaded'), variant: 'success' });
    } finally {
      setDemoBusy(false);
    }
  };

  const handleRemoveDemo = async () => {
    if (!user) return;
    setDemoBusy(true);
    try {
      const count = await removeDemoData(user.uid);
      showToast({ message: t('dashboard.demoRemoved', { count }), variant: 'success' });
    } finally {
      setDemoBusy(false);
    }
  };

  const widgetCtx: DashboardWidgetContextProps = {
    profile,
    spiritual,
    assistantConfigured,
    assistantStatus,
    onRetryAssistantStatus: refreshAssistantStatus,
    tasks,
    goals,
    habits,
    wageJobs,
    events,
    assignments,
    exams,
    workProjects,
    meetings,
    chores,
    groceries,
    financeTxs,
    families,
    onToggleTask: handleToggleTask,
    onDeleteTask: handleDeleteTask,
    onCheckInHabit: handleCheckInHabit,
    onLogWageQuick: handleLogWageQuick,
    onMarkWagePaid: handleMarkWagePaid,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('nav.overview')}
          </h1>
          {modulesSettings?.simplifiedWageMode && (
            <p className="text-xs font-medium text-[var(--accent-text)]">
              {t('dashboard.wageSimpleModeBanner')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDemoData && (
            <Button
              size="sm"
              variant="secondary"
              disabled={demoBusy}
              onClick={() => void handleRemoveDemo()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('dashboard.removeDemo')}</span>
            </Button>
          )}
          <Button
            size="sm"
            variant={customizing ? 'primary' : 'secondary'}
            onClick={() => setCustomizing((c) => !c)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{customizing ? t('dashboard.doneCustomizing') : t('dashboard.customizeLayout')}</span>
          </Button>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleQuickAdd(e)}
        className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 sm:flex-row sm:items-center"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex-1">
          <Input
            aria-label={t('dashboard.quickAddTask')}
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={t('dashboard.quickTaskPlaceholder')}
            maxLength={200}
          />
        </div>
        <Button type="submit" size="md" disabled={addingTask || !quickTitle.trim()}>
          <Plus className="h-4 w-4" />
          <span>{t('dashboard.quickAddTask')}</span>
        </Button>
      </form>

      {!hasAnyData && (
        <Card variant="sand" className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              {t('dashboard.emptyChecklistTitle')}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {t('dashboard.emptyChecklistSubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/app/settings">
              <Button size="sm" variant="primary">
                {t('dashboard.checkReviewModules')}
              </Button>
            </Link>
            <Button size="sm" variant="secondary" disabled={demoBusy} onClick={() => void handleLoadDemo()}>
              {t('dashboard.checkLoadDemo')}
            </Button>
          </div>
        </Card>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void handleDragEnd(e)}>
        <SortableContext items={visibleWidgetIds} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {visibleWidgetIds.map((widgetId, idx) => (
              <SortableWidget
                key={widgetId}
                widgetId={widgetId}
                customizing={customizing}
                canMoveUp={idx > 0}
                canMoveDown={idx < visibleWidgetIds.length - 1}
                onMoveUp={() => void moveWidgetByOffset(widgetId, -1)}
                onMoveDown={() => void moveWidgetByOffset(widgetId, 1)}
                onHide={() => void hideWidget(widgetId)}
                ctx={widgetCtx}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {customizing && hiddenWidgetIds.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('dashboard.hiddenWidgetsTitle')}
          </h2>
          <div className="flex flex-wrap gap-2">
            {hiddenWidgetIds.map((wId) => {
              const def = getWidgetDefinition(wId);
              if (!def) return null;
              return (
                <Button
                  key={wId}
                  size="sm"
                  variant="secondary"
                  onClick={() => void restoreWidget(wId)}
                >
                  {t('dashboard.restoreWidget')}: {t(def.titleKey)}
                </Button>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

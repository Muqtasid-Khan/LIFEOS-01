import { useEffect, useState } from 'react';
import { Check, Plus, Target, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GOAL_HORIZONS, GOAL_STATUSES, type GoalHorizon, type GoalStatus } from '../../../shared/constants.ts';
import type { GoalItemInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { subscribeGoals, type WithId } from '../../lib/db.ts';
import { createGoal, deleteGoal, updateGoal } from '../../lib/dbCollections.ts';

export function GoalsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { appearance } = useUser();
  const { showToast } = useToast();

  const [goals, setGoals] = useState<Array<WithId<GoalItemInput>>>([]);
  const [ready, setReady] = useState(false);

  const [showDialog, setShowDialog] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal');
  const [horizon, setHorizon] = useState<GoalHorizon>('medium');
  const [targetDate, setTargetDate] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [unit, setUnit] = useState('');
  const [celebrationBanner, setCelebrationBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    return subscribeGoals(user.uid, (rows) => {
      setGoals(rows);
      setReady(true);
    });
  }, [user]);

  if (!user || !ready) return <PageSkeleton />;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tv = targetValue ? Number(targetValue) : null;
    await createGoal(user.uid, {
      title: title.trim(),
      category: category.trim() || 'Personal',
      progress: 0,
      targetDate: targetDate || null,
      status: 'active',
      horizon,
      targetValue: tv,
      currentValue: tv ? 0 : null,
      unit: unit.trim(),
      milestones: [],
      isDemo: false,
    });
    setTitle('');
    setTargetValue('');
    setUnit('');
    setShowDialog(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const triggerCelebration = (goalTitle: string) => {
    if (appearance?.celebrationsEnabled && !appearance.reducedMotion) {
      setCelebrationBanner(goalTitle);
      window.setTimeout(() => setCelebrationBanner(null), 5000);
    }
    showToast({ message: t('goalsPage.achievedToast', { title: goalTitle }), variant: 'success' });
  };

  const updateProgress = async (item: WithId<GoalItemInput>, nextProgress: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextProgress)));
    const nextStatus: GoalStatus = clamped === 100 ? 'achieved' : item.data.status;
    await updateGoal(user.uid, item.id, {
      ...item.data,
      progress: clamped,
      status: nextStatus,
    });
    if (clamped === 100 && item.data.progress < 100) {
      triggerCelebration(item.data.title);
    }
  };

  const toggleMilestone = async (item: WithId<GoalItemInput>, msId: string) => {
    const milestones = (item.data.milestones ?? []).map((m) =>
      m.id === msId ? { ...m, done: !m.done } : m
    );
    const doneCount = milestones.filter((m) => m.done).length;
    const progress = milestones.length > 0 ? Math.round((doneCount / milestones.length) * 100) : item.data.progress;
    const nextStatus: GoalStatus = progress === 100 ? 'achieved' : item.data.status;
    await updateGoal(user.uid, item.id, {
      ...item.data,
      milestones,
      progress,
      status: nextStatus,
    });
    if (progress === 100 && item.data.progress < 100) {
      triggerCelebration(item.data.title);
    }
  };

  const addMilestone = async (item: WithId<GoalItemInput>, msTitle: string) => {
    if (!msTitle.trim()) return;
    const milestones = [
      ...(item.data.milestones ?? []),
      { id: `ms_${Date.now()}`, title: msTitle.trim(), done: false },
    ];
    await updateGoal(user.uid, item.id, { ...item.data, milestones });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.goals')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('goalsPage.subtitle')}</p>
        </div>
        <Button size="sm" onClick={() => setShowDialog(true)}>
          <Plus className="h-4 w-4" />
          <span>{t('goalsPage.newGoal')}</span>
        </Button>
      </div>

      {celebrationBanner && (
        <Card variant="sand" className="border-[var(--status-success)]">
          <p className="text-sm font-semibold text-[var(--accent-text)]">
            {t('goalsPage.achievedToast', { title: celebrationBanner })}
          </p>
        </Card>
      )}

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title={t('widgets.goal_progress.empty')}
          description={t('goalsPage.emptyDesc')}
          action={
            <Button size="sm" onClick={() => setShowDialog(true)}>
              {t('goalsPage.newGoal')}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((g) => (
            <Card key={g.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {g.data.title}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {g.data.category} · {g.data.horizon ?? 'medium'} · {g.data.status}
                    {g.data.targetDate ? ` · ${g.data.targetDate}` : ''}
                    {g.data.isDemo ? ` · ${t('common.demoBadge')}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  onClick={() => void deleteGoal(user.uid, g.id)}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{t('goalsPage.progressLabel')}</span>
                  <span className="font-mono-tabular font-semibold text-[var(--accent-text)]">{g.data.progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="progress-fill h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${g.data.progress}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={g.data.progress}
                  aria-label={g.data.title}
                  onChange={(e) => void updateProgress(g, Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              {/* Milestones */}
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">{t('goalsPage.milestonesLabel')}</p>
                {(g.data.milestones ?? []).map((ms) => (
                  <button
                    key={ms.id}
                    type="button"
                    onClick={() => void toggleMilestone(g, ms.id)}
                    className="flex w-full items-center gap-2 text-start text-xs cursor-pointer py-1"
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                        ms.done
                          ? 'border-[var(--status-success)] bg-[var(--status-success)] text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {ms.done && <Check className="h-3 w-3" />}
                    </span>
                    <span className={ms.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                      {ms.title}
                    </span>
                  </button>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const inputEl = e.currentTarget.elements.namedItem('msTitle') as HTMLInputElement;
                    if (inputEl && inputEl.value.trim()) {
                      void addMilestone(g, inputEl.value);
                      inputEl.value = '';
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="msTitle"
                    type="text"
                    placeholder={t('goalsPage.addMilestonePlaceholder')}
                    className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
                  />
                  <Button type="submit" size="sm" variant="secondary">{t('common.add')}</Button>
                </form>
              </div>

              <div className="flex justify-end">
                <select
                  aria-label={t('tasksPage.statusLabel')}
                  value={g.data.status}
                  onChange={(e) =>
                    void updateGoal(user.uid, g.id, { ...g.data, status: e.target.value as GoalStatus })
                  }
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                >
                  {GOAL_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showDialog} onClose={() => setShowDialog(false)} title={t('goalsPage.newGoal')}>
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <Input label={t('tasksPage.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('tasksPage.categoryLabel')} value={category} onChange={(e) => setCategory(e.target.value)} />
            <Select label={t('goalsPage.horizonLabel')} value={horizon} onChange={(e) => setHorizon(e.target.value as GoalHorizon)}>
              {GOAL_HORIZONS.map((h) => (
                <option key={h} value={h}>{t(`extraUi.horizons.${h}`)}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input type="date" label={t('tasksPage.dueDateLabel')} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            <Input type="number" min="0" label={t('goalsPage.targetValueLabel')} value={targetValue} onChange={(e) => setTargetValue(e.target.value)} />
            <Input label={t('goalsPage.unitLabel')} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('extraUi.placeholders.goalUnit')} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowDialog(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

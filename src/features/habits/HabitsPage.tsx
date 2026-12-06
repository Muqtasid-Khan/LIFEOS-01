import { useEffect, useState } from 'react';
import { Check, Coffee, Plus, Repeat, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HABIT_FREQUENCIES, HABIT_TYPES, type HabitFrequency, type HabitType } from '../../../shared/constants.ts';
import type { HabitItemInput, HabitLogInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { subscribeHabits, type WithId } from '../../lib/db.ts';
import { createHabit, deleteHabit, saveHabitLog, subscribeHabitLogs, updateHabit } from '../../lib/dbCollections.ts';
import { computeHabitMetrics } from '../../lib/habits.ts';

export function HabitsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [habits, setHabits] = useState<Array<WithId<HabitItemInput>>>([]);
  const [logs, setLogs] = useState<Array<WithId<HabitLogInput>>>([]);
  const [ready, setReady] = useState(false);

  const [showDialog, setShowDialog] = useState(false);
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [habitType, setHabitType] = useState<HabitType>('yes_no');
  const [targetValue, setTargetValue] = useState(1);
  const [unit, setUnit] = useState('');
  const [graceDays, setGraceDays] = useState(1);
  const [restDays, setRestDays] = useState<number[]>([]);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeHabits(user.uid, (rows) => {
        setHabits(rows);
        setReady(true);
      }),
      subscribeHabitLogs(user.uid, setLogs),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  if (!user || !ready) return <PageSkeleton />;

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createHabit(user.uid, {
      title: title.trim(),
      frequency,
      graceDays,
      currentStreak: 0,
      consistency30d: 0,
      lastCompletedDate: null,
      habitType,
      targetValue: habitType === 'yes_no' ? 1 : Math.max(1, targetValue),
      unit: unit.trim(),
      restDays,
      isDemo: false,
    });
    setTitle('');
    setRestDays([]);
    setShowDialog(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleLogStatus = async (item: WithId<HabitItemInput>, status: 'done' | 'rest') => {
    const habitLogs = logs.filter((l) => l.data.habitId === item.id).map((l) => l.data);
    const updatedLog: HabitLogInput = {
      uid: user.uid,
      habitId: item.id,
      date: todayIso,
      status,
      value: status === 'done' ? item.data.targetValue ?? 1 : 0,
      note: '',
      schemaVersion: 1,
    };
    const mergedLogs = [...habitLogs.filter((l) => l.date !== todayIso), updatedLog];
    const metrics = computeHabitMetrics(item.data, mergedLogs, todayIso);

    await saveHabitLog(user.uid, item.id, todayIso, status, updatedLog.value, '');
    await updateHabit(user.uid, item.id, {
      ...item.data,
      lastCompletedDate: status === 'done' ? todayIso : item.data.lastCompletedDate,
      currentStreak: metrics.currentStreak,
      consistency30d: metrics.consistency30d,
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.habits')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('habitsPage.subtitle')}</p>
        </div>
        <Button size="sm" onClick={() => setShowDialog(true)}>
          <Plus className="h-4 w-4" />
          <span>{t('habitsPage.newHabit')}</span>
        </Button>
      </div>

      {habits.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-5 w-5" />}
          title={t('widgets.habit_checkins.empty')}
          description={t('habitsPage.emptyDesc')}
          action={
            <Button size="sm" onClick={() => setShowDialog(true)}>
              {t('habitsPage.newHabit')}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {habits.map((h) => {
            const hLogs = logs.filter((l) => l.data.habitId === h.id).map((l) => l.data);
            const metrics = computeHabitMetrics(h.data, hLogs, todayIso);
            const consistency = hLogs.length > 0 ? metrics.consistency30d : h.data.consistency30d;
            const streak = hLogs.length > 0 ? metrics.currentStreak : h.data.currentStreak;
            const doneToday = metrics.todayStatus === 'done' || h.data.lastCompletedDate === todayIso;
            const restToday = metrics.todayStatus === 'rest';

            return (
              <Card key={h.id} className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      {h.data.title}
                      {h.data.isDemo && (
                        <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">
                          · {t('common.demoBadge')}
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {h.data.frequency} · {h.data.habitType ?? 'yes_no'}
                      {h.data.graceDays > 0 ? ` · ${t('habitsPage.graceDaysBadge', { count: h.data.graceDays })}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={t('common.delete')}
                    onClick={() => void deleteHabit(user.uid, h.id)}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Forgiving Consistency Primary Metric */}
                <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">{t('habitsPage.consistencyLabel')}</p>
                      <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-[var(--accent-text)]">
                        {consistency}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">{t('habitsPage.streakLabel')}</p>
                      <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                        {streak}
                      </p>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="progress-fill h-full rounded-full bg-[var(--accent-primary)]"
                      style={{ width: `${Math.min(100, Math.max(0, consistency))}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)]">
                  {t(metrics.supportiveMessageKey)}
                </p>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={doneToday ? 'primary' : 'secondary'}
                    onClick={() => void handleLogStatus(h, 'done')}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{doneToday ? t('widgets.habit_checkins.checkedIn') : t('widgets.habit_checkins.checkIn')}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant={restToday ? 'primary' : 'ghost'}
                    onClick={() => void handleLogStatus(h, 'rest')}
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    <span>{t('habitsPage.logRestDay')}</span>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={showDialog} onClose={() => setShowDialog(false)} title={t('habitsPage.newHabit')}>
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <Input label={t('tasksPage.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('habitsPage.frequencyLabel')} value={frequency} onChange={(e) => setFrequency(e.target.value as HabitFrequency)}>
              {HABIT_FREQUENCIES.map((f) => (
                <option key={f} value={f}>{t(`homePage.freq.${f}`)}</option>
              ))}
            </Select>
            <Select label={t('notesPage.typeLabel')} value={habitType} onChange={(e) => setHabitType(e.target.value as HabitType)}>
              {HABIT_TYPES.map((ht) => (
                <option key={ht} value={ht}>{t(`extraUi.habitTypes.${ht}`)}</option>
              ))}
            </Select>
          </div>
          {habitType !== 'yes_no' && (
            <div className="grid grid-cols-2 gap-3">
              <Input type="number" min={1} label={t('goalsPage.targetValueLabel')} value={String(targetValue)} onChange={(e) => setTargetValue(Number(e.target.value) || 1)} />
              <Input label={t('goalsPage.unitLabel')} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('extraUi.placeholders.habitUnit')} />
            </div>
          )}
          <Input
            type="number"
            min={0}
            max={3}
            label={t('habitsPage.graceDaysLabel')}
            value={String(graceDays)}
            onChange={(e) => setGraceDays(Math.max(0, Math.min(3, Number(e.target.value) || 0)))}
          />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">{t('habitsPage.restDaysLabel')}</span>
            <div className="flex flex-wrap gap-1.5">
              {weekdayLabels.map((lbl, dow) => {
                const active = restDays.includes(dow);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setRestDays((prev) =>
                        prev.includes(dow) ? prev.filter((x) => x !== dow) : [...prev, dow]
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                      active ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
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

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Printer, Sparkles, Table } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type {
  AttendanceLogInput,
  FinanceTransactionInput,
  HabitItemInput,
  StudySessionInput,
  TaskItemInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { subscribeHabits, subscribeTasks, type WithId } from '../../lib/db.ts';
import {
  subscribeAttendanceLogs,
  subscribeFinanceTransactions,
  subscribeStudySessions,
} from '../../lib/dbCollections.ts';
import { summarizeTransactionsByCurrency } from '../../lib/financeCalc.ts';
import { formatCurrencyMinor, formatNumber } from '../../lib/formatting.ts';

export function ReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, modulesSettings, aiSettings, assistantConfigured } = useUser();

  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 3650>(30);
  const [tableView, setTableView] = useState(false);

  const [tasks, setTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [habits, setHabits] = useState<Array<WithId<HabitItemInput>>>([]);
  const [studySessions, setStudySessions] = useState<Array<WithId<StudySessionInput>>>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<Array<WithId<AttendanceLogInput>>>([]);
  const [transactions, setTransactions] = useState<Array<WithId<FinanceTransactionInput>>>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeTasks(user.uid, (rows) => {
        setTasks(rows);
        setReady(true);
      }),
      subscribeHabits(user.uid, setHabits),
      subscribeStudySessions(user.uid, setStudySessions),
      subscribeAttendanceLogs(user.uid, setAttendanceLogs),
      subscribeFinanceTransactions(user.uid, setTransactions),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const cutoffIso = useMemo(() => {
    if (rangeDays >= 3650) return '1970-01-01';
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - rangeDays);
    return d.toISOString().slice(0, 10);
  }, [rangeDays]);

  const filteredTasks = useMemo(
    () => tasks.filter((x) => !x.data.dueDate || x.data.dueDate >= cutoffIso),
    [tasks, cutoffIso]
  );

  const tasksByCategory = useMemo(() => {
    const map = new Map<string, { category: string; completed: number; open: number }>();
    for (const item of filteredTasks) {
      const cat = item.data.category || t('extraUi.personalLabel');
      const entry = map.get(cat) ?? { category: cat, completed: 0, open: 0 };
      if (item.data.status === 'done') entry.completed += 1;
      else if (item.data.status !== 'cancelled') entry.open += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values());
  }, [filteredTasks, t]);

  const studyMinutesTotal = useMemo(
    () =>
      studySessions
        .filter((s) => s.data.dateIso >= cutoffIso)
        .reduce((acc, s) => acc + s.data.durationMinutes, 0),
    [studySessions, cutoffIso]
  );

  const financeSummaries = useMemo(() => {
    const inRange = transactions
      .map((x) => x.data)
      .filter((tx) => tx.dateIso >= cutoffIso);
    return summarizeTransactionsByCurrency(inRange);
  }, [transactions, cutoffIso]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const doneCount = filteredTasks.filter((x) => x.data.status === 'done').length;
  const totalCount = filteredTasks.filter((x) => x.data.status !== 'cancelled').length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const avgHabitConsistency =
    habits.length > 0
      ? Math.round(habits.reduce((acc, h) => acc + h.data.consistency30d, 0) / habits.length)
      : 0;

  const attendanceActive = attendanceLogs.filter((a) => a.data.date >= cutoffIso && a.data.status !== 'cancelled');
  const attendancePresent = attendanceActive.filter((a) => a.data.status === 'present' || a.data.status === 'late').length;
  const attendancePct = attendanceActive.length > 0 ? Math.round((attendancePresent / attendanceActive.length) * 100) : null;

  const downloadSummaryCsv = () => {
    const lines = [
      'metric,value',
      `tasks_total,${totalCount}`,
      `tasks_completed,${doneCount}`,
      `tasks_completion_pct,${completionPct}`,
      `habits_count,${habits.length}`,
      `habits_avg_30d_consistency,${avgHabitConsistency}`,
      `study_focus_minutes,${studyMinutesTotal}`,
      ...tasksByCategory.map((c) => `category_${c.category}_completed,${c.completed}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('nav.reports')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('modules.reports.description')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button size="sm" variant="secondary" onClick={() => setTableView((v) => !v)}>
            {tableView ? <BarChart3 className="h-3.5 w-3.5" /> : <Table className="h-3.5 w-3.5" />}
            <span>{tableView ? t('reportsPage.chartView') : t('reportsPage.tableView')}</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={downloadSummaryCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>{t('reportsPage.exportCsv')}</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            <span>{t('reportsPage.print')}</span>
          </Button>
          {assistantConfigured && aiSettings?.enabled && (
            <Button
              size="sm"
              variant="primary"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('lifeos-open-assistant', { detail: { action: 'weekly_review' } }))
              }
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t('reportsPage.summarizeWeek')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Date Range */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 w-fit print:hidden">
        {(
          [
            { days: 7, label: t('reportsPage.range7d') },
            { days: 30, label: t('reportsPage.range30d') },
            { days: 90, label: t('reportsPage.range90d') },
            { days: 3650, label: t('reportsPage.rangeAll') },
          ] as const
        ).map((r) => (
          <button
            key={r.days}
            type="button"
            onClick={() => setRangeDays(r.days)}
            className={`min-h-8 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
              rangeDays === r.days
                ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Real Computed Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t('reportsPage.tasksCompleted')}</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
            {formatNumber(doneCount, profile.locale, profile.numeralSystem)} /{' '}
            {formatNumber(totalCount, profile.locale, profile.numeralSystem)}
          </p>
        </Card>
        <Card variant="sand" className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">{t('reportsPage.completionRate')}</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
            {totalCount > 0 ? `${completionPct}%` : '—'}
          </p>
        </Card>
        <Card className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t('reportsPage.habitConsistency')}</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
            {habits.length > 0 ? `${avgHabitConsistency}%` : '—'}
          </p>
        </Card>
        <Card className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t('reportsPage.studyFocusMinutes')}</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
            {studyMinutesTotal > 0 ? formatNumber(studyMinutesTotal, profile.locale, profile.numeralSystem) : '—'}
          </p>
        </Card>
      </div>

      {/* Tasks by Category Chart or Accessible Table */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-semibold">{t('reportsPage.tasksByCategory')}</h2>
        {tasksByCategory.length === 0 ? (
          <EmptyState title={t('widgets.weekly_progress.empty')} description={t('modules.reports.description')} />
        ) : tableView ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-2 text-start">{t('tasksPage.categoryLabel')}</th>
                  <th className="py-2 text-end">{t('reportsPage.completedCol')}</th>
                  <th className="py-2 text-end">{t('reportsPage.openCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {tasksByCategory.map((row) => (
                  <tr key={row.category}>
                    <td className="py-2 font-medium">{row.category}</td>
                    <td className="py-2 text-end font-mono-tabular">{row.completed}</td>
                    <td className="py-2 text-end font-mono-tabular">{row.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tasksByCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="category" stroke="var(--text-muted)" fontSize={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} allowDecimals={false} />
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
                <Bar dataKey="completed" fill="var(--accent-primary)" name={t('reportsPage.completedCol')} radius={[6, 6, 0, 0]} />
                <Bar dataKey="open" fill="var(--brand-sand)" name={t('reportsPage.openCol')} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Finance Summary (only shown if finance enabled & entries exist) */}
      {modulesSettings?.enabledModules.includes('finance') && financeSummaries.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-display text-base font-semibold">{t('reportsPage.financeSummary')}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {financeSummaries.map((s) => (
              <div key={s.currency} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-1 text-sm">
                <p className="font-semibold">{s.currency}</p>
                <p className="font-mono-tabular text-xs text-[var(--status-success)]">
                  {t('financePage.income')}: {formatCurrencyMinor(s.incomeMinor, s.currency, profile.locale, profile.numeralSystem)}
                </p>
                <p className="font-mono-tabular text-xs text-[var(--status-danger)]">
                  {t('financePage.expense')}: {formatCurrencyMinor(s.expenseMinor, s.currency, profile.locale, profile.numeralSystem)}
                </p>
                <p className="font-mono-tabular text-xs font-semibold">
                  {t('financePage.net')}: {formatCurrencyMinor(s.netMinor, s.currency, profile.locale, profile.numeralSystem)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Deterministic Plain-Language Insights */}
      <Card className="space-y-2">
        <h2 className="font-display text-base font-semibold">{t('reportsPage.insightsTitle')}</h2>
        {totalCount === 0 && habits.length === 0 && studyMinutesTotal === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t('widgets.weekly_progress.empty')}</p>
        ) : (
          <ul className="list-disc ps-5 space-y-1 text-sm text-[var(--text-secondary)]">
            {totalCount > 0 && (
              <li>{t('reportsPage.insightTasks', { done: doneCount, total: totalCount, pct: completionPct })}</li>
            )}
            {habits.length > 0 && (
              <li>{t('reportsPage.insightHabits', { pct: avgHabitConsistency })}</li>
            )}
            {studyMinutesTotal > 0 && (
              <li>{t('reportsPage.insightStudy', { minutes: studyMinutesTotal })}</li>
            )}
            {attendancePct !== null && (
              <li>{t('reportsPage.insightAttendance', { pct: attendancePct })}</li>
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}

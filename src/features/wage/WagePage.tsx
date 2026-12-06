import { useEffect, useMemo, useState } from 'react';
import { Check, Hammer, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WageJobInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import {
  createWageJob,
  markWageJobPaid,
  subscribeWageJobs,
  type WithId,
} from '../../lib/db.ts';
import { deleteWageJob } from '../../lib/dbCollections.ts';
import { formatCurrencyMinor, formatNumber } from '../../lib/formatting.ts';

export function WagePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile } = useUser();
  const { showToast } = useToast();

  const [jobs, setJobs] = useState<Array<WithId<WageJobInput>>>([]);
  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending'>('all');

  const [clientNote, setClientNote] = useState('');
  const [amountMajor, setAmountMajor] = useState('');
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    return subscribeWageJobs(user.uid, (rows) => {
      setJobs(rows);
      setReady(true);
    });
  }, [user]);

  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, { receivedMinor: number; pendingMinor: number; workedDays: number }>();
    for (const j of jobs) {
      const curr = j.data.currency;
      const entry = map.get(curr) ?? { receivedMinor: 0, pendingMinor: 0, workedDays: 0 };
      entry.receivedMinor += j.data.amountReceivedMinor;
      entry.pendingMinor += Math.max(0, j.data.amountAgreedMinor - j.data.amountReceivedMinor);
      if (j.data.attendanceStatus === 'worked') entry.workedDays += 1;
      map.set(curr, entry);
    }
    return Array.from(map.entries());
  }, [jobs]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const filteredJobs = filter === 'pending' ? jobs.filter((j) => j.data.paymentStatus !== 'paid') : jobs;

  const logEntry = async (status: 'worked' | 'rest') => {
    setBusy(true);
    try {
      const agreedMinor = status === 'rest' ? 0 : Math.max(0, Math.round((Number(amountMajor) || 0) * 100));
      await createWageJob(user.uid, {
        date: workDate,
        clientOrNote:
          clientNote.trim() ||
          (status === 'rest' ? t('widgets.wage_quick_panel.restBtn') : t('widgets.wage_quick_panel.workedBtn')),
        attendanceStatus: status,
        amountAgreedMinor: agreedMinor,
        amountReceivedMinor: 0,
        currency: profile.currency,
        paymentStatus: agreedMinor === 0 ? 'paid' : 'pending',
        isDemo: false,
      });
      setClientNote('');
      setAmountMajor('');
      showToast({ message: t('common.saved'), variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.wage')}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('modules.wage.description')}</p>
      </div>

      {/* Large-Button Simple Tap Entry */}
      <Card className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            size="lg"
            variant="primary"
            className="min-h-14 text-base"
            disabled={busy}
            onClick={() => void logEntry('worked')}
          >
            <Hammer className="h-5 w-5" />
            <span>{t('widgets.wage_quick_panel.workedBtn')}</span>
          </Button>
          <Button
            size="lg"
            variant="secondary"
            className="min-h-14 text-base"
            disabled={busy}
            onClick={() => void logEntry('rest')}
          >
            <span>{t('widgets.wage_quick_panel.restBtn')}</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Input
              label={t('widgets.wage_quick_panel.clientPlaceholder')}
              value={clientNote}
              onChange={(e) => setClientNote(e.target.value)}
              placeholder={t('widgets.wage_quick_panel.clientPlaceholder')}
            />
          </div>
          <Input
            type="number"
            min="0"
            label={`${t('widgets.wage_quick_panel.agreedPlaceholder')} (${profile.currency})`}
            value={amountMajor}
            onChange={(e) => setAmountMajor(e.target.value)}
            placeholder="0"
          />
          <Input
            type="date"
            label={t('wagePage.dateLabel')}
            value={workDate}
            onChange={(e) => setWorkDate(e.target.value)}
          />
        </div>
      </Card>

      {/* Currency-Separated Totals */}
      {totalsByCurrency.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {totalsByCurrency.map(([curr, sum]) => (
            <Card key={curr} variant="sand" className="space-y-2 sm:col-span-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">{t('wagePage.workedDaysCount')}</p>
                  <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
                    {formatNumber(sum.workedDays, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">{t('widgets.wage_quick_panel.totalEarned')}</p>
                  <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-[var(--status-success)]">
                    {formatCurrencyMinor(sum.receivedMinor, curr, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">{t('widgets.wage_quick_panel.totalPending')}</p>
                  <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-[var(--status-warning)]">
                    {formatCurrencyMinor(sum.pendingMinor, curr, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Filter & History */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-9 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
              filter === 'all' ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {t('wagePage.filterAll')}
          </button>
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`min-h-9 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
              filter === 'pending' ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {t('wagePage.filterPending')}
          </button>
        </div>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void logEntry('worked')}>
          <Plus className="h-3.5 w-3.5" />
          <span>{t('widgets.wage_quick_panel.logJob')}</span>
        </Button>
      </div>

      {filteredJobs.length === 0 ? (
        <EmptyState title={t('widgets.wage_quick_panel.empty')} description={t('modules.wage.description')} />
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => {
            const owedMinor = Math.max(0, job.data.amountAgreedMinor - job.data.amountReceivedMinor);
            return (
              <Card key={job.id} className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-base font-semibold text-[var(--text-primary)]">
                    {job.data.clientOrNote}
                    {job.data.isDemo && (
                      <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">· {t('common.demoBadge')}</span>
                    )}
                  </p>
                  <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                    {job.data.date} · {job.data.attendanceStatus} ·{' '}
                    {formatCurrencyMinor(
                      job.data.amountAgreedMinor,
                      job.data.currency,
                      profile.locale,
                      profile.numeralSystem
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {owedMinor > 0 ? (
                    <Button
                      size="md"
                      variant="primary"
                      onClick={() => void markWageJobPaid(user.uid, job.id, job.data)}
                    >
                      <Check className="h-4 w-4" />
                      <span>{t('widgets.wage_quick_panel.markPaid')}</span>
                    </Button>
                  ) : (
                    <span className="text-xs font-semibold text-[var(--status-success)]">
                      {t('wagePage.paidBadge')}
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('common.delete')}
                    onClick={() => void deleteWageJob(user.uid, job.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NOTIFICATION_KINDS, type NotificationKind } from '../../../shared/constants.ts';
import type { NotificationItemInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import {
  createNotification,
  deleteNotification,
  subscribeNotifications,
  updateNotification,
} from '../../lib/dbCollections.ts';
import type { WithId } from '../../lib/db.ts';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notifications: notifSettings } = useUser();
  const { showToast } = useToast();

  const [items, setItems] = useState<Array<WithId<NotificationItemInput>>>([]);
  const [ready, setReady] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 3_600_000);
    return d.toISOString().slice(0, 16);
  });
  const [kind, setKind] = useState<NotificationKind>('system');

  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.uid, (rows) => {
      setItems(rows.sort((a, b) => b.data.scheduledAtIso.localeCompare(a.data.scheduledAtIso)));
      setReady(true);
    });
  }, [user]);

  if (!user || !ready) return <PageSkeleton />;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createNotification(user.uid, {
      title: title.trim(),
      body: body.trim(),
      scheduledAtIso: scheduledAt,
      delivered: false,
      acknowledged: false,
      kind,
      linkRoute: '/app',
    });
    setTitle('');
    setBody('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const unreadCount = items.filter((i) => !i.data.acknowledged).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('modules.notifications.name')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t('notificationsPage.subtitle', { count: unreadCount })}
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void Promise.all(
                items
                  .filter((i) => !i.data.acknowledged)
                  .map((i) => updateNotification(user.uid, i.id, { ...i.data, acknowledged: true, delivered: true }))
              )
            }
          >
            <Check className="h-4 w-4" />
            <span>{t('notificationsPage.markAllRead')}</span>
          </Button>
        )}
      </div>

      {/* Quiet Hours & Browser delivery honesty card */}
      <Card variant="subtle" className="space-y-2 text-xs text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">{t('notificationsPage.deliveryInfoTitle')}</p>
        <p>{t('notificationsPage.deliveryInfoDesc')}</p>
        {notifSettings && (
          <p className="font-mono-tabular">
            {t('onboarding.steps.notifications.quietHours')}: {notifSettings.quietHoursStart} – {notifSettings.quietHoursEnd}
          </p>
        )}
      </Card>

      {/* Add reminder */}
      <Card>
        <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
          <div className="sm:col-span-2">
            <Input
              label={t('notificationsPage.reminderTitle')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <Input
            type="datetime-local"
            label={t('notificationsPage.whenLabel')}
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            required
          />
          <Select label={t('notificationsPage.kindLabel')} value={kind} onChange={(e) => setKind(e.target.value as NotificationKind)}>
            {NOTIFICATION_KINDS.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </Select>
          <div className="sm:col-span-3">
            <Input
              label={t('tasksPage.notesLabel')}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <Button type="submit">
            <Plus className="h-4 w-4" />
            <span>{t('notificationsPage.addReminder')}</span>
          </Button>
        </form>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title={t('notificationsPage.emptyTitle')}
          description={t('notificationsPage.emptyDesc')}
        />
      ) : (
        <Card className="divide-y divide-[var(--border-hairline)]">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className={`text-sm font-semibold ${item.data.acknowledged ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>
                  {item.data.title}
                </p>
                {item.data.body && <p className="text-xs text-[var(--text-secondary)]">{item.data.body}</p>}
                <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                  {item.data.kind} · {item.data.scheduledAtIso.replace('T', ' ')}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {!item.data.acknowledged && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void updateNotification(user.uid, item.id, { ...item.data, acknowledged: true, delivered: true })
                    }
                  >
                    {t('notificationsPage.acknowledge')}
                  </Button>
                )}
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  onClick={() => void deleteNotification(user.uid, item.id)}
                  className="p-2 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

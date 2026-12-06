import { useEffect } from 'react';
import { useAuth } from '../app/AuthContext.tsx';
import { useUser } from '../app/UserContext.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { subscribeNotifications, updateNotification } from './dbCollections.ts';

function isWithinQuietHours(nowHhmm: string, start: string, end: string): boolean {
  if (start === end) return false;
  if (start < end) return nowHhmm >= start && nowHhmm <= end;
  // Crosses midnight e.g. 22:00 to 07:00
  return nowHhmm >= start || nowHhmm <= end;
}

export function useNotificationScheduler() {
  const { user } = useAuth();
  const { notifications: notifSettings } = useUser();
  const { showToast } = useToast();

  useEffect(() => {
    if (!user || !notifSettings?.inAppEnabled) return;

    let latestItems: Awaited<Parameters<Parameters<typeof subscribeNotifications>[1]>[0]> = [];
    const unsub = subscribeNotifications(user.uid, (rows) => {
      latestItems = rows;
    });

    const interval = window.setInterval(() => {
      const now = new Date();
      const nowIso = now.toISOString().slice(0, 16);
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (isWithinQuietHours(hhmm, notifSettings.quietHoursStart, notifSettings.quietHoursEnd)) {
        return;
      }

      for (const item of latestItems) {
        if (!item.data.delivered && !item.data.acknowledged && item.data.scheduledAtIso <= nowIso) {
          showToast({ message: item.data.title, variant: 'info' });
          if (
            notifSettings.browserNotificationsEnabled &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(item.data.title, { body: item.data.body || undefined });
            } catch {
              // ignore browser notification error
            }
          }
          void updateNotification(user.uid, item.id, { ...item.data, delivered: true });
        }
      }
    }, 30_000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, [user, notifSettings, showToast]);
}

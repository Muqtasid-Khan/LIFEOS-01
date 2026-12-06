import { RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PWAUpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW() {
      // Registration succeeded silently
    },
    onRegisterError() {
      // Offline / restricted context fallback — app still works normally
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-modal-enter fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-4 z-50 max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
      style={{ boxShadow: 'var(--shadow-elevated)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-primary)]">{t('pwa.updateAvailable')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-on-primary)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('pwa.updateRefresh')}</span>
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="min-h-8 rounded-lg px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {t('pwa.dismiss')}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label={t('common.close')}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { LioRobotAvatar, type LioAvatarState } from './LioRobotAvatar.tsx';

const LazyLioCompanionPanel = lazy(() =>
  import('./LioCompanionPanel.tsx').then((m) => ({ default: m.LioCompanionPanel }))
);

export function LioFloatingHost() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { isOnline, assistantStatus } = useUser();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [hasLoadedPanel, setHasLoadedPanel] = useState(false);
  const [childModeActive, setChildModeActive] = useState(false);
  const [panelAvatarState, setPanelAvatarState] = useState<LioAvatarState>('idle');

  // Detect supervised Child Mode overlay so LIO stays hidden/disabled inside Child Mode
  useEffect(() => {
    const checkChildMode = () => {
      setChildModeActive(Boolean(document.querySelector('[data-child-mode="true"]')));
    };
    checkChildMode();
    const observer = new MutationObserver(checkChildMode);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (childModeActive && open) {
      setOpen(false);
    }
  }, [childModeActive, open]);

  if (childModeActive) {
    return null;
  }

  const isOffline =
    !isOnline ||
    (Boolean(user) &&
      (assistantStatus === 'not_configured' || assistantStatus === 'server_unavailable'));
  const launcherState: LioAvatarState = open
    ? panelAvatarState
    : isOffline
      ? 'offline'
      : 'idle';

  const positionClass = location.pathname.startsWith('/app')
    ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6'
    : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-6';

  return (
    <>
      {hasLoadedPanel && (
        <Suspense fallback={null}>
          <LazyLioCompanionPanel
            open={open}
            onClose={() => setOpen(false)}
            onStateChange={setPanelAvatarState}
          />
        </Suspense>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => {
            setHasLoadedPanel(true);
            setOpen(true);
          }}
          aria-label={t('lio.openButton')}
          title={t('lio.fullName')}
          className={`fixed end-4 md:end-6 ${positionClass} z-40 group inline-flex h-14 w-14 items-center justify-center rounded-full border border-[#D8C5A5]/65 bg-[#183D32] text-[#F5F1E8] shadow-[var(--shadow-elevated)] hover:scale-[1.04] hover:border-[#D8C5A5] active:scale-[0.98] transition-transform cursor-pointer`}
        >
          <LioRobotAvatar state={launcherState} size="launcher" />
          <span
            aria-hidden="true"
            className={`absolute top-1 end-1 h-2.5 w-2.5 rounded-full border border-[#0F2820] ${
              isOffline ? 'bg-[#8E968E]' : 'bg-[#86D3A5]'
            }`}
          />
        </button>
      )}
    </>
  );
}

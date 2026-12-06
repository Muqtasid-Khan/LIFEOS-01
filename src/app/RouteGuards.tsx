import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { PageSkeleton } from '../components/ui/Skeleton.tsx';
import { useAuth } from './AuthContext.tsx';
import { useUser } from './UserContext.tsx';

function WorkspaceErrorFallback({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  const { signOutUser } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
      <Card className="w-full max-w-md space-y-4">
        <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
          {t('pages.errorTitle')}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('pages.errorDesc')}</p>
        <p className="rounded-lg bg-[var(--bg-subtle)] p-3 font-mono-tabular text-xs text-[var(--text-secondary)] break-words">
          {message}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={onRetry}>
            {t('common.retry')}
          </Button>
          <Button variant="secondary" onClick={() => void signOutUser()}>
            {t('common.signOut')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: userLoading, error, retryInit } = useUser();
  const location = useLocation();

  if (authLoading || (user && userLoading)) {
    return <PageSkeleton />;
  }

  if (!user) {
    return <Navigate to="/auth/signin" state={{ from: location.pathname }} replace />;
  }

  if (error) {
    return <WorkspaceErrorFallback message={error} onRetry={retryInit} />;
  }

  if (profile && !profile.onboardingCompleted && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

export function RequireOnboarding({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: userLoading, error, retryInit } = useUser();

  if (authLoading || (user && userLoading)) {
    return <PageSkeleton />;
  }

  if (!user) {
    return <Navigate to="/auth/signin" replace />;
  }

  if (error) {
    return <WorkspaceErrorFallback message={error} onRetry={retryInit} />;
  }

  if (profile?.onboardingCompleted) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: userLoading } = useUser();

  if (authLoading || (user && userLoading)) {
    return <PageSkeleton />;
  }

  if (user) {
    return <Navigate to={profile?.onboardingCompleted ? '/app' : '/onboarding'} replace />;
  }

  return <>{children}</>;
}

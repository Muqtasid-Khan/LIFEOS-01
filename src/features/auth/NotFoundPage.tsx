import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../app/AuthContext.tsx';
import { BrandMark } from '../../components/ui/BrandMark.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

export function NotFoundPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
      <Card padding="lg" className="animate-page-enter w-full max-w-md space-y-5 text-start">
        <div className="flex items-center justify-between">
          <BrandMark className="h-8 w-8" />
          <p className="font-mono-tabular text-xs font-semibold tracking-widest text-[var(--text-muted)]">
            404
          </p>
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            {t('pages.notFoundTitle')}
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t('pages.notFoundDesc')}</p>
        </div>
        <Link to={user ? '/app' : '/'} className="inline-block pt-1">
          <Button variant="primary">{user ? t('pages.backToDashboard') : t('brand.name')}</Button>
        </Link>
      </Card>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../app/AuthContext.tsx';
import { BrandMark } from '../../components/ui/BrandMark.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { LanguageSelector } from '../../components/LanguageSelector.tsx';

export function PrivacyPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="mx-auto w-full max-w-3xl px-6 pt-8">
        <div className="flex items-center justify-between gap-4">
          <Link to={user ? '/app' : '/'}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span>{user ? t('pages.backToDashboard') : t('brand.name')}</span>
            </Button>
          </Link>
          <div className="flex items-center gap-2.5">
            <LanguageSelector variant="popover" compact placement="bottom" align="end" />
            <BrandMark className="h-7 w-7" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8 animate-page-enter">
        <div className="space-y-2 border-b border-[var(--border-hairline)] pb-5">
          <div className="flex items-center gap-2 text-[var(--accent-text)]">
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-[0.14em]">{t('nav.privacy')}</span>
          </div>
          <h1 className="font-display text-3xl font-semibold">{t('settings.privacy.title')}</h1>
        </div>

        <Card padding="lg" className="space-y-5">
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold">{t('settings.privacy.storedTitle')}</h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('settings.privacy.storedDesc')}
            </p>
          </section>
          <div className="h-px bg-[var(--border-hairline)]" />
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold">{t('settings.privacy.isolationTitle')}</h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('settings.privacy.isolationDesc')}
            </p>
          </section>
          <div className="h-px bg-[var(--border-hairline)]" />
          <div className="rounded-xl bg-[var(--sand-soft)]/70 p-4 space-y-1">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('settings.privacy.noBankNotice')}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('settings.privacy.exportComingSoon')}
            </p>
          </div>
        </Card>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-3xl flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-6 py-5 text-xs text-[var(--text-secondary)]">
          <span>{t('landing.footerCopyright')}</span>
          <span>{t('landing.footerAttribution')}</span>
        </div>
      </footer>
    </div>
  );
}

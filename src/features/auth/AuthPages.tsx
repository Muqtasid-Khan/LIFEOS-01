import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../app/AuthContext.tsx';
import { LanguageSelector } from '../../components/LanguageSelector.tsx';
import { BrandMark } from '../../components/ui/BrandMark.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Input } from '../../components/ui/FormControls.tsx';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Architectural Forest Green Visual Story Panel */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[46%] shrink-0 flex-col justify-between surface-forest-editorial border-e border-[#254d3f] p-10">
        <Link to="/" className="flex items-center gap-3 w-fit">
          <BrandMark className="h-9 w-9" variant="ivory" />
          <span className="font-display text-xl font-semibold tracking-tight text-[#f5f1e8]">
            {t('brand.name')}
          </span>
        </Link>

        <div className="space-y-6 my-auto py-8">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c6a76c]">
              {t('brand.tagline')}
            </p>
            <h2 className="font-display text-3xl font-semibold leading-snug text-[#f5f1e8]">
              {t('landing.heroHeadline')}
            </h2>
          </div>

          <div
            className="overflow-hidden rounded-2xl border border-[#f5f1e8]/15"
            style={{
              background: 'linear-gradient(155deg, #214e3e 0%, #0f2820 100%)',
            }}
          >
            <img
              src="/src/assets/images/hero_botanical_atelier_1796460695417.jpg"
              alt={t('landing.heroHeadline')}
              referrerPolicy="no-referrer"
              className="h-56 w-full object-cover"
            />
          </div>
        </div>

        <p className="border-t border-[#f5f1e8]/14 pt-4 text-xs text-[#d8c5a5]">
          {t('landing.privacyCalloutTitle')}
        </p>
      </aside>

      {/* Form Workspace */}
      <div className="flex flex-1 flex-col justify-between px-4 py-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-md items-center justify-between">
          <Link to="/" className="flex items-center gap-2 lg:hidden">
            <BrandMark className="h-7 w-7" />
            <span className="font-display text-lg font-semibold text-[var(--text-primary)]">
              {t('brand.name')}
            </span>
          </Link>
          <div className="ms-auto">
            <LanguageSelector variant="popover" placement="bottom" align="end" />
          </div>
        </div>

        <main className="mx-auto my-8 w-full max-w-md animate-page-enter">
          <Card padding="lg" className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{title}</h1>
              <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
            </div>
            {children}
          </Card>
        </main>

        <footer className="mx-auto w-full max-w-md text-center text-xs text-[var(--text-muted)]">
          <Link to="/privacy" className="hover:text-[var(--text-primary)] hover:underline">
            {t('nav.privacy')}
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function SignInPage() {
  const { t } = useTranslation();
  const { signInWithGoogle, signInWithEmail, mapAuthError, redirectError, clearRedirectError } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  const schema = z.object({
    email: z.string().email(t('auth.errors.invalidEmail')),
    password: z.string().min(8, t('auth.errors.passwordMin')),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setServerError(null);
    clearRedirectError();
    try {
      await signInWithEmail(values.email, values.password);
    } catch (err) {
      setServerError(mapAuthError(err));
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    clearRedirectError();
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(mapAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const displayError = serverError ?? redirectError;

  return (
    <AuthShell title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')}>
      {displayError && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--status-danger)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
        >
          {displayError}
        </div>
      )}

      <Button
        variant="secondary"
        size="lg"
        className="w-full"
        disabled={googleBusy}
        onClick={() => void handleGoogle()}
      >
        {t('auth.continueWithGoogle')}
      </Button>

      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
        <span>{t('auth.orDivider')}</span>
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label={t('auth.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label={t('auth.passwordLabel')}
          type="password"
          autoComplete="current-password"
          placeholder={t('auth.passwordPlaceholder')}
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex justify-end">
          <Link to="/auth/reset" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
            {t('auth.forgotPassword')}
          </Link>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('common.loading') : t('auth.signInButton')}
        </Button>
      </form>

      <p className="text-center text-xs text-[var(--text-secondary)]">
        {t('auth.noAccount')}{' '}
        <Link to="/auth/register" className="font-semibold text-[var(--accent-text)] hover:underline">
          {t('auth.createAccountLink')}
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
  const { signInWithGoogle, registerWithEmail, mapAuthError, redirectError, clearRedirectError } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  const schema = z.object({
    name: z.string().trim().min(1, t('auth.errors.nameRequired')).max(100),
    email: z.string().email(t('auth.errors.invalidEmail')),
    password: z.string().min(8, t('auth.errors.passwordMin')),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setServerError(null);
    clearRedirectError();
    try {
      await registerWithEmail(values.name, values.email, values.password);
    } catch (err) {
      setServerError(mapAuthError(err));
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    clearRedirectError();
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(mapAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const displayError = serverError ?? redirectError;

  return (
    <AuthShell title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
      {displayError && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--status-danger)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
        >
          {displayError}
        </div>
      )}

      <Button
        variant="secondary"
        size="lg"
        className="w-full"
        disabled={googleBusy}
        onClick={() => void handleGoogle()}
      >
        {t('auth.continueWithGoogle')}
      </Button>

      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
        <span>{t('auth.orDivider')}</span>
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label={t('auth.nameLabel')}
          type="text"
          autoComplete="name"
          placeholder={t('auth.namePlaceholder')}
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label={t('auth.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label={t('auth.passwordLabel')}
          type="password"
          autoComplete="new-password"
          placeholder={t('auth.passwordPlaceholder')}
          error={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('common.loading') : t('auth.registerButton')}
        </Button>
      </form>

      <p className="text-center text-xs text-[var(--text-secondary)]">
        {t('auth.haveAccount')}{' '}
        <Link to="/auth/signin" className="font-semibold text-[var(--accent-text)] hover:underline">
          {t('auth.signInLink')}
        </Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const { sendResetEmail, mapAuthError } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const schema = z.object({
    email: z.string().email(t('auth.errors.invalidEmail')),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setServerError(null);
    try {
      await sendResetEmail(values.email);
      setSent(true);
    } catch (err) {
      setServerError(mapAuthError(err));
    }
  };

  return (
    <AuthShell title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')}>
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--status-danger)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
        >
          {serverError}
        </div>
      )}

      {sent ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-soft)] p-3.5 text-sm text-[var(--text-primary)]">
            {t('auth.resetSent')}
          </p>
          <Link to="/auth/signin" className="block">
            <Button variant="secondary" className="w-full">
              {t('auth.backToSignIn')}
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label={t('auth.emailLabel')}
            type="email"
            autoComplete="email"
            placeholder={t('auth.emailPlaceholder')}
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t('common.loading') : t('auth.sendResetButton')}
          </Button>
          <Link to="/auth/signin" className="block text-center text-xs font-medium text-[var(--text-secondary)] hover:underline">
            {t('auth.backToSignIn')}
          </Link>
        </form>
      )}
    </AuthShell>
  );
}

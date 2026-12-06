import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Compass, Globe, Lock, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RoleId } from '../../../shared/constants.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { LanguageSelector } from '../../components/LanguageSelector.tsx';
import { BrandMark } from '../../components/ui/BrandMark.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { getRecommendedModulesForRoles, ROLE_CATALOG } from '../../modules/presets.ts';
import { MODULE_REGISTRY } from '../../modules/registry.ts';

export function LandingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const showcaseRoles = ROLE_CATALOG.slice(0, 8);
  const [selectedRoleId, setSelectedRoleId] = useState<RoleId>(showcaseRoles[0].id);

  const activeRole =
    showcaseRoles.find((r) => r.id === selectedRoleId) ?? showcaseRoles[0];
  const recommendedIds = getRecommendedModulesForRoles([activeRole.id], [], true);
  const recommendedModules = MODULE_REGISTRY.filter((m) =>
    recommendedIds.includes(m.id)
  ).slice(0, 6);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Strict 3-zone Editorial Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-3.5">
          <Link
            to="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <BrandMark className="h-8 w-8 transition-transform duration-200 group-hover:scale-[1.03]" />
            <span className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {t('brand.name')}
            </span>
          </Link>

          <nav
            aria-label={t('extraUi.primaryNavLabel')}
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
          >
            <a
              href="#capabilities"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.topFeatures')}
            </a>
            <a
              href="#roles"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.topRoles')}
            </a>
            <a
              href="#about"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.topAbout')}
            </a>
            <Link
              to="/privacy"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing.topPrivacy')}
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSelector variant="popover" compact placement="bottom" align="end" />
            <Link to={user ? '/app' : '/auth/signin'}>
              <Button size="sm" variant="primary">
                {user ? t('nav.overview') : t('landing.topSignIn')}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Cinematic Split-Hero */}
        <section
          aria-labelledby="hero-heading"
          className="mx-auto max-w-6xl px-6 pt-12 pb-16 md:pt-20 md:pb-24"
        >
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6 animate-subtle-reveal">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                {t('brand.name')} · {t('brand.tagline')}
              </p>

              <h1
                id="hero-heading"
                className="font-display text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.45rem] leading-[1.07]"
              >
                {t('landing.heroHeadline')}
              </h1>

              <p className="text-base md:text-lg leading-relaxed text-[var(--text-secondary)] max-w-xl">
                {t('landing.heroSubheadline')}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link to={user ? '/app' : '/auth/register'}>
                  <Button size="lg" variant="primary">
                    <span>{t('landing.heroPrimaryCta')}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </Button>
                </Link>
                <Link to="/privacy">
                  <Button size="lg" variant="secondary">
                    {t('landing.heroSecondaryCta')}
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[var(--border-hairline)] pt-5 text-xs font-medium text-[var(--text-muted)]">
                <span>{t('landing.pillar1Title')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('landing.pillar2Title')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('landing.pillar3Title')}</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                className="relative overflow-hidden rounded-3xl border border-[var(--border-hairline)]"
                style={{
                  background: 'linear-gradient(155deg, #214e3e 0%, #0f2820 100%)',
                  boxShadow: 'var(--shadow-elevated)',
                }}
              >
                <img
                  src="/src/assets/images/hero_botanical_atelier_1796460695417.jpg"
                  alt={t('landing.heroImgAlt')}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/11] w-full object-cover"
                />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(15,40,32,0) 0%, rgba(15,40,32,0.82) 100%)',
                  }}
                />
                <div className="absolute inset-x-6 bottom-5 flex items-center justify-between gap-4 text-xs text-[#f5f1e8]">
                  <span className="font-display text-sm font-medium tracking-wide">
                    {t('brand.name')} · {t('brand.tagline')}
                  </span>
                  <span className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#d8c5a5] shrink-0">
                    {t('nav.overview')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Deep Forest Green Architectural Philosophy Band */}
        <section
          id="capabilities"
          aria-labelledby="capabilities-heading"
          className="surface-forest-editorial border-y border-[#275142]"
        >
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-24 space-y-14">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-4">
                <p className="font-mono-tabular text-xs uppercase tracking-[0.18em] text-[#c6a76c]">
                  01 — 03 · {t('landing.topFeatures')}
                </p>
                <h2
                  id="capabilities-heading"
                  className="font-display text-3xl md:text-4xl font-semibold leading-tight text-[#f5f1e8]"
                >
                  {t('landing.pillarsTitle')}
                </h2>
              </div>
              <div className="lg:col-span-6">
                <div
                  className="overflow-hidden rounded-2xl border border-[#f5f1e8]/15"
                  style={{
                    background: 'linear-gradient(155deg, #214e3e 0%, #0f2820 100%)',
                  }}
                >
                  <img
                    src="/src/assets/images/editorial_sanctuary_canopy_1796460696266.jpg"
                    alt={t('landing.pillarsImgAlt')}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <article className="rounded-2xl border border-[#f5f1e8]/14 bg-[#f5f1e8]/[0.05] p-6 space-y-4 transition-colors hover:bg-[#f5f1e8]/[0.08]">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold tracking-widest text-[#c6a76c]">
                    01
                  </span>
                  <Sparkles className="h-4 w-4 text-[#d8c5a5]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[#f5f1e8]">
                  {t('landing.pillar1Title')}
                </h3>
                <p className="text-sm leading-relaxed text-[#d8c5a5]/90">
                  {t('landing.pillar1Desc')}
                </p>
              </article>

              <article className="rounded-2xl border border-[#f5f1e8]/14 bg-[#f5f1e8]/[0.05] p-6 space-y-4 transition-colors hover:bg-[#f5f1e8]/[0.08]">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold tracking-widest text-[#c6a76c]">
                    02
                  </span>
                  <Check className="h-4 w-4 text-[#d8c5a5]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[#f5f1e8]">
                  {t('landing.pillar2Title')}
                </h3>
                <p className="text-sm leading-relaxed text-[#d8c5a5]/90">
                  {t('landing.pillar2Desc')}
                </p>
              </article>

              <article className="rounded-2xl border border-[#f5f1e8]/14 bg-[#f5f1e8]/[0.05] p-6 space-y-4 transition-colors hover:bg-[#f5f1e8]/[0.08]">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold tracking-widest text-[#c6a76c]">
                    03
                  </span>
                  <Lock className="h-4 w-4 text-[#d8c5a5]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[#f5f1e8]">
                  {t('landing.pillar3Title')}
                </h3>
                <p className="text-sm leading-relaxed text-[#d8c5a5]/90">
                  {t('landing.pillar3Desc')}
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Interactive Life-Spectrum Showcase */}
        <section
          id="roles"
          aria-labelledby="roles-heading"
          className="mx-auto max-w-6xl px-6 py-16 md:py-24 space-y-12"
        >
          <div className="max-w-2xl space-y-2.5">
            <p className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[var(--accent-text)]">
              {t('landing.topRoles')}
            </p>
            <h2
              id="roles-heading"
              className="font-display text-3xl md:text-4xl font-semibold text-[var(--text-primary)]"
            >
              {t('landing.rolesSectionTitle')}
            </h2>
            <p className="text-sm md:text-base leading-relaxed text-[var(--text-secondary)]">
              {t('landing.rolesSectionSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Editorial Preview Column */}
            <div className="lg:col-span-5 space-y-5">
              <div
                className="overflow-hidden rounded-2xl border border-[var(--border-hairline)]"
                style={{
                  background: 'linear-gradient(155deg, #d8c5a5 0%, #183d32 100%)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <img
                  src="/src/assets/images/editorial_study_focus_1796460696981.jpg"
                  alt={t('landing.rolesImgAlt', { role: t(activeRole.labelKey) })}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-strong)]/60 bg-[var(--sand-soft)] p-6 space-y-4">
                <div className="space-y-1">
                  <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                    {t(activeRole.labelKey)}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {t(activeRole.descriptionKey)}
                  </p>
                </div>

                <div className="border-t border-[var(--border-strong)]/50 pt-3.5 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                    {t('onboarding.steps.modules.recommendedLabel')}
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-medium text-[var(--text-primary)]">
                    {recommendedModules.map((mod) => (
                      <div key={mod.id} className="flex items-center gap-2 truncate">
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{t(mod.nameKey)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Role Selector Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {showcaseRoles.map((role) => {
                const isSelected = role.id === activeRole.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    aria-pressed={isSelected}
                    className={`rounded-2xl border p-4.5 text-start transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                        {t(role.labelKey)}
                      </p>
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[var(--accent-primary)] shrink-0"
                        />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {t(role.descriptionKey)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* About LIFEOS & Founder Attribution Editorial Section */}
        <section
          id="about"
          aria-labelledby="about-heading"
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/70"
        >
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-24 space-y-12">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
              <div className="lg:col-span-6 space-y-5">
                <p className="font-mono-tabular text-xs uppercase tracking-[0.16em] text-[var(--accent-text)]">
                  {t('landing.aboutEyebrow')}
                </p>
                <h2
                  id="about-heading"
                  className="font-display text-3xl md:text-4xl font-semibold leading-tight text-[var(--text-primary)]"
                >
                  {t('landing.aboutTitle')}
                </h2>
                <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                  {t('landing.aboutLead')}
                </p>

                {/* Founder & Developer Attribution Block */}
                <aside
                  aria-label={t('landing.founderLabel')}
                  className="rounded-2xl border border-[var(--border-strong)]/70 bg-[var(--sand-soft)]/70 p-6 space-y-2.5"
                >
                  <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-text)]">
                    {t('landing.founderLabel')}
                  </p>
                  <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                    {t('landing.founderTitle')}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.founderBody')}
                  </p>
                </aside>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 gap-6">
                <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-7 space-y-3 shadow-[var(--shadow-card)]">
                  <div className="flex items-center gap-2.5 text-[var(--accent-text)]">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {t('landing.aboutVisionTitle')}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.aboutVisionBody')}
                  </p>
                </article>

                <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-7 space-y-3 shadow-[var(--shadow-card)]">
                  <div className="flex items-center gap-2.5 text-[var(--accent-text)]">
                    <Globe className="h-4 w-4" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {t('landing.aboutGlobalTitle')}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.aboutGlobalBody')}
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Atmospheric Horizon Invitation */}
        <section
          aria-labelledby="privacy-callout-heading"
          className="mx-auto max-w-6xl px-6 py-16 md:py-20"
        >
          <div
            className="relative overflow-hidden rounded-3xl border border-[#275142]"
            style={{
              background: 'linear-gradient(135deg, #183d32 0%, #0f2820 100%)',
              boxShadow: 'var(--shadow-elevated)',
            }}
          >
            <img
              src="/src/assets/images/editorial_global_craft_1796460696365.jpg"
              alt={t('landing.calloutImgAlt')}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(95deg, rgba(15,40,32,0.92) 0%, rgba(24,61,50,0.78) 55%, rgba(15,40,32,0.55) 100%)',
              }}
            />
            <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-8 p-8 md:p-14">
              <div className="space-y-2.5 max-w-2xl">
                <h2
                  id="privacy-callout-heading"
                  className="font-display text-2xl md:text-3xl font-semibold text-[#f5f1e8]"
                >
                  {t('landing.privacyCalloutTitle')}
                </h2>
                <p className="text-sm md:text-base leading-relaxed text-[#d8c5a5]">
                  {t('landing.privacyCalloutBody')}
                </p>
              </div>
              <Link to={user ? '/app' : '/auth/register'} className="shrink-0">
                <Button size="lg" variant="sand">
                  <span>{t('landing.heroPrimaryCta')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-6 py-8 md:flex-row md:items-center md:justify-between text-xs text-[var(--text-secondary)]">
          <div className="flex items-start gap-3">
            <BrandMark className="h-7 w-7 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium text-[var(--text-primary)]">
                {t('landing.footerCopyright')}
              </p>
              <p className="text-[var(--text-secondary)]">
                {t('landing.footerAttribution')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#about" className="hover:text-[var(--text-primary)] transition-colors">
              {t('landing.topAbout')}
            </a>
            <Link to="/privacy" className="hover:text-[var(--text-primary)] transition-colors">
              {t('nav.privacy')}
            </Link>
            <LanguageSelector variant="popover" placement="top" align="end" />
          </div>
        </div>
      </footer>
    </div>
  );
}

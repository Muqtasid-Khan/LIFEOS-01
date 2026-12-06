import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus, X, ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CLOCK_FORMATS,
  DATE_FORMATS,
  FOCUS_AREAS,
  NUMERAL_SYSTEMS,
  UNIT_SYSTEMS,
  getLanguageMeta,
  type ClockFormat,
  type DateFormatOption,
  type FocusAreaId,
  type LocaleCode,
  type ModuleId,
  type NumeralSystem,
  type RoleId,
  type SpiritualMode,
  type UnitSystem,
} from '../../../shared/constants.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { LanguageSelector } from '../../components/LanguageSelector.tsx';
import { BrandMark } from '../../components/ui/BrandMark.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import {
  detectBrowserSuggestedLocale,
  saveDashboardLayout,
  saveModulesSettings,
  saveNotificationsSettings,
  saveSpiritualSettings,
  updateUserProfile,
} from '../../lib/db.ts';
import { changeAppLanguage } from '../../lib/i18n.ts';
import {
  COMMON_COUNTRIES,
  getCountryDefaults,
  getSupportedTimeZones,
} from '../../lib/formatting.ts';
import {
  getDefaultWidgetOrderForModules,
  getRecommendedModulesForRoles,
  ROLE_CATALOG,
} from '../../modules/presets.ts';
import { MODULE_REGISTRY } from '../../modules/registry.ts';

const TOTAL_STEPS = 8;

export function OnboardingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, modulesSettings, notifications, spiritual } = useUser();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(profile?.onboardingStep ?? 0);
  const [saving, setSaving] = useState(false);

  // Step 1 & 2 state
  const [locale, setLocale] = useState<LocaleCode>(profile?.locale ?? detectBrowserSuggestedLocale());
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [country, setCountry] = useState(profile?.country ?? 'US');
  const [timeZone, setTimeZone] = useState(profile?.timeZone ?? 'UTC');
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(profile?.dateFormat ?? 'yyyy-MM-dd');
  const [weekStart, setWeekStart] = useState<0 | 1 | 6>(profile?.weekStart ?? 1);
  const [clock, setClock] = useState<ClockFormat>(profile?.clock ?? '12h');
  const [currency, setCurrency] = useState(profile?.currency ?? 'USD');
  const [units, setUnits] = useState<UnitSystem>(profile?.units ?? 'metric');
  const [numeralSystem, setNumeralSystem] = useState<NumeralSystem>(profile?.numeralSystem ?? 'latn');

  // Step 3 & 4 state
  const [roles, setRoles] = useState<RoleId[]>(profile?.roles ?? []);
  const [responsibilities, setResponsibilities] = useState<string[]>(profile?.responsibilities ?? []);
  const [newResp, setNewResp] = useState('');
  const [focusAreas, setFocusAreas] = useState<FocusAreaId[]>(profile?.focusAreas ?? []);

  // Step 5 state
  const [enabledModules, setEnabledModules] = useState<ModuleId[]>(
    modulesSettings?.enabledModules ?? getRecommendedModulesForRoles(profile?.roles ?? [])
  );

  // Step 6 state
  const [spiritualMode, setSpiritualMode] = useState<SpiritualMode>(spiritual?.mode ?? 'none');
  const [cityName, setCityName] = useState(spiritual?.cityName ?? '');
  const [latInput, setLatInput] = useState(spiritual?.latitude != null ? String(spiritual.latitude) : '');
  const [lngInput, setLngInput] = useState(spiritual?.longitude != null ? String(spiritual.longitude) : '');
  const [asrMethod, setAsrMethod] = useState<'standard' | 'hanafi'>(spiritual?.asrMethod ?? 'standard');

  // Step 7 state
  const [inAppEnabled, setInAppEnabled] = useState(notifications?.inAppEnabled ?? true);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState(
    notifications?.browserNotificationsEnabled ?? false
  );
  const [quietStart, setQuietStart] = useState(notifications?.quietHoursStart ?? '22:00');
  const [quietEnd, setQuietEnd] = useState(notifications?.quietHoursEnd ?? '07:00');
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  const timeZones = useMemo(() => getSupportedTimeZones(), []);

  useEffect(() => {
    if (profile && step === 0 && profile.onboardingStep > 0 && profile.onboardingStep < TOTAL_STEPS) {
      setStep(profile.onboardingStep);
    }
  }, [profile, step]);

  const handleLanguageSelect = (lang: LocaleCode) => {
    setLocale(lang);
    void changeAppLanguage(lang);
  };

  const handleCountryChange = (nextCountry: string) => {
    setCountry(nextCountry);
    const d = getCountryDefaults(nextCountry);
    setCurrency(d.currency);
    setWeekStart(d.weekStart);
    setClock(d.clock);
    setUnits(d.units);
  };

  const toggleRole = (roleId: RoleId) => {
    setRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  };

  const addResponsibility = () => {
    const trimmed = newResp.trim();
    if (!trimmed || responsibilities.includes(trimmed) || responsibilities.length >= 20) return;
    setResponsibilities((prev) => [...prev, trimmed.slice(0, 60)]);
    setNewResp('');
  };

  const toggleFocus = (area: FocusAreaId) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const toggleModule = (modId: ModuleId, isCore: boolean) => {
    if (isCore) return;
    setEnabledModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  };

  const recommendedModules = useMemo(
    () => getRecommendedModulesForRoles(roles, focusAreas, spiritualMode !== 'none'),
    [roles, focusAreas, spiritualMode]
  );

  const hasChildRoleSelected = roles.includes('nursery_preschool') || roles.includes('primary_student');

  const persistCurrentStep = async (nextStep: number, markCompleted = false) => {
    if (!user || !profile) return;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, profile, {
        displayName: displayName.trim() || profile.displayName,
        locale,
        country,
        timeZone,
        dateFormat,
        weekStart,
        clock,
        currency,
        units,
        numeralSystem,
        roles,
        responsibilities,
        focusAreas,
        onboardingStep: Math.min(8, nextStep),
        onboardingCompleted: markCompleted,
      });

      // When leaving roles/focus step (index 3 -> 4), pre-populate recommended modules if user hasn't customized yet
      if (step === 3 && nextStep === 4) {
        const recs = getRecommendedModulesForRoles(roles, focusAreas, spiritualMode !== 'none');
        setEnabledModules(recs);
      }

      if (step === 4 || markCompleted) {
        const finalModules =
          spiritualMode === 'none'
            ? enabledModules.filter((m) => m !== 'spiritual')
            : Array.from(new Set([...enabledModules, 'spiritual' as ModuleId]));
        if (markCompleted) {
          setEnabledModules(finalModules);
        }
        await saveModulesSettings(user.uid, {
          enabledModules: finalModules,
          moduleOrder: modulesSettings?.moduleOrder ?? finalModules,
          simplifiedWageMode: roles.includes('wage_worker'),
          elderlyLargeMode: roles.includes('retired'),
        });
        await saveDashboardLayout(
          user.uid,
          getDefaultWidgetOrderForModules(finalModules),
          []
        );
      }

      if (step === 5 || markCompleted) {
        const lat = latInput.trim() ? Number(latInput) : null;
        const lng = lngInput.trim() ? Number(lngInput) : null;
        const validLat = lat !== null && !Number.isNaN(lat) && lat >= -90 && lat <= 90 ? lat : null;
        const validLng = lng !== null && !Number.isNaN(lng) && lng >= -180 && lng <= 180 ? lng : null;
        await saveSpiritualSettings(user.uid, {
          mode: spiritualMode,
          cityName: cityName.trim(),
          latitude: validLat,
          longitude: validLng,
          locationMethod: validLat !== null && validLng !== null ? 'manual' : 'none',
          calculationMethod: country === 'PK' ? 'Karachi' : 'MuslimWorldLeague',
          asrMethod,
        });
        // Sync spiritual module toggle cleanly
        const syncedModules =
          spiritualMode === 'none'
            ? enabledModules.filter((m) => m !== 'spiritual')
            : Array.from(new Set([...enabledModules, 'spiritual' as ModuleId]));
        setEnabledModules(syncedModules);
        await saveModulesSettings(user.uid, {
          enabledModules: syncedModules,
          moduleOrder: modulesSettings?.moduleOrder ?? syncedModules,
          simplifiedWageMode: roles.includes('wage_worker'),
          elderlyLargeMode: roles.includes('retired'),
        });
      }

      if (step === 6 || markCompleted) {
        await saveNotificationsSettings(user.uid, {
          inAppEnabled,
          browserNotificationsEnabled: browserNotifEnabled,
          quietHoursStart: quietStart,
          quietHoursEnd: quietEnd,
        });
      }
    } catch {
      showToast({ message: t('pages.errorDesc'), variant: 'error' });
      throw new Error('Persist failed');
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    if (step === 1 && !displayName.trim()) {
      showToast({ message: t('auth.errors.nameRequired'), variant: 'error' });
      return;
    }
    const next = Math.min(TOTAL_STEPS - 1, step + 1);
    try {
      await persistCurrentStep(next, false);
      setStep(next);
    } catch {
      // toast already shown
    }
  };

  const handleBack = () => {
    setStep((s) => Math.max(0, s - 1));
  };

  const handleFinish = async () => {
    try {
      await persistCurrentStep(8, true);
      navigate('/app', { replace: true });
    } catch {
      // handled
    }
  };

  const requestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      setBrowserNotifEnabled(perm === 'granted');
    } catch {
      // ignore
    }
  };

  const roleGroups: Array<{ key: string; titleKey: string; items: typeof ROLE_CATALOG }> = [
    {
      key: 'education',
      titleKey: 'onboarding.steps.roles.educationGroup',
      items: ROLE_CATALOG.filter((r) => r.category === 'education'),
    },
    {
      key: 'career',
      titleKey: 'onboarding.steps.roles.careerGroup',
      items: ROLE_CATALOG.filter((r) => r.category === 'career'),
    },
    {
      key: 'life',
      titleKey: 'onboarding.steps.roles.lifeGroup',
      items: ROLE_CATALOG.filter((r) => r.category === 'life'),
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex">
      {/* Architectural Forest Green Editorial Rail */}
      <aside className="hidden lg:flex lg:w-[340px] xl:w-[380px] shrink-0 flex-col justify-between surface-forest-editorial border-e border-[#254d3f] p-8">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" variant="ivory" />
            <span className="font-display text-xl font-semibold tracking-tight text-[#f5f1e8]">
              {t('brand.name')}
            </span>
          </div>

          <div className="space-y-2 border-t border-[#f5f1e8]/15 pt-5">
            <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[#c6a76c]">
              {t('onboarding.stepCounter', { current: step + 1, total: TOTAL_STEPS })}
            </p>
            <h1 className="font-display text-2xl font-semibold leading-snug text-[#f5f1e8]">
              {t('onboarding.title')}
            </h1>
          </div>

          <div
            className="overflow-hidden rounded-2xl border border-[#f5f1e8]/15"
            style={{
              background: 'linear-gradient(155deg, #214e3e 0%, #0f2820 100%)',
            }}
          >
            <img
              src="/src/assets/images/editorial_sanctuary_canopy_1796460696266.jpg"
              alt={t('brand.tagline')}
              referrerPolicy="no-referrer"
              className="h-52 w-full object-cover opacity-90"
            />
          </div>
        </div>

        <p className="border-t border-[#f5f1e8]/14 pt-4 text-xs text-[#d8c5a5]">
          {t('onboarding.savedProgress')}
        </p>
      </aside>

      {/* Main Warm Ivory Interactive Onboarding Workspace */}
      <div className="flex-1 px-4 py-8 md:px-10 md:py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Progress Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 lg:hidden">
                <BrandMark className="h-6 w-6" variant="forest" />
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {t('brand.name')} · {t('onboarding.stepCounter', { current: step + 1, total: TOTAL_STEPS })}
                </span>
              </div>
              <p className="hidden lg:block font-mono-tabular text-xs uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {t('onboarding.stepCounter', { current: step + 1, total: TOTAL_STEPS })}
              </p>
              <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)] lg:hidden">
                {t('onboarding.title')}
              </h1>
            </div>
            <span className="text-xs text-[var(--text-muted)]">{t('onboarding.savedProgress')}</span>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="progress-fill h-full rounded-full bg-[var(--accent-primary)]"
              style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
            />
          </div>

          <Card padding="lg" className="animate-page-enter space-y-6">
            {/* Step 0: Language */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.language.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.language.subtitle')}
                </p>
              </div>
              <LanguageSelector
                variant="grid"
                value={locale}
                onSelect={handleLanguageSelect}
              />
            </div>
          )}

          {/* Step 1: Regional & Basics */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.basics.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.basics.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label={t('onboarding.steps.basics.displayName')}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={100}
                />
                <Select
                  label={t('onboarding.steps.basics.country')}
                  value={country}
                  onChange={(e) => handleCountryChange(e.target.value)}
                >
                  {COMMON_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {t(c.labelKey)}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('onboarding.steps.basics.timeZone')}
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                >
                  {timeZones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('onboarding.steps.basics.dateFormat')}
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
                >
                  {DATE_FORMATS.map((df) => (
                    <option key={df} value={df}>
                      {df}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('onboarding.steps.basics.weekStart')}
                  value={String(weekStart)}
                  onChange={(e) => setWeekStart(Number(e.target.value) as 0 | 1 | 6)}
                >
                  <option value="1">{t('onboarding.steps.basics.monday')}</option>
                  <option value="0">{t('onboarding.steps.basics.sunday')}</option>
                  <option value="6">{t('onboarding.steps.basics.saturday')}</option>
                </Select>
                <Select
                  label={t('onboarding.steps.basics.clock')}
                  value={clock}
                  onChange={(e) => setClock(e.target.value as ClockFormat)}
                >
                  {CLOCK_FORMATS.map((c) => (
                    <option key={c} value={c}>
                      {c === '12h'
                        ? t('onboarding.steps.basics.clock12')
                        : t('onboarding.steps.basics.clock24')}
                    </option>
                  ))}
                </Select>
                <Input
                  label={t('onboarding.steps.basics.currency')}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))}
                  maxLength={3}
                />
                <Select
                  label={t('onboarding.steps.basics.units')}
                  value={units}
                  onChange={(e) => setUnits(e.target.value as UnitSystem)}
                >
                  {UNIT_SYSTEMS.map((u) => (
                    <option key={u} value={u}>
                      {u === 'metric'
                        ? t('onboarding.steps.basics.metric')
                        : t('onboarding.steps.basics.imperial')}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('onboarding.steps.basics.numeralSystem')}
                  value={numeralSystem}
                  onChange={(e) => setNumeralSystem(e.target.value as NumeralSystem)}
                >
                  {NUMERAL_SYSTEMS.map((ns) => (
                    <option key={ns} value={ns}>
                      {ns === 'latn'
                        ? t('onboarding.steps.basics.numeralLatn')
                        : t('onboarding.steps.basics.numeralArab')}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}

          {/* Step 2: Multi-select Roles & Responsibilities */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.roles.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.roles.subtitle')}
                </p>
              </div>

              {hasChildRoleSelected && (
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-soft)] p-3.5 text-xs text-[var(--text-primary)]">
                  {t('onboarding.steps.roles.childNotice')}
                </div>
              )}

              <div className="space-y-5">
                {roleGroups.map((group) => (
                  <div key={group.key} className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                      {t(group.titleKey)}
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {group.items.map((role) => {
                        const selected = roles.includes(role.id);
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => toggleRole(role.id)}
                            aria-pressed={selected}
                            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-start transition-colors cursor-pointer ${
                              selected
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-semibold text-[var(--text-primary)]">
                                {t(role.labelKey)}
                              </p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {t(role.descriptionKey)}
                              </p>
                            </div>
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                selected
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                                  : 'border-[var(--border-hairline)]'
                              }`}
                            >
                              {selected && <Check className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
                <label className="text-sm font-medium text-[var(--text-primary)]">
                  {t('onboarding.steps.roles.responsibilitiesLabel')}
                </label>
                <p className="text-xs text-[var(--text-muted)]">
                  {t('onboarding.steps.roles.responsibilitiesHint')}
                </p>
                <div className="flex gap-2">
                  <Input
                    value={newResp}
                    onChange={(e) => setNewResp(e.target.value)}
                    placeholder={t('onboarding.steps.roles.responsibilityPlaceholder')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addResponsibility();
                      }
                    }}
                  />
                  <Button variant="secondary" onClick={addResponsibility}>
                    <Plus className="h-4 w-4" />
                    <span>{t('common.add')}</span>
                  </Button>
                </div>
                {responsibilities.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {responsibilities.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setResponsibilities((prev) => prev.filter((x) => x !== item))
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] cursor-pointer"
                      >
                        <span>{item}</span>
                        <X className="h-3 w-3 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Focus Areas */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.focus.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.focus.subtitle')}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {FOCUS_AREAS.map((area) => {
                  const selected = focusAreas.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => toggleFocus(area)}
                      aria-pressed={selected}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-4 text-start text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <span>{t(`focusAreas.${area}`)}</span>
                      {selected && <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 4: Modules */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.modules.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.modules.subtitle')}
                </p>
              </div>

              {roles.includes('wage_worker') && (
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-soft)] p-3.5 text-xs font-medium text-[var(--text-primary)]">
                  {t('onboarding.steps.modules.wageBanner')}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {MODULE_REGISTRY.map((mod) => {
                  const active = mod.isCore || enabledModules.includes(mod.id);
                  const isRec = !mod.isCore && recommendedModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={mod.isCore}
                      onClick={() => toggleModule(mod.id, mod.isCore)}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-start transition-colors ${
                        mod.isCore ? 'opacity-90 cursor-default' : 'cursor-pointer'
                      } ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                          <span>{t(mod.nameKey)}</span>
                          <span className="text-[11px] font-normal text-[var(--text-muted)]">
                            · {mod.isCore
                              ? t('onboarding.steps.modules.coreLabel')
                              : isRec
                                ? t('onboarding.steps.modules.recommendedLabel')
                                : t('common.optional')}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{t(mod.descriptionKey)}</p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                            : 'border-[var(--border-hairline)]'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 5: Spiritual Life (optional) */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.spiritual.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.spiritual.subtitle')}
                </p>
              </div>

              <div className="space-y-3">
                {(
                  [
                    {
                      mode: 'none' as const,
                      title: t('onboarding.steps.spiritual.noneTitle'),
                      desc: t('onboarding.steps.spiritual.noneDesc'),
                    },
                    {
                      mode: 'muslim' as const,
                      title: t('onboarding.steps.spiritual.muslimTitle'),
                      desc: t('onboarding.steps.spiritual.muslimDesc'),
                    },
                    {
                      mode: 'other' as const,
                      title: t('onboarding.steps.spiritual.otherTitle'),
                      desc: t('onboarding.steps.spiritual.otherDesc'),
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setSpiritualMode(opt.mode)}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-start transition-colors cursor-pointer ${
                      spiritualMode === opt.mode
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{opt.title}</p>
                      <p className="text-xs text-[var(--text-secondary)]">{opt.desc}</p>
                    </div>
                    {spiritualMode === opt.mode && (
                      <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-1" />
                    )}
                  </button>
                ))}
              </div>

              {spiritualMode === 'muslim' && (
                <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
                  <Input
                    label={t('onboarding.steps.spiritual.cityLabel')}
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    placeholder={t('onboarding.steps.spiritual.cityPlaceholder')}
                  />
                  <Select
                    label={t('onboarding.steps.spiritual.asrLabel')}
                    value={asrMethod}
                    onChange={(e) => setAsrMethod(e.target.value as 'standard' | 'hanafi')}
                  >
                    <option value="standard">{t('onboarding.steps.spiritual.asrStandard')}</option>
                    <option value="hanafi">{t('onboarding.steps.spiritual.asrHanafi')}</option>
                  </Select>
                  <Input
                    label={t('onboarding.steps.spiritual.latLabel')}
                    type="number"
                    step="0.0001"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    placeholder="51.5074"
                  />
                  <Input
                    label={t('onboarding.steps.spiritual.lngLabel')}
                    type="number"
                    step="0.0001"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    placeholder="-0.1278"
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 6: Notifications & Permissions */}
          {step === 6 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.notifications.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.notifications.subtitle')}
                </p>
              </div>

              <div className="space-y-3">
                <label className="flex items-start justify-between gap-4 rounded-xl border border-[var(--border-hairline)] p-4 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">{t('onboarding.steps.notifications.inAppLabel')}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t('onboarding.steps.notifications.inAppDesc')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={inAppEnabled}
                    onChange={(e) => setInAppEnabled(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-hairline)] p-4">
                  <div className="space-y-0.5 max-w-md">
                    <p className="text-sm font-semibold">{t('onboarding.steps.notifications.browserLabel')}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t('onboarding.steps.notifications.browserDesc')}
                    </p>
                  </div>
                  {notifStatus === 'granted' ? (
                    <span className="text-xs font-medium text-[var(--status-success)]">
                      {t('onboarding.steps.notifications.permissionGranted')}
                    </span>
                  ) : notifStatus === 'denied' ? (
                    <span className="text-xs text-[var(--text-muted)]">
                      {t('onboarding.steps.notifications.permissionDenied')}
                    </span>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => void requestBrowserNotifications()}>
                      {t('onboarding.steps.notifications.requestPermission')}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <Input
                    label={`${t('onboarding.steps.notifications.quietHours')} · ${t('onboarding.steps.notifications.quietStart')}`}
                    type="time"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                  />
                  <Input
                    label={`${t('onboarding.steps.notifications.quietHours')} · ${t('onboarding.steps.notifications.quietEnd')}`}
                    type="time"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                  />
                </div>

                <p className="text-xs text-[var(--text-muted)]">
                  {t('onboarding.steps.notifications.locationNote')}
                </p>
              </div>
            </div>
          )}

          {/* Step 7: Finish Summary */}
          {step === 7 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  {t('onboarding.steps.finish.title')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('onboarding.steps.finish.subtitle')}
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="text-[var(--text-secondary)]">
                    {t('onboarding.steps.finish.localeSummary')}
                  </span>
                  <span className="font-medium">
                    {getLanguageMeta(locale).flag} {getLanguageMeta(locale).nativeName} · {timeZone} · {currency}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="text-[var(--text-secondary)]">
                    {t('onboarding.steps.finish.selectedRoles')}
                  </span>
                  <span className="font-medium">
                    {roles.length > 0
                      ? roles.map((r) => t(`roles.${r}.label`)).join(', ')
                      : t('roles.general.label')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="text-[var(--text-secondary)]">
                    {t('onboarding.steps.finish.activeModules')}
                  </span>
                  <span className="font-medium tabular-nums">
                    {enabledModules.length} {t('onboarding.steps.modules.recommendedLabel')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="text-[var(--text-secondary)]">
                    {t('onboarding.steps.finish.spiritualSummary')}
                  </span>
                  <span className="font-medium">
                    {spiritualMode === 'none'
                      ? t('common.disabled')
                      : spiritualMode === 'muslim'
                        ? t('onboarding.steps.spiritual.muslimTitle')
                        : t('onboarding.steps.spiritual.otherTitle')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-5">
            <div>
              {step > 0 && (
                <Button variant="ghost" onClick={handleBack} disabled={saving}>
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                  <span>{t('common.back')}</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-3">
              {step === 5 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSpiritualMode('none');
                    void handleNext();
                  }}
                  disabled={saving}
                >
                  {t('common.skip')}
                </Button>
              )}

              {step < TOTAL_STEPS - 1 ? (
                <Button variant="primary" onClick={() => void handleNext()} disabled={saving}>
                  <span>{saving ? t('common.saving') : t('common.next')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              ) : (
                <Button variant="primary" onClick={() => void handleFinish()} disabled={saving}>
                  <span>{saving ? t('common.saving') : t('onboarding.steps.finish.enterDashboard')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              )}
            </div>
          </div>
        </Card>
        </div>
      </div>
    </div>
  );
}

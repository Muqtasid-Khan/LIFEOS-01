import { useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { Check, Download, Plus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CLOCK_FORMATS,
  DATE_FORMATS,
  NUMERAL_SYSTEMS,
  TEXT_SIZES,
  THEME_MODES,
  UNIT_SYSTEMS,
  type ClockFormat,
  type DateFormatOption,
  type ModuleId,
  type NumeralSystem,
  type RoleId,
  type TextSize,
  type ThemeMode,
  type UnitSystem,
} from '../../../shared/constants.ts';
import type { AiSettingsInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { LanguageSelector } from '../../components/LanguageSelector.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import {
  loadDemoData,
  removeDemoData,
  saveAiSettings,
  saveAppearanceSettings,
  saveDashboardLayout,
  saveModulesSettings,
  saveSpiritualSettings,
  updateUserProfile,
} from '../../lib/db.ts';
import {
  deleteAllUserSubcollectionsClientSide,
  exportAllUserFirestoreData,
} from '../../lib/dbCollections.ts';
import { COMMON_COUNTRIES, getSupportedTimeZones } from '../../lib/formatting.ts';
import { getRecommendedModulesForRoles, ROLE_CATALOG } from '../../modules/presets.ts';
import { MODULE_REGISTRY } from '../../modules/registry.ts';
import { WIDGET_REGISTRY } from '../../modules/widgets.ts';

type SettingsTab = 'profile' | 'modules' | 'localization' | 'appearance' | 'privacy' | 'demo';

const AI_CATEGORIES: AiSettingsInput['allowedCategories'] = [
  'tasks',
  'calendar',
  'goals',
  'habits',
  'study',
  'spiritual',
  'finance',
  'journal',
];

export function SettingsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, modulesSettings, dashboardLayout, appearance, spiritual, aiSettings } = useUser();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [busy, setBusy] = useState(false);
  const [newResp, setNewResp] = useState('');

  // Account Deletion Verification State
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  if (!user || !profile || !modulesSettings || !dashboardLayout || !appearance) {
    return <PageSkeleton />;
  }

  const timeZones = getSupportedTimeZones();

  const toggleRole = async (roleId: RoleId) => {
    const nextRoles = profile.roles.includes(roleId)
      ? profile.roles.filter((r) => r !== roleId)
      : [...profile.roles, roleId];
    await updateUserProfile(user.uid, profile, { roles: nextRoles });

    await saveModulesSettings(user.uid, {
      enabledModules: modulesSettings.enabledModules,
      moduleOrder: modulesSettings.moduleOrder,
      simplifiedWageMode: nextRoles.includes('wage_worker'),
      elderlyLargeMode: nextRoles.includes('retired'),
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const applyRecommendedModules = async () => {
    const recs = getRecommendedModulesForRoles(
      profile.roles,
      profile.focusAreas,
      spiritual?.mode !== 'none'
    );
    const merged = Array.from(new Set([...modulesSettings.enabledModules, ...recs]));
    await saveModulesSettings(user.uid, {
      enabledModules: merged,
      moduleOrder: modulesSettings.moduleOrder,
      simplifiedWageMode: profile.roles.includes('wage_worker'),
      elderlyLargeMode: profile.roles.includes('retired'),
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const toggleModule = async (modId: ModuleId, isCore: boolean) => {
    if (isCore) return;
    const next = modulesSettings.enabledModules.includes(modId)
      ? modulesSettings.enabledModules.filter((m) => m !== modId)
      : [...modulesSettings.enabledModules, modId];
    await saveModulesSettings(user.uid, {
      enabledModules: next,
      moduleOrder: modulesSettings.moduleOrder,
      simplifiedWageMode: modulesSettings.simplifiedWageMode,
      elderlyLargeMode: modulesSettings.elderlyLargeMode,
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const toggleWidgetVisibility = async (widgetId: (typeof WIDGET_REGISTRY)[number]['id']) => {
    const hidden = dashboardLayout.hiddenWidgets.includes(widgetId)
      ? dashboardLayout.hiddenWidgets.filter((w) => w !== widgetId)
      : [...dashboardLayout.hiddenWidgets, widgetId];
    await saveDashboardLayout(user.uid, dashboardLayout.widgetOrder, hidden);
  };

  const addResponsibility = async () => {
    const trimmed = newResp.trim();
    if (!trimmed || profile.responsibilities.includes(trimmed)) return;
    await updateUserProfile(user.uid, profile, {
      responsibilities: [...profile.responsibilities, trimmed.slice(0, 60)],
    });
    setNewResp('');
  };

  const removeResponsibility = async (item: string) => {
    await updateUserProfile(user.uid, profile, {
      responsibilities: profile.responsibilities.filter((r) => r !== item),
    });
  };

  const disableSpiritual = async () => {
    if (!spiritual) return;
    await saveSpiritualSettings(user.uid, {
      ...spiritual,
      mode: 'none',
    });
    await saveModulesSettings(user.uid, {
      ...modulesSettings,
      enabledModules: modulesSettings.enabledModules.filter((m) => m !== 'spiritual'),
    });
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleExportAllJson = async () => {
    setBusy(true);
    try {
      const payload = await exportAllUserFirestoreData(user.uid);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({ message: t('settings.privacy.exportSuccess'), variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusy(true);
    try {
      const usesPassword = user.providerData.some((p) => p.providerId === 'password');
      if (usesPassword && user.email) {
        const cred = EmailAuthProvider.credential(user.email, deletePassword);
        await reauthenticateWithCredential(user, cred);
      } else {
        await reauthenticateWithPopup(user, new GoogleAuthProvider());
      }

      const token = await user.getIdToken();
      await fetch('/api/account/delete', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);

      await deleteAllUserSubcollectionsClientSide(user.uid);
      await deleteUser(user);
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : t('auth.errors.generic'),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDemo = async () => {
    setBusy(true);
    try {
      await loadDemoData(user.uid, profile.currency, profile.roles);
      showToast({ message: t('dashboard.demoLoaded'), variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDemo = async () => {
    setBusy(true);
    try {
      const count = await removeDemoData(user.uid);
      showToast({ message: t('dashboard.demoRemoved', { count }), variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'profile', label: t('settings.tabs.profile') },
    { id: 'modules', label: t('settings.tabs.modules') },
    { id: 'localization', label: t('settings.tabs.localization') },
    { id: 'appearance', label: t('settings.tabs.appearance') },
    { id: 'privacy', label: t('settings.tabs.privacy') },
    { id: 'demo', label: t('settings.tabs.demo') },
  ];

  const currentAi = aiSettings ?? {
    uid: user.uid,
    enabled: true,
    allowedCategories: ['tasks', 'calendar', 'goals', 'habits', 'study'] as AiSettingsInput['allowedCategories'],
    schemaVersion: 1 as const,
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t('settings.title')}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('settings.subtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Profile & Roles */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-display text-lg font-semibold">
              {t('settings.profile.sectionTitle')}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {t('settings.profile.sectionDesc')}
            </p>

            <div className="max-w-md">
              <Input
                label={t('onboarding.steps.basics.displayName')}
                defaultValue={profile.displayName}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val && val !== profile.displayName) {
                    void updateUserProfile(user.uid, profile, { displayName: val });
                    showToast({ message: t('common.saved'), variant: 'success' });
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 pt-2">
              {ROLE_CATALOG.map((role) => {
                const active = profile.roles.includes(role.id);
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => void toggleRole(role.id)}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold">{t(role.labelKey)}</p>
                      <p className="text-xs text-[var(--text-secondary)]">{t(role.descriptionKey)}</p>
                    </div>
                    {active && <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <Button variant="secondary" onClick={() => void applyRecommendedModules()}>
                {t('settings.profile.applyRecommendations')}
              </Button>
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-display text-base font-semibold">
              {t('onboarding.steps.roles.responsibilitiesLabel')}
            </h2>
            <div className="flex gap-2 max-w-md">
              <Input
                value={newResp}
                onChange={(e) => setNewResp(e.target.value)}
                placeholder={t('onboarding.steps.roles.responsibilityPlaceholder')}
              />
              <Button variant="secondary" onClick={() => void addResponsibility()}>
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.responsibilities.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => void removeResponsibility(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs cursor-pointer"
                >
                  <span>{item}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Modules & Layout */}
      {activeTab === 'modules' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold">
                {t('settings.modules.sectionTitle')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {t('settings.modules.sectionDesc')}
              </p>
            </div>

            <div className="space-y-2 border-b border-[var(--border-hairline)] pb-4">
              <label className="flex items-center justify-between gap-4 py-1 text-sm cursor-pointer">
                <span>{t('settings.modules.wageModeLabel')}</span>
                <input
                  type="checkbox"
                  checked={modulesSettings.simplifiedWageMode}
                  onChange={(e) =>
                    void saveModulesSettings(user.uid, {
                      ...modulesSettings,
                      simplifiedWageMode: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
              <label className="flex items-center justify-between gap-4 py-1 text-sm cursor-pointer">
                <span>{t('settings.modules.elderlyModeLabel')}</span>
                <input
                  type="checkbox"
                  checked={modulesSettings.elderlyLargeMode}
                  onChange={(e) =>
                    void saveModulesSettings(user.uid, {
                      ...modulesSettings,
                      elderlyLargeMode: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MODULE_REGISTRY.map((mod) => {
                const active = mod.isCore || modulesSettings.enabledModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    disabled={mod.isCore}
                    onClick={() => void toggleModule(mod.id, mod.isCore)}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-start ${
                      mod.isCore ? 'opacity-80 cursor-default' : 'cursor-pointer'
                    } ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold">
                        {t(mod.nameKey)}{' '}
                        <span className="text-xs font-normal text-[var(--text-muted)]">
                          · {mod.isCore ? t('settings.modules.coreBadge') : active ? t('common.enabled') : t('common.disabled')}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">{t(mod.descriptionKey)}</p>
                    </div>
                    {active && <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold">
                {t('settings.modules.widgetVisibility')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {t('settings.modules.widgetVisibilityDesc')}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {WIDGET_REGISTRY.map((w) => {
                const visible = !dashboardLayout.hiddenWidgets.includes(w.id);
                return (
                  <label
                    key={w.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm cursor-pointer"
                  >
                    <span>{t(w.titleKey)}</span>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => void toggleWidgetVisibility(w.id)}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Localization */}
      {activeTab === 'localization' && (
        <Card className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <LanguageSelector
              variant="select"
              value={profile.locale}
              onSelect={(next) => {
                void updateUserProfile(user.uid, profile, { locale: next });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            />

            <Select
              label={t('onboarding.steps.basics.country')}
              value={profile.country}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, { country: e.target.value });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {COMMON_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {t(c.labelKey)}
                </option>
              ))}
            </Select>

            <Select
              label={t('onboarding.steps.basics.timeZone')}
              value={profile.timeZone}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, { timeZone: e.target.value });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {timeZones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>

            <Select
              label={t('onboarding.steps.basics.dateFormat')}
              value={profile.dateFormat}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, {
                  dateFormat: e.target.value as DateFormatOption,
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {DATE_FORMATS.map((df) => (
                <option key={df} value={df}>
                  {df}
                </option>
              ))}
            </Select>

            <Select
              label={t('onboarding.steps.basics.weekStart')}
              value={String(profile.weekStart)}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, {
                  weekStart: Number(e.target.value) as 0 | 1 | 6,
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              <option value="1">{t('onboarding.steps.basics.monday')}</option>
              <option value="0">{t('onboarding.steps.basics.sunday')}</option>
              <option value="6">{t('onboarding.steps.basics.saturday')}</option>
            </Select>

            <Select
              label={t('onboarding.steps.basics.clock')}
              value={profile.clock}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, { clock: e.target.value as ClockFormat });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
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
              defaultValue={profile.currency}
              maxLength={3}
              onBlur={(e) => {
                const val = e.target.value.trim().toUpperCase();
                if (/^[A-Z]{3}$/.test(val) && val !== profile.currency) {
                  void updateUserProfile(user.uid, profile, { currency: val });
                  showToast({ message: t('common.saved'), variant: 'success' });
                }
              }}
            />

            <Select
              label={t('onboarding.steps.basics.units')}
              value={profile.units}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, { units: e.target.value as UnitSystem });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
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
              value={profile.numeralSystem}
              onChange={(e) => {
                void updateUserProfile(user.uid, profile, {
                  numeralSystem: e.target.value as NumeralSystem,
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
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
        </Card>
      )}

      {/* Appearance */}
      {activeTab === 'appearance' && (
        <Card className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label={t('settings.appearance.themeLabel')}
              value={appearance.theme}
              onChange={(e) => {
                void saveAppearanceSettings(user.uid, {
                  ...appearance,
                  theme: e.target.value as ThemeMode,
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {THEME_MODES.map((tm) => (
                <option key={tm} value={tm}>
                  {tm === 'light'
                    ? t('settings.appearance.themeLight')
                    : tm === 'dark'
                      ? t('settings.appearance.themeDark')
                      : t('settings.appearance.themeSystem')}
                </option>
              ))}
            </Select>

            <Select
              label={t('settings.appearance.textSizeLabel')}
              value={appearance.textSize}
              onChange={(e) => {
                void saveAppearanceSettings(user.uid, {
                  ...appearance,
                  textSize: e.target.value as TextSize,
                });
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {TEXT_SIZES.map((ts) => (
                <option key={ts} value={ts}>
                  {ts === 'normal'
                    ? t('settings.appearance.textNormal')
                    : ts === 'large'
                      ? t('settings.appearance.textLarge')
                      : t('settings.appearance.textExtraLarge')}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
              <span>{t('settings.appearance.celebrationsLabel')}</span>
              <input
                type="checkbox"
                checked={appearance.celebrationsEnabled}
                onChange={(e) =>
                  void saveAppearanceSettings(user.uid, {
                    ...appearance,
                    celebrationsEnabled: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
              <span>{t('settings.appearance.reducedMotionLabel')}</span>
              <input
                type="checkbox"
                checked={appearance.reducedMotion}
                onChange={(e) =>
                  void saveAppearanceSettings(user.uid, {
                    ...appearance,
                    reducedMotion: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>
        </Card>
      )}

      {/* Privacy & Data */}
      {activeTab === 'privacy' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-display text-lg font-semibold">{t('settings.privacy.title')}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{t('settings.privacy.storedDesc')}</p>
            <p className="text-sm text-[var(--text-secondary)]">{t('settings.privacy.isolationDesc')}</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('settings.privacy.noBankNotice')}
            </p>

            {spiritual && spiritual.mode !== 'none' && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                <div className="text-sm">
                  <span className="font-medium">{t('settings.privacy.spiritualTitle')}: </span>
                  <span className="text-[var(--text-secondary)]">
                    {t(`extraUi.spiritualModes.${spiritual.mode}`)}
                  </span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void disableSpiritual()}>
                  {t('settings.privacy.spiritualDisable')}
                </Button>
              </div>
            )}

            <div className="flex flex-wrap gap-3 border-t border-[var(--border-hairline)] pt-4">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleExportAllJson()}>
                <Download className="h-3.5 w-3.5" />
                <span>{t('settings.privacy.exportJsonBtn')}</span>
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('settings.privacy.deleteAccountBtn')}</span>
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold">{t('settings.privacy.aiPrivacyTitle')}</h2>
              <p className="text-sm text-[var(--text-secondary)]">{t('settings.privacy.aiPrivacyDesc')}</p>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm font-medium cursor-pointer">
              <span>{t('settings.privacy.aiEnableToggle')}</span>
              <input
                type="checkbox"
                checked={currentAi.enabled}
                onChange={(e) =>
                  void saveAiSettings(user.uid, {
                    enabled: e.target.checked,
                    allowedCategories: currentAi.allowedCategories,
                  })
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 border-t border-[var(--border-hairline)] pt-3">
              {AI_CATEGORIES.map((cat) => {
                const allowed = currentAi.allowedCategories.includes(cat);
                return (
                  <label key={cat} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowed}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? Array.from(new Set([...currentAi.allowedCategories, cat]))
                          : currentAi.allowedCategories.filter((c) => c !== cat);
                        void saveAiSettings(user.uid, {
                          enabled: currentAi.enabled,
                          allowedCategories: next,
                        });
                      }}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                    <span>{t(`extraUi.aiCategories.${cat}`)}</span>
                  </label>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Demo Data */}
      {activeTab === 'demo' && (
        <Card className="space-y-4">
          <h2 className="font-display text-lg font-semibold">{t('settings.demo.title')}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{t('settings.demo.desc')}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" disabled={busy} onClick={() => void handleLoadDemo()}>
              {t('dashboard.checkLoadDemo')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void handleRemoveDemo()}>
              {t('dashboard.removeDemo')}
            </Button>
          </div>
        </Card>
      )}

      {/* Verified Account Deletion Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title={t('settings.privacy.deleteAccountBtn')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="delete-account-form"
              variant="danger"
              disabled={busy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
            >
              {t('settings.privacy.confirmDeleteBtn')}
            </Button>
          </div>
        }
      >
        <form id="delete-account-form" onSubmit={(e) => void handleDeleteAccount(e)} className="space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">{t('settings.privacy.deleteWarning')}</p>
          {user.providerData.some((p) => p.providerId === 'password') && (
            <Input
              type="password"
              label={t('auth.passwordLabel')}
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              required
            />
          )}
          <Input
            label={t('settings.privacy.typeDeleteLabel')}
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
            required
          />
        </form>
      </Dialog>
    </div>
  );
}

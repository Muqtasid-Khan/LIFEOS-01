import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, EyeOff, MapPin, Moon, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  FASTING_STATUSES,
  PRAYER_CALC_METHODS,
  PRAYER_LOG_STATUSES,
  type FastingStatus,
  type PrayerLogStatus,
} from '../../../shared/constants.ts';
import type { SpiritualPracticeInput, SpiritualPrayerLogInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { saveModulesSettings, saveSpiritualSettings, type WithId } from '../../lib/db.ts';
import {
  createSpiritualPractice,
  deleteAllSpiritualUserData,
  deleteSpiritualPractice,
  subscribePrayerLogs,
  subscribeSpiritualPractices,
  updateSpiritualPractice,
  upsertPrayerLog,
} from '../../lib/dbCollections.ts';
import { formatCurrencyMinor, formatDisplayTime, formatHijriDate } from '../../lib/formatting.ts';
import {
  CITY_PRESETS,
  calculatePrayerTimesForDate,
  isHijriRamadan,
  parsePrayerAdjustments,
} from '../../lib/prayerService.ts';

const FIVE_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export function SpiritualPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, spiritual, modulesSettings } = useUser();
  const { showToast } = useToast();

  const [logs, setLogs] = useState<Array<WithId<SpiritualPrayerLogInput>>>([]);
  const [practices, setPractices] = useState<Array<WithId<SpiritualPracticeInput>>>([]);
  const [ready, setReady] = useState(false);

  const [now, setNow] = useState(() => new Date());
  const [showConfig, setShowConfig] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Practice form
  const [practiceTitle, setPracticeTitle] = useState('');
  const [practiceKind, setPracticeKind] = useState<'dua' | 'dhikr' | 'reflection' | 'custom'>('dhikr');
  const [practiceBody, setPracticeBody] = useState('');
  const [practiceTarget, setPracticeTarget] = useState('33');

  // Ramadan sadaqah input
  const [sadaqahMajor, setSadaqahMajor] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribePrayerLogs(user.uid, (rows) => {
        setLogs(rows);
        setReady(true);
      }),
      subscribeSpiritualPractices(user.uid, setPractices),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayLogEntry = logs.find((l) => l.id === todayIso || l.data.date === todayIso);

  const calculated = useMemo(() => {
    if (!spiritual || spiritual.mode !== 'muslim') return null;
    if (spiritual.latitude === null || spiritual.longitude === null) return null;
    return calculatePrayerTimesForDate(
      now,
      spiritual.latitude,
      spiritual.longitude,
      spiritual.calculationMethod,
      spiritual.asrMethod,
      spiritual.adjustmentsJson
    );
  }, [spiritual, now]);

  const consistencyChart = useMemo(() => {
    return logs
      .slice(-14)
      .sort((a, b) => a.data.date.localeCompare(b.data.date))
      .map((row) => {
        const done = FIVE_PRAYERS.filter(
          (p) => row.data[p] === 'on_time' || row.data[p] === 'late' || row.data[p] === 'exempt'
        ).length;
        return { date: row.data.date.slice(5), count: done };
      });
  }, [logs]);

  if (!user || !profile || !spiritual || !modulesSettings || !ready) return <PageSkeleton />;

  // Strictly gated opt-in screen when mode === 'none'
  if (spiritual.mode === 'none') {
    return (
      <div className="space-y-6">
        <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.spiritual')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('onboarding.steps.spiritual.subtitle')}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-semibold">{t('onboarding.steps.spiritual.muslimTitle')}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{t('onboarding.steps.spiritual.muslimDesc')}</p>
            <Button
              variant="primary"
              onClick={async () => {
                await saveSpiritualSettings(user.uid, {
                  ...spiritual,
                  mode: 'muslim',
                });
                if (!modulesSettings.enabledModules.includes('spiritual')) {
                  await saveModulesSettings(user.uid, {
                    ...modulesSettings,
                    enabledModules: [...modulesSettings.enabledModules, 'spiritual'],
                  });
                }
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {t('spiritualPage.enableMuslim')}
            </Button>
          </Card>
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-semibold">{t('onboarding.steps.spiritual.otherTitle')}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{t('onboarding.steps.spiritual.otherDesc')}</p>
            <Button
              variant="secondary"
              onClick={async () => {
                await saveSpiritualSettings(user.uid, {
                  ...spiritual,
                  mode: 'other',
                });
                if (!modulesSettings.enabledModules.includes('spiritual')) {
                  await saveModulesSettings(user.uid, {
                    ...modulesSettings,
                    enabledModules: [...modulesSettings.enabledModules, 'spiritual'],
                  });
                }
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
            >
              {t('spiritualPage.enableOther')}
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  const adjustments = parsePrayerAdjustments(spiritual.adjustmentsJson);
  const ramadanAuto = isHijriRamadan(now, profile.timeZone);
  const ramadanActive =
    spiritual.ramadanOverride === 'on'
      ? true
      : spiritual.ramadanOverride === 'off'
        ? false
        : ramadanAuto;

  const baseTodayLog: Omit<SpiritualPrayerLogInput, 'uid' | 'date' | 'schemaVersion'> = todayLogEntry
    ? {
        fajr: todayLogEntry.data.fajr,
        dhuhr: todayLogEntry.data.dhuhr,
        asr: todayLogEntry.data.asr,
        maghrib: todayLogEntry.data.maghrib,
        isha: todayLogEntry.data.isha,
        tahajjud: todayLogEntry.data.tahajjud,
        taraweeh: todayLogEntry.data.taraweeh,
        fastingStatus: todayLogEntry.data.fastingStatus,
        sadaqahMinor: todayLogEntry.data.sadaqahMinor,
        sadaqahCurrency: todayLogEntry.data.sadaqahCurrency,
        notes: todayLogEntry.data.notes,
      }
    : {
        fajr: 'none',
        dhuhr: 'none',
        asr: 'none',
        maghrib: 'none',
        isha: 'none',
        tahajjud: false,
        taraweeh: false,
        fastingStatus: 'none',
        sadaqahMinor: 0,
        sadaqahCurrency: profile.currency,
        notes: '',
      };

  const updateTodayPrayerField = async (patch: Partial<typeof baseTodayLog>) => {
    await upsertPrayerLog(user.uid, todayIso, { ...baseTodayLog, ...patch }, Boolean(todayLogEntry));
  };

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      showToast({ message: t('spiritualPage.geoUnsupported'), variant: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await saveSpiritualSettings(user.uid, {
          ...spiritual,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          locationMethod: 'geolocation',
        });
        showToast({ message: t('common.saved'), variant: 'success' });
      },
      () => showToast({ message: t('spiritualPage.geoDenied'), variant: 'error' })
    );
  };

  const handleHideModule = async () => {
    await saveSpiritualSettings(user.uid, { ...spiritual, mode: 'none' });
    await saveModulesSettings(user.uid, {
      ...modulesSettings,
      enabledModules: modulesSettings.enabledModules.filter((m) => m !== 'spiritual'),
    });
    showToast({ message: t('spiritualPage.hiddenToast'), variant: 'info' });
  };

  const handleDeleteAllData = async () => {
    const count = await deleteAllSpiritualUserData(user.uid);
    await saveSpiritualSettings(user.uid, {
      ...spiritual,
      mode: 'none',
      cityName: '',
      latitude: null,
      longitude: null,
      locationMethod: 'none',
      quranCurrentPage: 0,
    });
    await saveModulesSettings(user.uid, {
      ...modulesSettings,
      enabledModules: modulesSettings.enabledModules.filter((m) => m !== 'spiritual'),
    });
    setConfirmDeleteOpen(false);
    showToast({ message: t('spiritualPage.deletedToast', { count }), variant: 'success' });
  };

  const handleAddPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!practiceTitle.trim()) return;
    await createSpiritualPractice(user.uid, {
      title: practiceTitle.trim(),
      kind: spiritual.mode === 'other' ? 'reflection' : practiceKind,
      textBody: practiceBody.trim(),
      targetCount: Math.max(1, Number(practiceTarget) || 1),
      completedTodayCount: 0,
      lastDate: todayIso,
    });
    setPracticeTitle('');
    setPracticeBody('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const incrementPractice = async (p: WithId<SpiritualPracticeInput>) => {
    const reset = p.data.lastDate !== todayIso;
    const nextCount = (reset ? 0 : p.data.completedTodayCount) + 1;
    await updateSpiritualPractice(user.uid, p.id, {
      ...p.data,
      completedTodayCount: nextCount,
      lastDate: todayIso,
    });
  };

  // countdown string
  let nextCountdown = '';
  if (calculated?.nextPrayerTime) {
    const diffMs = calculated.nextPrayerTime.getTime() - now.getTime();
    if (diffMs > 0) {
      const minsTotal = Math.floor(diffMs / 60000);
      const hrs = Math.floor(minsTotal / 60);
      const mins = minsTotal % 60;
      nextCountdown = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    }
  }

  const quranTotal = spiritual.quranTotalPages ?? 604;
  const quranCur = Math.min(quranTotal, spiritual.quranCurrentPage ?? 0);
  const quranRate = spiritual.quranPagesPerDay ?? 4;
  const quranDaysLeft = quranCur >= quranTotal ? 0 : Math.ceil((quranTotal - quranCur) / Math.max(1, quranRate));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.spiritual')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {spiritual.mode === 'muslim'
              ? `${formatHijriDate(now, profile.locale, profile.timeZone, profile.numeralSystem)}${
                  spiritual.cityName ? ` · ${spiritual.cityName}` : ''
                }`
              : t('onboarding.steps.spiritual.otherDesc')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {spiritual.mode === 'muslim' && (
            <Button size="sm" variant="secondary" onClick={() => setShowConfig((s) => !s)}>
              <Compass className="h-3.5 w-3.5" />
              <span>{t('spiritualPage.settingsBtn')}</span>
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void handleHideModule()}>
            <EyeOff className="h-3.5 w-3.5" />
            <span>{t('spiritualPage.hideModule')}</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
            <span className="text-[var(--status-danger)]">{t('spiritualPage.deleteAllData')}</span>
          </Button>
        </div>
      </div>

      {/* Muslim Mode */}
      {spiritual.mode === 'muslim' && (
        <>
          {(showConfig || spiritual.latitude === null || spiritual.longitude === null) && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold">{t('spiritualPage.locationMethodTitle')}</h2>
                <Button size="sm" variant="secondary" onClick={handleUseGeolocation}>
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{t('spiritualPage.detectLocation')}</span>
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Select
                  label={t('spiritualPage.cityPreset')}
                  value={CITY_PRESETS.find((c) => c.name === spiritual.cityName)?.name ?? ''}
                  onChange={(e) => {
                    const preset = CITY_PRESETS.find((c) => c.name === e.target.value);
                    if (!preset) return;
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      cityName: preset.name,
                      latitude: preset.latitude,
                      longitude: preset.longitude,
                      locationMethod: 'manual',
                      calculationMethod: preset.defaultMethod,
                    });
                    showToast({ message: t('common.saved'), variant: 'success' });
                  }}
                >
                  <option value="">-- {t('spiritualPage.choosePreset')} --</option>
                  {CITY_PRESETS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.country})
                    </option>
                  ))}
                </Select>

                <Input
                  type="number"
                  step="0.0001"
                  label={t('onboarding.steps.spiritual.latLabel')}
                  defaultValue={spiritual.latitude ?? ''}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= -90 && v <= 90) {
                      void saveSpiritualSettings(user.uid, {
                        ...spiritual,
                        latitude: v,
                        locationMethod: 'manual',
                      });
                    }
                  }}
                />
                <Input
                  type="number"
                  step="0.0001"
                  label={t('onboarding.steps.spiritual.lngLabel')}
                  defaultValue={spiritual.longitude ?? ''}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= -180 && v <= 180) {
                      void saveSpiritualSettings(user.uid, {
                        ...spiritual,
                        longitude: v,
                        locationMethod: 'manual',
                      });
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Select
                  label={t('spiritualPage.calcMethod')}
                  value={spiritual.calculationMethod}
                  onChange={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      calculationMethod: e.target.value,
                    })
                  }
                >
                  {PRAYER_CALC_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>

                <Select
                  label={t('onboarding.steps.spiritual.asrLabel')}
                  value={spiritual.asrMethod}
                  onChange={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      asrMethod: e.target.value as 'standard' | 'hanafi',
                    })
                  }
                >
                  <option value="standard">{t('onboarding.steps.spiritual.asrStandard')}</option>
                  <option value="hanafi">{t('onboarding.steps.spiritual.asrHanafi')}</option>
                </Select>

                <Select
                  label={t('spiritualPage.ramadanModeSetting')}
                  value={spiritual.ramadanOverride ?? 'auto'}
                  onChange={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      ramadanOverride: e.target.value as 'auto' | 'on' | 'off',
                    })
                  }
                >
                  <option value="auto">{t('spiritualPage.ramadanAuto')}</option>
                  <option value="on">{t('spiritualPage.ramadanForceOn')}</option>
                  <option value="off">{t('spiritualPage.ramadanForceOff')}</option>
                </Select>
              </div>

              {/* Manual minute offsets */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 border-t border-[var(--border-hairline)] pt-3">
                {(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((key) => (
                  <Input
                    key={key}
                    type="number"
                    min={-30}
                    max={30}
                    label={`${t(`spiritualPage.prayerNames.${key}`)} (±m)`}
                    defaultValue={adjustments[key]}
                    onBlur={(e) => {
                      const nextAdj = {
                        ...adjustments,
                        [key]: Math.max(-30, Math.min(30, Number(e.target.value) || 0)),
                      };
                      void saveSpiritualSettings(user.uid, {
                        ...spiritual,
                        adjustmentsJson: JSON.stringify(nextAdj),
                      });
                    }}
                  />
                ))}
              </div>
            </Card>
          )}

          {/* Prayer Times + Daily Status Check-in */}
          {calculated ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold">{t('spiritualPage.todayPrayers')}</h2>
                  <p className="text-xs text-[var(--text-muted)]">{t('spiritualPage.localMosqueDisclaimer')}</p>
                </div>
                {calculated.nextPrayer !== 'none' && nextCountdown && (
                  <div className="rounded-xl border border-[var(--border-strong)]/60 bg-[var(--sand-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    {t('spiritualPage.nextPrayerBanner', {
                      prayer: t(`spiritualPage.prayerNames.${calculated.nextPrayer}`),
                      inTime: nextCountdown,
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                {(
                  [
                    { key: 'fajr', time: calculated.fajr, loggable: true },
                    { key: 'sunrise', time: calculated.sunrise, loggable: false },
                    { key: 'dhuhr', time: calculated.dhuhr, loggable: true },
                    { key: 'asr', time: calculated.asr, loggable: true },
                    { key: 'maghrib', time: calculated.maghrib, loggable: true },
                    { key: 'isha', time: calculated.isha, loggable: true },
                  ] as const
                ).map((item) => {
                  const isNext = calculated.nextPrayer === item.key;
                  const status = item.loggable ? baseTodayLog[item.key] : 'none';
                  return (
                    <div
                      key={item.key}
                      className={`rounded-xl border p-3 space-y-2 ${
                        isNext ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]' : 'border-[var(--border-hairline)]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        {t(`spiritualPage.prayerNames.${item.key}`)}
                      </p>
                      <p className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
                        {formatDisplayTime(item.time, profile)}
                      </p>
                      {item.loggable && (
                        <Select
                          value={status}
                          onChange={(e) =>
                            void updateTodayPrayerField({
                              [item.key]: e.target.value as PrayerLogStatus,
                            })
                          }
                        >
                          {PRAYER_LOG_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t(`spiritualPage.status.${st}`)}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>
                  );
                })}
              </div>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={baseTodayLog.tahajjud}
                  onChange={(e) => void updateTodayPrayerField({ tahajjud: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>{t('spiritualPage.tahajjudOpt')}</span>
              </label>
            </Card>
          ) : (
            <EmptyState
              title={t('spiritualPage.needLocationTitle')}
              description={t('spiritualPage.needLocationDesc')}
            />
          )}

          {/* Ramadan Panel */}
          {ramadanActive && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-[var(--accent-text)]" />
                <h2 className="font-display text-lg font-semibold">{t('spiritualPage.ramadanTitle')}</h2>
              </div>
              {calculated && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{t('spiritualPage.suhoorEnd')}</p>
                    <p className="font-mono-tabular text-lg font-semibold">
                      {formatDisplayTime(calculated.fajr, profile)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{t('spiritualPage.iftarTime')}</p>
                    <p className="font-mono-tabular text-lg font-semibold">
                      {formatDisplayTime(calculated.maghrib, profile)}
                    </p>
                  </div>
                  <div>
                    <Select
                      label={t('spiritualPage.fastingLabel')}
                      value={baseTodayLog.fastingStatus}
                      onChange={(e) =>
                        void updateTodayPrayerField({ fastingStatus: e.target.value as FastingStatus })
                      }
                    >
                      {FASTING_STATUSES.map((fs) => (
                        <option key={fs} value={fs}>
                          {t(`spiritualPage.fasting.${fs}`)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={baseTodayLog.taraweeh}
                        onChange={(e) => void updateTodayPrayerField({ taraweeh: e.target.checked })}
                        className="h-4 w-4 accent-[var(--accent-primary)]"
                      />
                      <span>{t('spiritualPage.taraweehOpt')}</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3 border-t border-[var(--border-hairline)] pt-3">
                <div className="w-48">
                  <Input
                    type="number"
                    min="0"
                    label={`${t('spiritualPage.sadaqahToday')} (${profile.currency})`}
                    value={sadaqahMajor}
                    onChange={(e) => setSadaqahMajor(e.target.value)}
                    placeholder={String(baseTodayLog.sadaqahMinor / 100)}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    const minor = Math.max(0, Math.round((Number(sadaqahMajor) || 0) * 100));
                    await updateTodayPrayerField({
                      sadaqahMinor: minor,
                      sadaqahCurrency: profile.currency,
                    });
                    showToast({ message: t('common.saved'), variant: 'success' });
                  }}
                >
                  {t('common.save')}
                </Button>
                {baseTodayLog.sadaqahMinor > 0 && (
                  <span className="text-xs text-[var(--text-secondary)]">
                    {formatCurrencyMinor(
                      baseTodayLog.sadaqahMinor,
                      baseTodayLog.sadaqahCurrency,
                      profile.locale,
                      profile.numeralSystem
                    )}
                  </span>
                )}
              </div>
            </Card>
          )}

          {/* Quran Progress & 30-day Consistency */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--accent-text)]" />
                <h2 className="font-display text-base font-semibold">{t('spiritualPage.quranTracker')}</h2>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input
                  type="number"
                  min="0"
                  max={quranTotal}
                  label={t('spiritualPage.currentPage')}
                  defaultValue={quranCur}
                  onBlur={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      quranCurrentPage: Math.max(0, Math.min(quranTotal, Number(e.target.value) || 0)),
                    })
                  }
                />
                <Input
                  type="number"
                  min="1"
                  max="2000"
                  label={t('spiritualPage.totalPages')}
                  defaultValue={quranTotal}
                  onBlur={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      quranTotalPages: Math.max(1, Number(e.target.value) || 604),
                    })
                  }
                />
                <Input
                  type="number"
                  min="1"
                  max="200"
                  label={t('spiritualPage.pagesPerDay')}
                  defaultValue={quranRate}
                  onBlur={(e) =>
                    void saveSpiritualSettings(user.uid, {
                      ...spiritual,
                      quranPagesPerDay: Math.max(1, Number(e.target.value) || 4),
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="progress-fill h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${Math.round((quranCur / Math.max(1, quranTotal)) * 100)}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('spiritualPage.quranProjection', {
                    pct: Math.round((quranCur / Math.max(1, quranTotal)) * 100),
                    days: quranDaysLeft,
                  })}
                </p>
              </div>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-base font-semibold">{t('spiritualPage.prayerConsistencyTitle')}</h2>
              {consistencyChart.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">{t('spiritualPage.noLogsYet')}</p>
              ) : (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={consistencyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                      <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} />
                      <YAxis domain={[0, 5]} allowDecimals={false} stroke="var(--text-muted)" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          borderRadius: '12px',
                          color: 'var(--text-primary)',
                          boxShadow: 'var(--shadow-card)',
                        }}
                        cursor={{ fill: 'var(--bg-subtle)', opacity: 0.45 }}
                      />
                      <Bar dataKey="count" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Duas / Dhikr / Custom Reflections (shown cleanly for both 'muslim' & 'other' modes) */}
      <Card className="space-y-4">
        <h2 className="font-display text-lg font-semibold">
          {spiritual.mode === 'muslim' ? t('spiritualPage.practicesMuslim') : t('spiritualPage.practicesOther')}
        </h2>
        <form onSubmit={(e) => void handleAddPractice(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input
            value={practiceTitle}
            onChange={(e) => setPracticeTitle(e.target.value)}
            placeholder={t('spiritualPage.practiceTitlePlaceholder')}
          />
          {spiritual.mode === 'muslim' ? (
            <Select
              value={practiceKind}
              onChange={(e) => setPracticeKind(e.target.value as typeof practiceKind)}
            >
              <option value="dhikr">{t('extraUi.spiritualPracticeKinds.dhikr')}</option>
              <option value="dua">{t('extraUi.spiritualPracticeKinds.dua')}</option>
              <option value="reflection">{t('extraUi.spiritualPracticeKinds.reflection')}</option>
            </Select>
          ) : (
            <Input
              value={practiceTarget}
              type="number"
              min="1"
              onChange={(e) => setPracticeTarget(e.target.value)}
              placeholder={t('spiritualPage.targetCount')}
            />
          )}
          <div className="sm:col-span-2 flex gap-2">
            <Textarea
              rows={1}
              value={practiceBody}
              onChange={(e) => setPracticeBody(e.target.value)}
              placeholder={t('spiritualPage.practiceNotePlaceholder')}
            />
            <Button type="submit" disabled={!practiceTitle.trim()}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </form>

        {practices.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t('spiritualPage.noPractices')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {practices.map((p) => {
              const count = p.data.lastDate === todayIso ? p.data.completedTodayCount : 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] p-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">{p.data.title}</p>
                    {p.data.textBody && <p className="text-xs text-[var(--text-secondary)]">{p.data.textBody}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => void incrementPractice(p)}>
                      <span className="font-mono-tabular">
                        {count} / {p.data.targetCount}
                      </span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => void deleteSpiritualPractice(user.uid, p.id)}
                      className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Dialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title={t('spiritualPage.deleteConfirmTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void handleDeleteAllData()}>
              {t('spiritualPage.deleteAllData')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">{t('spiritualPage.deleteConfirmBody')}</p>
      </Dialog>
    </div>
  );
}

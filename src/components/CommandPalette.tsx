import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Globe, Search, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  normalizeLocaleCode,
} from '../../shared/constants.ts';
import { useAuth } from '../app/AuthContext.tsx';
import { useUser } from '../app/UserContext.tsx';
import { createTask, updateUserProfile } from '../lib/db.ts';
import { changeAppLanguage } from '../lib/i18n.ts';
import { useToast } from './ui/Toast.tsx';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenAssistant: () => void;
}

export function CommandPalette({ open, onClose, onOpenAssistant }: CommandPaletteProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { profile, modulesSettings, spiritual } = useUser();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [queryText, setQueryText] = useState('');
  const [showLanguages, setShowLanguages] = useState(false);

  const activeLocale = normalizeLocaleCode(i18n.resolvedLanguage ?? i18n.language) ?? 'en';
  const activeMeta = getLanguageMeta(activeLocale);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
        else window.dispatchEvent(new CustomEvent('lifeos-open-cmd'));
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open || !user || !profile) return null;

  const enabled = modulesSettings?.enabledModules ?? [];
  const spiritualOk = enabled.includes('spiritual') && spiritual?.mode !== 'none';

  const navItems = [
    { label: t('nav.overview'), to: '/app' },
    { label: t('nav.tasks'), to: '/app/tasks' },
    { label: t('nav.calendar'), to: '/app/calendar' },
    { label: t('nav.goals'), to: '/app/goals' },
    { label: t('nav.habits'), to: '/app/habits' },
    { label: t('nav.notes'), to: '/app/notes' },
    { label: t('nav.reports'), to: '/app/reports' },
    { label: t('modules.notifications.name'), to: '/app/notifications' },
    ...(enabled.includes('study_core') || enabled.includes('study_higher') ? [{ label: t('nav.study'), to: '/app/study' }] : []),
    ...(enabled.includes('work') ? [{ label: t('nav.work'), to: '/app/work' }] : []),
    ...(enabled.includes('home') ? [{ label: t('nav.home'), to: '/app/home' }] : []),
    ...(enabled.includes('wage') ? [{ label: t('nav.wage'), to: '/app/wage' }] : []),
    ...(spiritualOk ? [{ label: t('nav.spiritual'), to: '/app/spiritual' }] : []),
    ...(enabled.includes('finance') ? [{ label: t('nav.finance'), to: '/app/finance' }] : []),
    ...(enabled.includes('family') ? [{ label: t('nav.family'), to: '/app/family' }] : []),
    { label: t('nav.settings'), to: '/app/settings' },
  ];

  const q = queryText.trim().toLowerCase();
  const filteredNav = navItems.filter((n) => !q || n.label.toLowerCase().includes(q));

  const quickCreateTask = async () => {
    const title = queryText.trim();
    if (!title) return;
    await createTask(user.uid, {
      title,
      notes: '',
      status: 'todo',
      priority: 'normal',
      dueDate: null,
      category: 'Personal',
      isDemo: false,
    });
    setQueryText('');
    onClose();
    showToast({ message: t('dashboard.quickTaskAdded'), variant: 'success' });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0f2820]/55 p-4 pt-20 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={t('common.search')}
      onClick={onClose}
    >
      <div
        className="animate-modal-enter w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('assistant.commandPlaceholder')}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none"
          />
          <kbd className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {queryText.trim().length > 0 && (
            <button
              type="button"
              onClick={() => void quickCreateTask()}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-sm font-medium text-[var(--accent-text)] hover:bg-[var(--accent-soft)] cursor-pointer"
            >
              <span>+ {t('dashboard.quickAddTask')}: "{queryText.trim()}"</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAssistant();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t('widgets.ai_plan_day.title')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLanguages((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[var(--text-muted)]" />
              <span>{t('onboarding.steps.language.title')}</span>
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              {activeMeta.flag} {activeMeta.nativeName}
            </span>
          </button>

          {showLanguages && (
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1.5">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const selected = lang.code === activeLocale;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      void changeAppLanguage(lang.code);
                      void updateUserProfile(user.uid, profile, { locale: lang.code });
                      setShowLanguages(false);
                      onClose();
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-start text-xs cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span aria-hidden="true">{lang.flag}</span>
                      <span className="truncate">{lang.nativeName}</span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="border-t border-[var(--border-hairline)] my-1 pt-1">
            {filteredNav.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  navigate(item.to);
                  onClose();
                }}
                className="flex w-full items-center rounded-lg px-3 py-2 text-start text-sm text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

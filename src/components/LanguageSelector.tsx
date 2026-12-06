import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  normalizeLocaleCode,
  type LocaleCode,
} from '../../shared/constants.ts';
import { useAuth } from '../app/AuthContext.tsx';
import { useUser } from '../app/UserContext.tsx';
import { detectBrowserSuggestedLocale, updateUserProfile } from '../lib/db.ts';
import { changeAppLanguage } from '../lib/i18n.ts';
import { Select } from './ui/FormControls.tsx';

interface LanguageSelectorProps {
  variant?: 'popover' | 'select' | 'grid';
  value?: LocaleCode;
  onSelect?: (locale: LocaleCode) => void;
  compact?: boolean;
  placement?: 'top' | 'bottom';
  align?: 'start' | 'end';
  tone?: 'auto' | 'dark';
  className?: string;
}

export function LanguageSelector({
  variant = 'popover',
  value,
  onSelect,
  compact = false,
  placement = 'bottom',
  align = 'end',
  tone = 'auto',
  className = '',
}: LanguageSelectorProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { profile } = useUser();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeLocale: LocaleCode =
    value ?? normalizeLocaleCode(i18n.resolvedLanguage ?? i18n.language) ?? 'en';
  const activeMeta = getLanguageMeta(activeLocale);
  const suggestedLocale = useMemo(() => detectBrowserSuggestedLocale(), []);
  const suggestedMeta = getLanguageMeta(suggestedLocale);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const handleChoose = async (code: LocaleCode) => {
    await changeAppLanguage(code);
    if (onSelect) {
      onSelect(code);
    } else if (user && profile && profile.locale !== code) {
      await updateUserProfile(user.uid, profile, { locale: code });
    }
    setOpen(false);
    setQuery('');
  };

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (lang) =>
        lang.nativeName.toLowerCase().includes(q) ||
        lang.englishName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    );
  }, [query]);

  if (variant === 'select') {
    return (
      <div className={`space-y-1.5 ${className}`}>
        <Select
          label={t('onboarding.steps.language.title')}
          value={activeLocale}
          onChange={(e) => {
            void handleChoose(e.target.value as LocaleCode);
          }}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {`${lang.flag} ${lang.nativeName} — ${lang.englishName} (${lang.dir.toUpperCase()})`}
            </option>
          ))}
        </Select>
        {suggestedLocale !== activeLocale && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>
              {t('languageSelector.suggestedNote', {
                language: `${suggestedMeta.flag} ${suggestedMeta.nativeName}`,
              })}
            </span>
            <button
              type="button"
              onClick={() => void handleChoose(suggestedLocale)}
              className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {t('languageSelector.useSuggested')}
            </button>
          </p>
        )}
      </div>
    );
  }

  if (variant === 'grid') {
    return (
      <div className={`space-y-4 ${className}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Globe className="h-4 w-4 text-[var(--accent-text)] shrink-0" />
            <span>
              {t('languageSelector.suggestedNote', {
                language: `${suggestedMeta.flag} ${suggestedMeta.nativeName}`,
              })}
            </span>
            {suggestedLocale !== activeLocale && (
              <button
                type="button"
                onClick={() => void handleChoose(suggestedLocale)}
                className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                {t('languageSelector.useSuggested')}
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('languageSelector.searchPlaceholder')}
              aria-label={t('languageSelector.searchPlaceholder')}
              className="min-h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] ps-8 pe-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredLanguages.map((lang) => {
            const isSelected = lang.code === activeLocale;
            const isSuggested = lang.code === suggestedLocale;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => void handleChoose(lang.code)}
                aria-pressed={isSelected}
                className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-start transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/75'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-lg leading-none" aria-hidden="true">
                      {lang.flag}
                    </span>
                    <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                      {lang.nativeName}
                    </span>
                  </span>
                  {isSelected && <Check className="h-4 w-4 text-[var(--accent-text)] shrink-0" />}
                </div>
                <div className="flex w-full items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span className="truncate">{lang.englishName}</span>
                  <span className="uppercase shrink-0">
                    {lang.dir === 'rtl' ? t('languageSelector.rtlBadge') : 'LTR'}
                  </span>
                </div>
                {isSuggested && (
                  <span className="text-[10px] font-medium text-[var(--accent-text)]">
                    {t('languageSelector.browserSuggested')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const verticalClass = placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';
  const horizontalClass = align === 'start' ? 'start-0' : 'end-0';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('languageSelector.label')}
        title={`${activeMeta.nativeName} (${activeMeta.englishName})`}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium cursor-pointer transition-colors ${
          tone === 'dark'
            ? 'text-[#d8c5a5] hover:bg-[#f5f1e8]/10 hover:text-[#f5f1e8]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Globe className="h-4 w-4 shrink-0" />
        <span aria-hidden="true">{activeMeta.flag}</span>
        {!compact && <span className="max-w-28 truncate">{activeMeta.nativeName}</span>}
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('languageSelector.label')}
          className={`animate-modal-enter absolute ${verticalClass} ${horizontalClass} z-50 w-72 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]`}
          style={{ boxShadow: 'var(--shadow-elevated)' }}
        >
          <div className="border-b border-[var(--border-hairline)] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('languageSelector.searchPlaceholder')}
                aria-label={t('languageSelector.searchPlaceholder')}
                className="min-h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] ps-8 pe-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
            {filteredLanguages.map((lang) => {
              const isSelected = lang.code === activeLocale;
              const isSuggested = lang.code === suggestedLocale;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => void handleChoose(lang.code)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base leading-none shrink-0" aria-hidden="true">
                      {lang.flag}
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="truncate">{lang.nativeName}</span>
                      <span className="text-[11px] font-normal text-[var(--text-muted)] truncate">
                        {lang.englishName}
                        {isSuggested ? ` · ${t('languageSelector.browserSuggested')}` : ''}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {lang.dir === 'rtl' && (
                      <span className="text-[10px] font-mono-tabular uppercase text-[var(--text-muted)]">
                        {t('languageSelector.rtlBadge')}
                      </span>
                    )}
                    {isSelected && <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

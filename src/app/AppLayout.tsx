import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Compass,
  GraduationCap,
  Hammer,
  Home,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Target,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ModuleId } from '../../shared/constants.ts';
import type { NotificationItemInput } from '../../shared/schemas.ts';
import { useAuth } from './AuthContext.tsx';
import { useUser } from './UserContext.tsx';
import { saveAppearanceSettings, type WithId } from '../lib/db.ts';
import { subscribeNotifications } from '../lib/dbCollections.ts';
import { formatFullDisplayDate } from '../lib/formatting.ts';
import { useNotificationScheduler } from '../lib/useNotificationScheduler.ts';
import { CommandPalette } from '../components/CommandPalette.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { BrandMark } from '../components/ui/BrandMark.tsx';
import { Button } from '../components/ui/Button.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { AssistantDrawer } from '../features/assistant/AssistantDrawer.tsx';

interface NavEntry {
  to: string;
  labelKey: string;
  icon: ReactNode;
  moduleId?: ModuleId;
  end?: boolean;
}

export function AppLayout() {
  const { t } = useTranslation();
  const { user, resendVerification, refreshUser, signOutUser } = useAuth();
  const { profile, modulesSettings, appearance, spiritual, isOnline, assistantStatus } = useUser();
  const showAssistantTrigger = assistantStatus === 'configured' || assistantStatus === 'server_unavailable';
  const { showToast } = useToast();
  const location = useLocation();

  useNotificationScheduler();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantAction, setAssistantAction] = useState<'plan_day' | 'break_down_task' | 'prioritize_tasks' | 'weekly_review'>('plan_day');
  const [notificationsList, setNotificationsList] = useState<Array<WithId<NotificationItemInput>>>([]);

  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.uid, setNotificationsList);
  }, [user]);

  useEffect(() => {
    const onOpenCmd = () => setCmdOpen(true);
    const onOpenAst = (e: Event) => {
      const detail = (e as CustomEvent<{ action?: typeof assistantAction }>).detail;
      if (detail?.action) setAssistantAction(detail.action);
      setAssistantOpen(true);
    };
    window.addEventListener('lifeos-open-cmd', onOpenCmd);
    window.addEventListener('lifeos-open-assistant', onOpenAst);
    return () => {
      window.removeEventListener('lifeos-open-cmd', onOpenCmd);
      window.removeEventListener('lifeos-open-assistant', onOpenAst);
    };
  }, []);

  const unreadCount = notificationsList.filter((n) => !n.data.acknowledged).length;

  const enabledModules = modulesSettings?.enabledModules ?? ['today', 'tasks', 'calendar', 'goals', 'habits', 'notes', 'reports'];
  const spiritualActive = enabledModules.includes('spiritual') && spiritual?.mode !== 'none';

  const coreNav: NavEntry[] = [
    { to: '/app', labelKey: 'nav.overview', icon: <Sun className="h-4 w-4 shrink-0" />, moduleId: 'today', end: true },
    { to: '/app/tasks', labelKey: 'nav.tasks', icon: <CheckSquare className="h-4 w-4 shrink-0" />, moduleId: 'tasks' },
    { to: '/app/calendar', labelKey: 'nav.calendar', icon: <Calendar className="h-4 w-4 shrink-0" />, moduleId: 'calendar' },
    { to: '/app/goals', labelKey: 'nav.goals', icon: <Target className="h-4 w-4 shrink-0" />, moduleId: 'goals' },
    { to: '/app/habits', labelKey: 'nav.habits', icon: <Repeat className="h-4 w-4 shrink-0" />, moduleId: 'habits' },
    { to: '/app/notes', labelKey: 'nav.notes', icon: <BookOpen className="h-4 w-4 shrink-0" />, moduleId: 'notes' },
    { to: '/app/reports', labelKey: 'nav.reports', icon: <BarChart3 className="h-4 w-4 shrink-0" />, moduleId: 'reports' },
  ];

  const optionalNav: NavEntry[] = [
    ...(enabledModules.includes('study_core') || enabledModules.includes('study_higher')
      ? [{ to: '/app/study', labelKey: 'nav.study', icon: <GraduationCap className="h-4 w-4 shrink-0" />, moduleId: 'study_core' as ModuleId }]
      : []),
    ...(enabledModules.includes('work')
      ? [{ to: '/app/work', labelKey: 'nav.work', icon: <Briefcase className="h-4 w-4 shrink-0" />, moduleId: 'work' as ModuleId }]
      : []),
    ...(enabledModules.includes('home')
      ? [{ to: '/app/home', labelKey: 'nav.home', icon: <Home className="h-4 w-4 shrink-0" />, moduleId: 'home' as ModuleId }]
      : []),
    ...(enabledModules.includes('wage')
      ? [{ to: '/app/wage', labelKey: 'nav.wage', icon: <Hammer className="h-4 w-4 shrink-0" />, moduleId: 'wage' as ModuleId }]
      : []),
    ...(spiritualActive
      ? [{ to: '/app/spiritual', labelKey: 'nav.spiritual', icon: <Compass className="h-4 w-4 shrink-0" />, moduleId: 'spiritual' as ModuleId }]
      : []),
    ...(enabledModules.includes('finance')
      ? [{ to: '/app/finance', labelKey: 'nav.finance', icon: <Wallet className="h-4 w-4 shrink-0" />, moduleId: 'finance' as ModuleId }]
      : []),
    ...(enabledModules.includes('family')
      ? [{ to: '/app/family', labelKey: 'nav.family', icon: <Users className="h-4 w-4 shrink-0" />, moduleId: 'family' as ModuleId }]
      : []),
  ];

  const allNav = [...coreNav, ...optionalNav];
  const mobilePrimary = allNav.slice(0, 4);

  const activeNavEntry =
    allNav.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) ??
    (location.pathname.startsWith('/app/notifications')
      ? { labelKey: 'modules.notifications.name' }
      : location.pathname.startsWith('/app/settings')
        ? { labelKey: 'nav.settings' }
        : { labelKey: 'nav.overview' });

  const headerDate = profile
    ? formatFullDisplayDate(new Date(), {
        locale: profile.locale,
        timeZone: profile.timeZone,
        numeralSystem: profile.numeralSystem,
      })
    : '';

  const userInitial = (profile?.displayName || user?.email || t('brand.name')).trim().charAt(0).toUpperCase();

  const toggleTheme = async () => {
    if (!user || !appearance) return;
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    await saveAppearanceSettings(user.uid, {
      theme: nextTheme,
      textSize: appearance.textSize,
      celebrationsEnabled: appearance.celebrationsEnabled,
      reducedMotion: appearance.reducedMotion,
    });
  };

  const handleResendVerification = async () => {
    setSendingVerify(true);
    try {
      await resendVerification();
      showToast({ message: t('auth.verificationSent'), variant: 'success' });
    } catch {
      showToast({ message: t('auth.errors.generic'), variant: 'error' });
    } finally {
      setSendingVerify(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-xl focus:bg-[var(--accent-primary)] focus:px-4 focus:py-2 focus:text-sm focus:text-[var(--accent-on-primary)]"
      >
        {t('nav.skipToContent')}
      </a>

      {/* Signature Deep Forest Green Desktop & Tablet Sidebar Spine */}
      <aside
        className={`hidden md:flex sticky top-0 h-screen flex-col justify-between surface-forest-editorial border-e border-[#254d3f] transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
        aria-label={t('extraUi.primaryNavLabel')}
      >
        <div className="flex flex-col gap-4 p-3.5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
            <Link
              to="/app"
              className="flex items-center gap-2.5 whitespace-nowrap group"
              title={t('brand.name')}
            >
              <BrandMark className="h-8 w-8 shrink-0 transition-transform duration-200 group-hover:scale-[1.03]" variant="ivory" />
              {!collapsed && (
                <span className="font-display text-lg font-semibold tracking-tight text-[#f5f1e8]">
                  {t('brand.name')}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={t('nav.collapseSidebar')}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#d8c5a5] transition-colors hover:bg-[#f5f1e8]/10 hover:text-[#f5f1e8] cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
              ) : (
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          </div>

          {/* Quick Command & Assistant Buttons */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex min-h-9 items-center justify-between gap-2 rounded-xl border border-[#f5f1e8]/15 bg-[#f5f1e8]/7 px-3 py-1.5 text-xs text-[#d8c5a5] transition-colors hover:bg-[#f5f1e8]/12 hover:text-[#f5f1e8] cursor-pointer"
              title={t('extraUi.shortcutSearchHint')}
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#c6a76c]" />
                {!collapsed && <span className="truncate">{t('common.search')}</span>}
              </span>
              {!collapsed && (
                <kbd className="rounded-md bg-[#0f2820]/75 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#d8c5a5]">
                  ⌘K
                </kbd>
              )}
            </button>

            {showAssistantTrigger && (
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="flex min-h-9 items-center gap-2 rounded-xl border border-[#c6a76c]/35 bg-[#c6a76c]/14 px-3 py-1.5 text-xs font-medium text-[#f5f1e8] transition-colors hover:bg-[#c6a76c]/24 cursor-pointer"
                title={collapsed ? t('assistant.drawerTitle') : undefined}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c6a76c]" />
                {!collapsed && <span className="truncate">{t('assistant.drawerTitle')}</span>}
              </button>
            )}

            {!collapsed && <PWAInstallButton tone="dark" />}
          </div>

          <nav className="flex flex-col gap-0.5 pt-1 border-t border-[#f5f1e8]/10">
            {allNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `group flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#f5f1e8]/14 text-[#f5f1e8] shadow-[inset_0_1px_0_rgba(245,241,232,0.12)]'
                      : 'text-[#d8c5a5]/85 hover:bg-[#f5f1e8]/8 hover:text-[#f5f1e8]'
                  }`
                }
                title={collapsed ? t(item.labelKey) : undefined}
              >
                {({ isActive }) => (
                  <>
                    <span className={isActive ? 'text-[#c6a76c]' : 'text-[#d8c5a5]/80 group-hover:text-[#f5f1e8]'}>
                      {item.icon}
                    </span>
                    {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-0.5 border-t border-[#f5f1e8]/12 p-3.5">
          <NavLink
            to="/app/notifications"
            className={({ isActive }) =>
              `flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-[#f5f1e8]/14 text-[#f5f1e8]'
                  : 'text-[#d8c5a5]/85 hover:bg-[#f5f1e8]/8 hover:text-[#f5f1e8]'
              }`
            }
            title={collapsed ? t('modules.notifications.name') : undefined}
          >
            <span className="flex items-center gap-3 truncate">
              <Bell className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{t('modules.notifications.name')}</span>}
            </span>
            {!collapsed && unreadCount > 0 && (
              <span className="font-mono-tabular text-xs font-semibold text-[#c6a76c]">
                {unreadCount}
              </span>
            )}
          </NavLink>
          <NavLink
            to="/app/settings"
            className={({ isActive }) =>
              `flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-[#f5f1e8]/14 text-[#f5f1e8]'
                  : 'text-[#d8c5a5]/85 hover:bg-[#f5f1e8]/8 hover:text-[#f5f1e8]'
              }`
            }
            title={collapsed ? t('nav.settings') : undefined}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{t('nav.settings')}</span>}
          </NavLink>
          <NavLink
            to="/privacy"
            className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#d8c5a5]/85 hover:bg-[#f5f1e8]/8 hover:text-[#f5f1e8] whitespace-nowrap transition-colors"
            title={collapsed ? t('nav.privacy') : undefined}
          >
            <Shield className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{t('nav.privacy')}</span>}
          </NavLink>

          <div className="mt-2 flex items-center justify-between gap-1 pt-2.5 border-t border-[#f5f1e8]/12">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t('settings.appearance.themeLabel')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#d8c5a5] transition-colors hover:bg-[#f5f1e8]/10 hover:text-[#f5f1e8] cursor-pointer"
            >
              <Moon className="h-4 w-4 hidden dark:block" />
              <Sun className="h-4 w-4 block dark:hidden" />
            </button>
            <LanguageSelector
              variant="popover"
              compact={collapsed}
              placement="top"
              align="start"
              tone="dark"
            />
            <button
              type="button"
              onClick={() => void signOutUser()}
              aria-label={t('common.signOut')}
              title={t('common.signOut')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#d8c5a5] transition-colors hover:bg-[#f5f1e8]/10 hover:text-[#f5f1e8] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Refined Desktop Workspace Top Header */}
        <header className="hidden md:flex sticky top-0 z-30 items-center justify-between gap-6 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/88 px-8 py-3 backdrop-blur-md">
          <div className="flex items-baseline gap-3 min-w-0">
            <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
              {t(activeNavEntry.labelKey)}
            </span>
            {headerDate && (
              <span className="hidden lg:inline text-xs text-[var(--text-muted)] truncate">
                · {headerDate}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label={t('common.search')}
              title={t('extraUi.shortcutSearchHint')}
              className="flex h-9 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t('common.search')}</span>
            </button>

            {showAssistantTrigger && (
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--accent-text)] transition-colors hover:border-[var(--accent-primary)]/40 hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--sand-accent)]" />
                <span className="hidden lg:inline">{t('assistant.drawerTitle')}</span>
              </button>
            )}

            <LanguageSelector variant="popover" compact placement="bottom" align="end" />

            <Link
              to="/app/notifications"
              aria-label={t('modules.notifications.name')}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-[var(--sand-accent)]" />
              )}
            </Link>

            <Link
              to="/app/settings"
              title={profile?.displayName || t('nav.settings')}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] ps-1.5 pe-3 py-1 transition-colors hover:border-[var(--border-strong)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#183d32] font-display text-xs font-semibold text-[#f5f1e8]">
                {userInitial}
              </span>
              <span className="hidden lg:inline max-w-28 truncate text-xs font-medium text-[var(--text-primary)]">
                {profile?.displayName || t('nav.settings')}
              </span>
            </Link>
          </div>
        </header>

        {/* Mobile compact top bar */}
        <header className="flex md:hidden sticky top-0 z-30 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 px-4 py-2.5 backdrop-blur-md">
          <Link to="/app" className="flex items-center gap-2 whitespace-nowrap">
            <BrandMark className="h-7 w-7 shrink-0" variant="forest" />
            <span className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {t('brand.name')}
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t('common.search')}
              onClick={() => setCmdOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            {showAssistantTrigger && (
              <button
                type="button"
                aria-label={t('assistant.drawerTitle')}
                onClick={() => setAssistantOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--accent-text)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
              </button>
            )}
            <LanguageSelector variant="popover" compact placement="bottom" align="end" />
            <Link
              to="/app/settings"
              aria-label={t('nav.settings')}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 md:px-8 py-2 text-xs font-medium text-[var(--status-warning)]"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>{t('common.offlineBanner')}</span>
          </div>
        )}

        {user && !user.emailVerified && user.providerData.some((p) => p.providerId === 'password') && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 md:px-8 py-2.5 text-xs text-[var(--text-primary)]">
            <div className="space-y-0.5">
              <span className="font-semibold">{t('auth.verifyBannerTitle')}: </span>
              <span className="text-[var(--text-secondary)]">
                {t('auth.verifyBannerDesc', { email: user.email || '' })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={sendingVerify} onClick={() => void handleResendVerification()}>
                {t('auth.resendVerification')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void refreshUser()}>
                {t('auth.refreshStatus')}
              </Button>
            </div>
          </div>
        )}

        <main id="main-content" className="flex-1 pb-24 md:pb-10">
          <div key={location.pathname} className="animate-page-enter mx-auto max-w-6xl p-4 md:px-8 md:py-8">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={t('extraUi.mobileNavLabel')}
        className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 py-1 backdrop-blur-md"
      >
        {mobilePrimary.map((item) => {
          const active = item.end
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`relative flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-6 rounded-full bg-[var(--accent-primary)]" />
              )}
              {item.icon}
              <span className="truncate max-w-14">{t(item.labelKey)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className="flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      {/* Mobile "More" Sheet */}
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#0f2820]/55 backdrop-blur-[3px] md:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="animate-modal-enter w-full rounded-t-2xl border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#183d32] font-display text-xs font-semibold text-[#f5f1e8]">
                  {userInitial}
                </span>
                <span className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {profile?.displayName || t('brand.name')}
                </span>
              </div>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setMobileMoreOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {allNav.slice(4).map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMoreOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  {item.icon}
                  <span className="truncate">{t(item.labelKey)}</span>
                </Link>
              ))}
              <Link
                to="/app/notifications"
                onClick={() => setMobileMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <Bell className="h-4 w-4" />
                <span>{t('modules.notifications.name')}</span>
              </Link>
              <Link
                to="/app/settings"
                onClick={() => setMobileMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <Settings className="h-4 w-4" />
                <span>{t('nav.settings')}</span>
              </Link>
              <Link
                to="/privacy"
                onClick={() => setMobileMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <Shield className="h-4 w-4" />
                <span>{t('nav.privacy')}</span>
              </Link>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <Button variant="secondary" size="sm" onClick={() => void toggleTheme()}>
                {t('settings.appearance.themeLabel')}
              </Button>
              <PWAInstallButton />
              <Button variant="ghost" size="sm" onClick={() => void signOutUser()}>
                <LogOut className="h-4 w-4" />
                {t('common.signOut')}
              </Button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      <AssistantDrawer
        open={assistantOpen}
        initialAction={assistantAction}
        onClose={() => setAssistantOpen(false)}
      />
    </div>
  );
}

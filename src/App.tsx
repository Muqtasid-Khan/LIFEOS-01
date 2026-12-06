import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './app/AuthContext.tsx';
import { UserProvider } from './app/UserContext.tsx';
import { PublicOnlyRoute, RequireAuth, RequireOnboarding } from './app/RouteGuards.tsx';
import { AppLayout } from './app/AppLayout.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import { PageSkeleton } from './components/ui/Skeleton.tsx';
import { LandingPage } from './features/auth/LandingPage.tsx';
import { RegisterPage, ResetPasswordPage, SignInPage } from './features/auth/AuthPages.tsx';
import { PrivacyPage } from './features/auth/PrivacyPage.tsx';
import { NotFoundPage } from './features/auth/NotFoundPage.tsx';
import { PWAUpdatePrompt } from './components/PWAUpdatePrompt.tsx';
import { SeoManager } from './components/SeoManager.tsx';
import { LioFloatingHost } from './features/lio/LioFloatingHost.tsx';

const OnboardingPage = lazy(() =>
  import('./features/onboarding/OnboardingPage.tsx').then((m) => ({ default: m.OnboardingPage }))
);
const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage }))
);
const TasksPage = lazy(() =>
  import('./features/tasks/TasksPage.tsx').then((m) => ({ default: m.TasksPage }))
);
const CalendarPage = lazy(() =>
  import('./features/calendar/CalendarPage.tsx').then((m) => ({ default: m.CalendarPage }))
);
const GoalsPage = lazy(() =>
  import('./features/goals/GoalsPage.tsx').then((m) => ({ default: m.GoalsPage }))
);
const HabitsPage = lazy(() =>
  import('./features/habits/HabitsPage.tsx').then((m) => ({ default: m.HabitsPage }))
);
const NotesPage = lazy(() =>
  import('./features/notes/NotesPage.tsx').then((m) => ({ default: m.NotesPage }))
);
const ReportsPage = lazy(() =>
  import('./features/reports/ReportsPage.tsx').then((m) => ({ default: m.ReportsPage }))
);
const StudyPage = lazy(() =>
  import('./features/study/StudyPage.tsx').then((m) => ({ default: m.StudyPage }))
);
const WorkPage = lazy(() =>
  import('./features/work/WorkPage.tsx').then((m) => ({ default: m.WorkPage }))
);
const HomePage = lazy(() =>
  import('./features/home/HomePage.tsx').then((m) => ({ default: m.HomePage }))
);
const WagePage = lazy(() =>
  import('./features/wage/WagePage.tsx').then((m) => ({ default: m.WagePage }))
);
const SpiritualPage = lazy(() =>
  import('./features/spiritual/SpiritualPage.tsx').then((m) => ({ default: m.SpiritualPage }))
);
const FinancePage = lazy(() =>
  import('./features/finance/FinancePage.tsx').then((m) => ({ default: m.FinancePage }))
);
const FamilyPage = lazy(() =>
  import('./features/family/FamilyPage.tsx').then((m) => ({ default: m.FamilyPage }))
);
const NotificationsPage = lazy(() =>
  import('./features/notifications/NotificationsPage.tsx').then((m) => ({ default: m.NotificationsPage }))
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <PWAUpdatePrompt />
          <AuthProvider>
            <UserProvider>
              <BrowserRouter>
                <SeoManager />
                <Suspense fallback={<PageSkeleton />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />

                    <Route
                      path="/auth/signin"
                      element={
                        <PublicOnlyRoute>
                          <SignInPage />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route
                      path="/auth/register"
                      element={
                        <PublicOnlyRoute>
                          <RegisterPage />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route
                      path="/auth/reset"
                      element={
                        <PublicOnlyRoute>
                          <ResetPasswordPage />
                        </PublicOnlyRoute>
                      }
                    />

                    <Route
                      path="/onboarding"
                      element={
                        <RequireOnboarding>
                          <OnboardingPage />
                        </RequireOnboarding>
                      }
                    />

                    <Route
                      path="/app"
                      element={
                        <RequireAuth>
                          <AppLayout />
                        </RequireAuth>
                      }
                    >
                      <Route index element={<DashboardPage />} />
                      <Route path="tasks" element={<TasksPage />} />
                      <Route path="calendar" element={<CalendarPage />} />
                      <Route path="goals" element={<GoalsPage />} />
                      <Route path="habits" element={<HabitsPage />} />
                      <Route path="notes" element={<NotesPage />} />
                      <Route path="reports" element={<ReportsPage />} />
                      <Route path="study" element={<StudyPage />} />
                      <Route path="work" element={<WorkPage />} />
                      <Route path="home" element={<HomePage />} />
                      <Route path="wage" element={<WagePage />} />
                      <Route path="spiritual" element={<SpiritualPage />} />
                      <Route path="finance" element={<FinancePage />} />
                      <Route path="family" element={<FamilyPage />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="settings" element={<SettingsPage />} />
                    </Route>

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
                <LioFloatingHost />
              </BrowserRouter>
            </UserProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ConfirmProvider, Spinner, ToastProvider } from '@/components/ui';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';

const LoginPage = lazy(() => import('@/modules/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/modules/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/modules/auth/ForgotPasswordPage'));
const DashboardPage = lazy(() => import('@/modules/dashboard/DashboardPage'));
const FinancePage = lazy(() => import('@/modules/finance/FinancePage'));
const DebtsPage = lazy(() => import('@/modules/debts/DebtsPage'));
const DebtDetailPage = lazy(() => import('@/modules/debts/DebtDetailPage'));
const StudyPage = lazy(() => import('@/modules/study/StudyPage'));
const StudyPlanPage = lazy(() => import('@/modules/study/StudyPlanPage'));
const GoalsPage = lazy(() => import('@/modules/goals/GoalsPage'));
const WorkPage = lazy(() => import('@/modules/work/WorkPage'));
const CalendarPage = lazy(() => import('@/modules/calendar/CalendarPage'));
const SettingsPage = lazy(() => import('@/modules/settings/SettingsPage'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<Spinner />}>
                <Routes>
                  <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
                  <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
                  <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
                  <Route
                    element={
                      <RequireAuth>
                        <AppShell />
                      </RequireAuth>
                    }
                  >
                    <Route index element={<DashboardPage />} />
                    <Route path="finance/*" element={<FinancePage />} />
                    <Route path="debts" element={<DebtsPage />} />
                    <Route path="debts/:id" element={<DebtDetailPage />} />
                    <Route path="study" element={<StudyPage />} />
                    <Route path="study/:planId" element={<StudyPlanPage />} />
                    <Route path="goals" element={<GoalsPage />} />
                    <Route path="work" element={<WorkPage />} />
                    <Route path="calendar" element={<CalendarPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

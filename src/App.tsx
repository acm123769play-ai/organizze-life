import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ConfirmProvider, Spinner, ToastProvider } from '@/components/ui';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ComingPhasePage } from '@/modules/shared/ComingPhasePage';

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
const LegalPage = lazy(() => import('@/modules/legal/LegalPage'));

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
                    <Route path="legal/privacy" element={<LegalPage doc="privacy" />} />
                    <Route path="legal/terms" element={<LegalPage doc="terms" />} />

                    {/* Modulos das proximas fases com schema e API /api/v1 ja prontos */}
                    <Route
                      path="tasks"
                      element={
                        <ComingPhasePage
                          title="Rotina e Tarefas"
                          subtitle="Lista, Quadro Kanban, Matriz de Eisenhower, Rotinas e Pomodoro"
                          phase="Fase 3"
                          apiPath="/api/v1/tasks e /api/v1/routines"
                          features={[
                            'Visão em Lista, Quadro Kanban e Matriz de Eisenhower (arrastar e soltar)',
                            'Rotinas diárias reutilizáveis (manhã, trabalho, estudo, noite)',
                            'Subtarefas, recorrência e registro de tempo real com Pomodoro',
                            'Integração automática com a Agenda e o Dashboard',
                          ]}
                          relatedLink={{ label: 'Abrir tarefas de Trabalho atuais', to: '/work' }}
                        />
                      }
                    />
                    <Route
                      path="habits"
                      element={
                        <ComingPhasePage
                          title="Hábitos"
                          subtitle="Hábitos diários, semanais, numéricos e acompanhamento de ofensivas"
                          phase="Fase 3"
                          apiPath="/api/v1/habits e /api/v1/habit-logs"
                          features={[
                            'Hábitos positivos e negativos (sim/não ou numéricos com meta)',
                            'Cálculo automático de ofensiva (streak) e consistência semanal',
                            'Calendário mensal de acompanhamento por hábito',
                            'Gráficos de evolução e lembretes',
                          ]}
                          relatedLink={{ label: 'Abrir Minhas Metas', to: '/goals' }}
                        />
                      }
                    />
                    <Route
                      path="prompts"
                      element={
                        <ComingPhasePage
                          title="Biblioteca de Prompts"
                          subtitle="Prompts categorizados com variáveis dinâmicas, favoritos e versões"
                          phase="Fase 4"
                          apiPath="/api/v1/prompts"
                          features={[
                            'Variáveis dinâmicas como {{tema}}, {{objetivo}} e {{contexto}}',
                            'Preenchimento interativo antes de copiar ou enviar para a IA',
                            'Favoritos, categorias, tags e histórico de versões',
                            'Importação e exportação em JSON',
                          ]}
                          relatedLink={{ label: 'Usar Prompts atuais em Trabalho', to: '/work' }}
                        />
                      }
                    />
                    <Route
                      path="notes"
                      element={
                        <ComingPhasePage
                          title="Notas e Documentos"
                          subtitle="Pastas, editor Markdown, modelos, lixeira e vínculos"
                          phase="Fase 4"
                          apiPath="/api/v1/notes e /api/v1/note-folders"
                          features={[
                            'Organização em pastas, tags e favoritos',
                            'Editor com pré-visualização Markdown e histórico de versões',
                            'Arquivamento e lixeira com restauração',
                            'Vínculo com tarefas, metas, cursos e lançamentos',
                          ]}
                          relatedLink={{ label: 'Abrir anotações de Estudos', to: '/study' }}
                        />
                      }
                    />
                    <Route
                      path="ai"
                      element={
                        <ComingPhasePage
                          title="Assistente Pessoal de IA"
                          subtitle="Comandos em linguagem natural e análises inteligentes dos seus dados"
                          phase="Fase 5"
                          apiPath="/api/v1/ai/status e /api/v1/ai/interpret"
                          features={[
                            'Comandos em português com confirmação antes de alterar dados',
                            'Análise de despesas, orçamento, dívidas e economia',
                            'Planejamento diário, priorização de tarefas e planos de estudo',
                            'Provedores configuráveis (local, OpenAI ou Gemini) com permissões',
                          ]}
                          relatedLink={{ label: 'Ver Painel Financeiro BI', to: '/finance?tab=matrix' }}
                        />
                      }
                    />
                    <Route
                      path="reports"
                      element={
                        <ComingPhasePage
                          title="Central de Relatórios"
                          subtitle="Análises consolidadas de finanças, produtividade, estudos, metas e hábitos"
                          phase="Fase 6"
                          apiPath="/api/v1/reports/summary"
                          features={[
                            'Visão anual e comparativos mensais entre todos os módulos',
                            'Evolução de patrimônio líquido e taxa de poupança',
                            'Relatórios de horas estudadas, metas e consistência de hábitos',
                            'Exportação em CSV, Excel e PDF',
                          ]}
                          relatedLink={{ label: 'Abrir Relatórios e Painel BI Financeiro', to: '/finance?tab=matrix' }}
                        />
                      }
                    />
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

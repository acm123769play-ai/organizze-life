import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  CalendarDays,
  CheckSquare,
  CreditCard,
  Flame,
  GraduationCap,
  Plus,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Badge, Button, Card, ProgressBar, Spinner, StatCard } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFormat } from '@/context/settings';
import { useList } from '@/data/api';
import { MODULES } from '@/lib/constants';
import { addDaysISO, currentMonthKey, today } from '@/lib/dates';
import { computeDebt } from '@/lib/debts';
import { availableBalance, computeBudgetUsage, monthSummary } from '@/lib/finance';
import { sum } from '@/lib/money';
import { useLiveAlerts } from '@/modules/notifications/useLiveAlerts';
import type { ModuleId } from '@/types';

const MODULE_ICONS: Record<ModuleId, LucideIcon> = {
  finance: Wallet,
  debts: CreditCard,
  tasks: CheckSquare,
  calendar: CalendarDays,
  study: GraduationCap,
  goals: Target,
  habits: Flame,
  work: Briefcase,
  prompts: Sparkles,
  notes: BookOpen,
  ai: Bot,
  reports: BarChart3,
  settings: SettingsIcon,
};

const MODULE_ACCENT: Record<ModuleId, string> = {
  finance: 'bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-300',
  debts: 'bg-negative-soft text-negative dark:bg-red-950/60',
  tasks: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  calendar: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  study: 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
  goals: 'bg-positive-soft text-positive dark:bg-emerald-950/60',
  habits: 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  work: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  prompts: 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  notes: 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  ai: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  reports: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  settings: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

type WidgetKey = 'finance' | 'alerts' | 'productivity' | 'studyAndGoals' | 'modules';

const DEFAULT_WIDGETS: Record<WidgetKey, boolean> = {
  finance: true,
  alerts: true,
  productivity: true,
  studyAndGoals: true,
  modules: true,
};

const WIDGET_LABELS: { key: WidgetKey; label: string }[] = [
  { key: 'finance', label: 'Resumo financeiro' },
  { key: 'alerts', label: 'Alertas contextuais' },
  { key: 'productivity', label: 'Produtividade e hábitos' },
  { key: 'studyAndGoals', label: 'Estudos e metas' },
  { key: 'modules', label: 'Atalhos de módulos' },
];

function loadWidgetPrefs(): Record<WidgetKey, boolean> {
  try {
    const raw = localStorage.getItem('organizze_dashboard_widgets');
    if (!raw) return DEFAULT_WIDGETS;
    return { ...DEFAULT_WIDGETS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_WIDGETS;
  }
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { money, month, date: fmtDate, settings } = useFormat();
  const [widgets, setWidgets] = useState<Record<WidgetKey, boolean>>(loadWidgetPrefs);
  const [customizing, setCustomizing] = useState(false);

  const accounts = useList('accounts');
  const transactions = useList('transactions');
  const transfers = useList('financialTransfers');
  const budgets = useList('budgets');
  const debts = useList('debts');
  const debtPayments = useList('debtPayments');
  const tasks = useList('tasks');
  const workTasks = useList('workTasks');
  const studySessions = useList('studySessions');
  const assessments = useList('assessments');
  const goals = useList('goals');
  const habits = useList('habits');
  const habitLogs = useList('habitLogs');
  const alerts = useLiveAlerts();

  const key = currentMonthKey();
  const todayIso = today();
  const weekAgoIso = addDaysISO(todayIso, -6);
  const next7Iso = addDaysISO(todayIso, 7);

  const summary = useMemo(() => (transactions ? monthSummary(transactions, key) : null), [transactions, key]);
  const balance = useMemo(
    () => (accounts && transactions ? availableBalance(accounts, transactions, todayIso, transfers ?? []) : null),
    [accounts, transactions, transfers, todayIso],
  );

  const financeExtra = useMemo(() => {
    if (!transactions || !debts || !debtPayments || !budgets) return null;
    const budgetUsages = computeBudgetUsage(budgets, transactions, key);
    const totalBudgetLimit = sum(budgetUsages.map((u) => u.budget.limitAmount));
    const totalBudgetSpent = sum(budgetUsages.map((u) => u.spent));
    const openDebts = sum(debts.map((d) => computeDebt(d, debtPayments, todayIso).outstanding));
    const upcomingBills = transactions.filter(
      (t) => t.type === 'expense' && !t.paid && t.date >= todayIso && t.date <= next7Iso,
    );
    return {
      hasBudgets: budgetUsages.length > 0,
      budgetRemaining: totalBudgetLimit - totalBudgetSpent,
      budgetPct: totalBudgetLimit > 0 ? Math.min(100, Math.round((totalBudgetSpent / totalBudgetLimit) * 100)) : 0,
      openDebts,
      upcomingBillsCount: upcomingBills.length,
      upcomingBillsTotal: sum(upcomingBills.map((t) => t.amount)),
    };
  }, [transactions, debts, debtPayments, budgets, key, todayIso, next7Iso]);

  const prodStats = useMemo(() => {
    const allTasks = [...(tasks ?? []), ...(workTasks ?? []).map((w) => ({ status: w.status === 'done' ? 'completed' : 'in_progress', dueDate: w.dueDate }))];
    const pending = allTasks.filter((t) => t.status !== 'completed' && t.status !== 'canceled');
    const overdue = pending.filter((t) => t.dueDate && t.dueDate < todayIso);
    const activeHabits = (habits ?? []).filter((h) => !h.archived);
    const completedTodayIds = new Set(
      (habitLogs ?? []).filter((l) => l.date === todayIso && l.completed).map((l) => l.habitId),
    );
    return {
      pendingTasks: pending.length,
      overdueTasks: overdue.length,
      activeHabits: activeHabits.length,
      habitsDoneToday: activeHabits.filter((h) => completedTodayIds.has(h.id)).length,
    };
  }, [tasks, workTasks, habits, habitLogs, todayIso]);

  const studyGoalStats = useMemo(() => {
    const minutes7d = sum(
      (studySessions ?? []).filter((s) => s.date >= weekAgoIso && s.date <= todayIso).map((s) => s.minutes),
    );
    const nextExam = (assessments ?? [])
      .filter((a) => !a.done && a.dueDate >= todayIso)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    const activeGoals = (goals ?? []).filter((g) => !g.completed);
    const avgProgress =
      activeGoals.length > 0 ? Math.round(sum(activeGoals.map((g) => g.progress)) / activeGoals.length) : 0;
    return { minutes7d, nextExam, activeGoalsCount: activeGoals.length, avgProgress };
  }, [studySessions, assessments, goals, weekAgoIso, todayIso]);

  if (accounts === undefined || transactions === undefined || !summary || balance === null || !financeExtra) {
    return <Spinner />;
  }

  const toggleWidget = (k: WidgetKey) => {
    setWidgets((prev) => {
      const next = { ...prev, [k]: !prev[k] };
      localStorage.setItem('organizze_dashboard_widgets', JSON.stringify(next));
      return next;
    });
  };

  const visibleModules = settings.modules
    .filter((m) => m.visible)
    .map((m) => {
      const def = MODULES.find((d) => d.id === m.id);
      if (!def) return null;
      const custom = settings.moduleLabels?.[m.id];
      return {
        ...def,
        title: custom?.title?.trim() || def.title,
        description: custom?.description?.trim() || def.description,
      };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <div className="space-y-6">
      {/* Cabeçalho e ações rápidas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50 sm:text-2xl">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm capitalize text-slate-500 dark:text-slate-400">{month(key)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/finance?tab=transactions">
            <Button size="sm" icon={<Plus className="h-4 w-4" />}>
              Lançamento
            </Button>
          </Link>
          <Link to="/finance?tab=matrix">
            <Button variant="secondary" size="sm">
              Painel BI
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            icon={<SlidersHorizontal className="h-4 w-4" />}
            onClick={() => setCustomizing((v) => !v)}
          >
            Widgets
          </Button>
        </div>
      </div>

      {customizing && (
        <Card className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Exibir seções:</span>
          {WIDGET_LABELS.map((w) => (
            <button
              key={w.key}
              type="button"
              onClick={() => toggleWidget(w.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                widgets[w.key]
                  ? 'bg-brand-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {w.label}
            </button>
          ))}
        </Card>
      )}

      {/* Alertas contextuais reais */}
      {widgets.alerts && alerts.length > 0 && (
        <Card className="space-y-2 border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            <span>Atenção prioritária ({alerts.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {alerts.slice(0, 3).map((al) => (
              <Link
                key={al.id}
                to={al.to}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs transition-colors hover:border-brand-400 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{al.title}</p>
                  <p className="truncate text-slate-500 dark:text-slate-400">{al.message}</p>
                </div>
                <Badge tone={al.tone}>Ver</Badge>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Resumo financeiro consolidado */}
      {widgets.finance && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Saldo disponível"
              value={money(balance)}
              tone={balance >= 0 ? 'neutral' : 'negative'}
              icon={<Wallet className="h-4 w-4 text-brand-700" />}
            />
            <StatCard
              label="Receitas do mês"
              value={money(summary.income)}
              tone="positive"
              icon={<TrendingUp className="h-4 w-4 text-positive" />}
            />
            <StatCard
              label="Despesas do mês"
              value={money(summary.expense)}
              tone="negative"
              icon={<TrendingDown className="h-4 w-4 text-negative" />}
            />
            <StatCard
              label="Dívidas em aberto"
              value={money(financeExtra.openDebts)}
              hint={
                financeExtra.upcomingBillsCount > 0
                  ? `${financeExtra.upcomingBillsCount} conta(s) nos próx. 7d (${money(financeExtra.upcomingBillsTotal)})`
                  : 'Nenhuma conta próxima em 7 dias'
              }
              tone={financeExtra.openDebts > 0 ? 'negative' : 'positive'}
              icon={<CreditCard className="h-4 w-4 text-slate-500" />}
            />
          </div>

          {financeExtra.hasBudgets && (
            <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Orçamento restante no mês</span>
                  <span className={`font-semibold tabular ${financeExtra.budgetRemaining >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {money(financeExtra.budgetRemaining)} ({financeExtra.budgetPct}% utilizado)
                  </span>
                </div>
                <ProgressBar
                  value={financeExtra.budgetPct}
                  tone={financeExtra.budgetPct >= 100 ? 'negative' : financeExtra.budgetPct >= 80 ? 'warn' : 'positive'}
                  size="sm"
                />
              </div>
              <Link to="/finance?tab=budgets" className="shrink-0 text-xs font-medium text-brand-700 hover:underline dark:text-brand-400">
                Ver orçamentos
              </Link>
            </Card>
          )}
        </div>
      )}

      {/* Produtividade, Hábitos, Estudos e Metas */}
      {(widgets.productivity || widgets.studyAndGoals) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {widgets.productivity && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Produtividade e Hábitos</h2>
                <Link to="/work" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-400">
                  Abrir tarefas
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Tarefas pendentes</p>
                  <p className="mt-1 text-lg font-semibold tabular text-slate-900 dark:text-slate-50">
                    {prodStats.pendingTasks}
                  </p>
                  {prodStats.overdueTasks > 0 && (
                    <p className="text-xs font-medium text-negative">{prodStats.overdueTasks} em atraso</p>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Hábitos hoje</p>
                  <p className="mt-1 text-lg font-semibold tabular text-slate-900 dark:text-slate-50">
                    {prodStats.habitsDoneToday}/{prodStats.activeHabits}
                  </p>
                  <p className="text-xs text-slate-400">
                    {prodStats.activeHabits === 0 ? 'Nenhum hábito ativo' : 'concluídos hoje'}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {widgets.studyAndGoals && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Estudos e Metas</h2>
                <Link to="/study" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-400">
                  Ver estudos
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Estudo (últimos 7 dias)</p>
                  <p className="mt-1 text-lg font-semibold tabular text-slate-900 dark:text-slate-50">
                    {(studyGoalStats.minutes7d / 60).toFixed(1)}h
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {studyGoalStats.nextExam
                      ? `Próx: ${studyGoalStats.nextExam.title} (${fmtDate(studyGoalStats.nextExam.dueDate)})`
                      : 'Sem avaliações próximas'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Metas ativas ({studyGoalStats.activeGoalsCount})</p>
                  <p className="mt-1 text-lg font-semibold tabular text-slate-900 dark:text-slate-50">
                    {studyGoalStats.avgProgress}%
                  </p>
                  <ProgressBar value={studyGoalStats.avgProgress} tone="positive" size="sm" />
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Grade de módulos */}
      {widgets.modules && (
        <div>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Módulos</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleModules.map((mod) => {
              const Icon = MODULE_ICONS[mod.id];
              return (
                <Link key={mod.id} to={mod.path} className="group block focus-ring rounded-2xl">
                  <Card className="flex h-full items-center gap-4 transition-all group-hover:border-slate-300 group-hover:shadow-pop dark:group-hover:border-slate-700">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${MODULE_ACCENT[mod.id]}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{mod.title}</h3>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{mod.description}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

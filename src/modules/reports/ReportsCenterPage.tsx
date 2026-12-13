import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bell, Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Button,
  Card,
  PageHeader,
  ProgressBar,
  Segmented,
  Spinner,
  StatCard,
  useToast,
} from '@/components/ui';
import { useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { addDaysISO, currentMonthKey, monthKey, shiftMonthKey, today } from '@/lib/dates';
import { computeDebt } from '@/lib/debts';
import { availableBalance, isReportableTransaction, monthSummary } from '@/lib/finance';
import { sum } from '@/lib/money';

type PeriodRange = '1m' | '3m' | '6m' | '12m';

export default function ReportsCenterPage() {
  const { money, monthShort, month } = useFormat();
  const toast = useToast();
  const [period, setPeriod] = useState<PeriodRange>('6m');

  const accounts = useList('accounts');
  const transactions = useList('transactions');
  const transfers = useList('financialTransfers');
  const debts = useList('debts');
  const debtPayments = useList('debtPayments');
  const tasks = useList('tasks');
  const workTasks = useList('workTasks');
  const studySessions = useList('studySessions');
  const goals = useList('goals');
  const habits = useList('habits');
  const habitLogs = useList('habitLogs');

  const todayIso = today();
  const currentMonth = currentMonthKey();
  const monthCount = period === '1m' ? 1 : period === '3m' ? 3 : period === '6m' ? 6 : 12;

  const monthlySeries = useMemo(() => {
    if (!transactions) return [];
    const list: { key: string; label: string; receitas: number; despesas: number; incomeCents: number; expenseCents: number }[] = [];
    for (let i = monthCount - 1; i >= 0; i--) {
      const k = shiftMonthKey(currentMonth, -i);
      const s = monthSummary(transactions, k);
      list.push({
        key: k,
        label: monthShort(k),
        receitas: s.income / 100,
        despesas: s.expense / 100,
        incomeCents: s.income,
        expenseCents: s.expense,
      });
    }
    return list;
  }, [transactions, monthCount, currentMonth, monthShort]);

  const metrics = useMemo(() => {
    if (!accounts || !transactions || !debts || !debtPayments || !tasks || !workTasks || !studySessions || !goals || !habits || !habitLogs) {
      return null;
    }
    const netBalance = availableBalance(accounts, transactions, todayIso, transfers ?? []);
    const openDebts = sum(debts.map((d) => computeDebt(d, debtPayments, todayIso).outstanding));
    const netWorth = netBalance - openDebts;

    const totalIncome = sum(monthlySeries.map((m) => m.incomeCents));
    const totalExpense = sum(monthlySeries.map((m) => m.expenseCents));
    const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;

    const allTasks = [
      ...tasks.map((t) => ({ done: t.status === 'done', due: t.dueDate })),
      ...workTasks.map((w) => ({ done: w.status === 'done', due: w.dueDate })),
    ];
    const completedTasks = allTasks.filter((t) => t.done).length;
    const overdueTasks = allTasks.filter((t) => !t.done && t.due && t.due < todayIso).length;

    const minMonth = monthlySeries[0]?.key ?? currentMonth;
    const studyMinutes = sum(
      studySessions.filter((s) => monthKey(s.date) >= minMonth).map((s) => s.minutes),
    );

    const completedGoals = goals.filter((g) => g.completed).length;
    const activeHabits = habits.filter((h) => !h.archived);
    const last7Start = addDaysISO(todayIso, -6);
    let habitHits = 0;
    const habitPossible = activeHabits.length * 7;
    for (const h of activeHabits) {
      for (const l of habitLogs) {
        if (l.habitId === h.id && l.date >= last7Start && l.date <= todayIso && l.completed) {
          habitHits += 1;
        }
      }
    }
    const habitConsistency = habitPossible > 0 ? Math.min(100, Math.round((habitHits / habitPossible) * 100)) : 0;

    return {
      netBalance,
      openDebts,
      netWorth,
      totalIncome,
      totalExpense,
      savingsRate,
      totalTasks: allTasks.length,
      completedTasks,
      overdueTasks,
      studyHours: (studyMinutes / 60).toFixed(1),
      completedGoals,
      totalGoals: goals.length,
      habitConsistency,
    };
  }, [accounts, transactions, transfers, debts, debtPayments, tasks, workTasks, studySessions, goals, habits, habitLogs, monthlySeries, todayIso, currentMonth]);

  if (!metrics) return <Spinner />;

  const exportCsv = () => {
    const rows = [
      ['Mês', 'Receitas (BRL)', 'Despesas (BRL)', 'Saldo (BRL)'],
      ...monthlySeries.map((m) => [
        month(m.key),
        (m.incomeCents / 100).toFixed(2),
        (m.expenseCents / 100).toFixed(2),
        ((m.incomeCents - m.expenseCents) / 100).toFixed(2),
      ]),
    ];
    downloadTextFile(`relatorio-consolidado-${todayIso}.csv`, toCSV(rows));
    toast.success('Relatório CSV exportado!');
  };

  const exportExcel = () => {
    const reportable = (transactions ?? []).filter(isReportableTransaction).slice(0, 500);
    const tableRows = reportable
      .map(
        (t) =>
          `<tr><td>${t.date}</td><td>${t.type === 'income' ? 'Receita' : 'Despesa'}</td><td>${t.description.replace(/</g, '&lt;')}</td><td>${(t.amount / 100).toFixed(2)}</td><td>${t.paid ? 'Pago' : 'Pendente'}</td></tr>`,
      )
      .join('');
    const html = `<html><head><meta charset="utf-8" /></head><body><table><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Valor</th><th>Status</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
    downloadTextFile(`relatorio-organizze-${todayIso}.xls`, html, 'application/vnd.ms-excel;charset=utf-8');
    toast.success('Planilha Excel exportada!');
  };

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      toast.info('Notificações do navegador não são suportadas aqui.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Organizze Life', { body: 'Notificações ativadas com sucesso para lembretes e prazos!' });
      toast.success('Notificações do navegador ativadas!');
    } else {
      toast.info('Permissão de notificações não concedida.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Relatórios"
        subtitle="Análise unificada de finanças, patrimônio, produtividade, estudos, metas e hábitos"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={<Bell className="h-4 w-4" />} onClick={() => void enableBrowserNotifications()}>
              Ativar alertas
            </Button>
            <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>
              CSV
            </Button>
            <Button variant="secondary" size="sm" icon={<FileSpreadsheet className="h-4 w-4" />} onClick={exportExcel}>
              Excel
            </Button>
            <Button size="sm" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
              PDF / Imprimir
            </Button>
          </div>
        }
      />

      <div className="flex justify-end">
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: '1m', label: 'Mês atual' },
            { value: '3m', label: '3 meses' },
            { value: '6m', label: '6 meses' },
            { value: '12m', label: '12 meses' },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Patrimônio líquido"
          value={money(metrics.netWorth)}
          hint={`Saldo ${money(metrics.netBalance)} - Dívidas ${money(metrics.openDebts)}`}
          tone={metrics.netWorth >= 0 ? 'positive' : 'negative'}
        />
        <StatCard
          label="Taxa de poupança"
          value={`${metrics.savingsRate}%`}
          hint={`Receitas ${money(metrics.totalIncome)}`}
          tone={metrics.savingsRate >= 15 ? 'positive' : 'neutral'}
        />
        <StatCard
          label="Tarefas concluídas"
          value={`${metrics.completedTasks}/${metrics.totalTasks}`}
          hint={metrics.overdueTasks > 0 ? `${metrics.overdueTasks} em atraso` : 'Sem atrasos'}
        />
        <StatCard
          label="Estudos e Hábitos"
          value={`${metrics.studyHours}h`}
          hint={`Consistência hábitos (7d): ${metrics.habitConsistency}%`}
        />
      </div>

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-50">
          Fluxo financeiro comparativo ({monthCount} {monthCount === 1 ? 'mês' : 'meses'})
        </h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
              <Tooltip formatter={(v: number) => money(Math.round(v * 100))} />
              <Bar dataKey="receitas" name="Receitas" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="despesas" name="Despesas" fill="#dc4b4b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Desempenho de Metas</h3>
          <p className="text-xs text-slate-500">
            {metrics.completedGoals} de {metrics.totalGoals} meta(s) concluída(s)
          </p>
          <ProgressBar
            value={metrics.totalGoals > 0 ? Math.round((metrics.completedGoals / metrics.totalGoals) * 100) : 0}
            tone="positive"
          />
        </Card>
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Consistência de Hábitos (7 dias)</h3>
          <p className="text-xs text-slate-500">{metrics.habitConsistency}% de cumprimento semanal</p>
          <ProgressBar value={metrics.habitConsistency} tone={metrics.habitConsistency >= 70 ? 'positive' : 'brand'} />
        </Card>
      </div>
    </div>
  );
}

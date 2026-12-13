import { useMemo } from 'react';
import { useList } from '@/data/api';
import { addDaysISO, today } from '@/lib/dates';
import { computeDebt } from '@/lib/debts';

export interface LiveAlert {
  id: string;
  tone: 'negative' | 'warn' | 'brand';
  title: string;
  message: string;
  to: string;
}

/**
 * Gera alertas contextuais reais a partir dos registros do banco do usuario.
 * Nunca fabrica metricas ou notificacoes ficticias.
 */
export function useLiveAlerts(): LiveAlert[] {
  const transactions = useList('transactions');
  const debts = useList('debts');
  const debtPayments = useList('debtPayments');
  const assessments = useList('assessments');
  const goals = useList('goals');

  return useMemo(() => {
    const todayIso = today();
    const soonIso = addDaysISO(todayIso, 3);
    const alerts: LiveAlert[] = [];

    if (transactions) {
      const overdueBills = transactions.filter((t) => t.type === 'expense' && !t.paid && t.date < todayIso);
      if (overdueBills.length > 0) {
        alerts.push({
          id: 'overdue-bills',
          tone: 'negative',
          title: `${overdueBills.length} despesa(s) em atraso`,
          message: `Mais antiga: ${overdueBills[0].description}`,
          to: '/finance',
        });
      }

      const dueSoon = transactions.filter((t) => t.type === 'expense' && !t.paid && t.date >= todayIso && t.date <= soonIso);
      if (dueSoon.length > 0) {
        alerts.push({
          id: 'due-soon-bills',
          tone: 'warn',
          title: `${dueSoon.length} conta(s) vencem nos próximos 3 dias`,
          message: dueSoon
            .slice(0, 2)
            .map((t) => t.description)
            .join(', '),
          to: '/finance',
        });
      }
    }

    if (debts && debtPayments) {
      const overdueDebts = debts.filter((d) => computeDebt(d, debtPayments, todayIso).status === 'overdue');
      if (overdueDebts.length > 0) {
        alerts.push({
          id: 'overdue-debts',
          tone: 'negative',
          title: `${overdueDebts.length} dívida(s) atrasada(s)`,
          message: overdueDebts.map((d) => d.creditor).slice(0, 2).join(', '),
          to: '/debts',
        });
      }
    }

    if (assessments) {
      const upcomingExams = assessments.filter((a) => !a.done && a.dueDate >= todayIso && a.dueDate <= soonIso);
      if (upcomingExams.length > 0) {
        alerts.push({
          id: 'upcoming-assessments',
          tone: 'brand',
          title: `${upcomingExams.length} prova(s)/prazo(s) em breve`,
          message: upcomingExams[0].title,
          to: '/study',
        });
      }
    }

    if (goals) {
      const overdueGoals = goals.filter((g) => !g.completed && g.deadline && g.deadline < todayIso);
      if (overdueGoals.length > 0) {
        alerts.push({
          id: 'overdue-goals',
          tone: 'warn',
          title: `${overdueGoals.length} meta(s) com prazo vencido`,
          message: overdueGoals[0].title,
          to: '/goals',
        });
      }
    }

    return alerts;
  }, [transactions, debts, debtPayments, assessments, goals]);
}

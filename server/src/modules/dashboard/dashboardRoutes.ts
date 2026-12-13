import { Router } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';

async function safeSelect<T>(sb: SupabaseClient, table: string, userId: string): Promise<T[]> {
  const { data, error } = await sb.from(table).select('*').eq('user_id', userId);
  if (error) return [];
  return (data ?? []) as T[];
}

export function createDashboardRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const sb = req.auth!.supabase;
      const userId = req.auth!.userId;
      const todayIso = new Date().toISOString().slice(0, 10);
      const currentMonth = todayIso.slice(0, 7);

      const [accounts, transactions, debts, debtPayments, tasks, goals, habits, habitLogs, studySessions] =
        await Promise.all([
          safeSelect<Record<string, unknown>>(sb, 'accounts', userId),
          safeSelect<Record<string, unknown>>(sb, 'transactions', userId),
          safeSelect<Record<string, unknown>>(sb, 'debts', userId),
          safeSelect<Record<string, unknown>>(sb, 'debt_payments', userId),
          safeSelect<Record<string, unknown>>(sb, 'tasks', userId),
          safeSelect<Record<string, unknown>>(sb, 'goals', userId),
          safeSelect<Record<string, unknown>>(sb, 'habits', userId),
          safeSelect<Record<string, unknown>>(sb, 'habit_logs', userId),
          safeSelect<Record<string, unknown>>(sb, 'study_sessions', userId),
        ]);

      const activeAccounts = accounts.filter((a) => !a.archived);
      const initialBalance = activeAccounts.reduce((acc, a) => acc + Number(a.initial_balance ?? 0), 0);

      let availableBalance = initialBalance;
      let monthlyIncome = 0;
      let monthlyExpenses = 0;
      let pendingBills = 0;

      for (const tx of transactions) {
        const amount = Number(tx.amount ?? 0);
        const date = String(tx.date ?? '');
        const paid = Boolean(tx.paid);
        const type = String(tx.type ?? '');
        const isInvPay = Boolean(tx.is_invoice_payment);

        if (paid && date <= todayIso) {
          availableBalance += type === 'income' ? amount : -amount;
        }
        if (date.startsWith(currentMonth) && !isInvPay) {
          if (type === 'income') monthlyIncome += amount;
          else monthlyExpenses += amount;
        }
        if (!paid && type === 'expense' && date >= todayIso) {
          pendingBills += 1;
        }
      }

      const paidByDebt = new Map<string, number>();
      for (const p of debtPayments) {
        const dId = String(p.debt_id ?? '');
        paidByDebt.set(dId, (paidByDebt.get(dId) ?? 0) + Number(p.amount ?? 0));
      }
      const outstandingDebts = debts.reduce((acc, d) => {
        const start = Number(d.starting_balance ?? 0);
        const paid = paidByDebt.get(String(d.id ?? '')) ?? 0;
        return acc + Math.max(0, start - paid);
      }, 0);

      const tasksToday = tasks.filter((t) => String(t.due_date ?? '') === todayIso);
      const completedTasks = tasks.filter((t) => t.status === 'done').length;
      const overdueTasks = tasks.filter((t) => t.status !== 'done' && t.status !== 'canceled' && Boolean(t.due_date) && String(t.due_date) < todayIso).length;

      const activeGoals = goals.filter((g) => !g.completed).length;
      const completedGoals = goals.filter((g) => Boolean(g.completed)).length;

      const activeHabits = habits.filter((h) => !h.archived);
      const habitsCompletedToday = habitLogs.filter((l) => String(l.date ?? '') === todayIso && Boolean(l.completed)).length;

      const sevenDaysAgo = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);
      const studyMinutesLast7Days = studySessions
        .filter((s) => String(s.date ?? '') >= sevenDaysAgo)
        .reduce((acc, s) => acc + Number(s.minutes ?? 0), 0);

      res.json({
        data: {
          generatedAt: new Date().toISOString(),
          month: currentMonth,
          finance: {
            availableBalance,
            monthlyIncome,
            monthlyExpenses,
            monthlyBalance: monthlyIncome - monthlyExpenses,
            outstandingDebts,
            pendingBills,
          },
          productivity: {
            totalTasks: tasks.length,
            tasksToday: tasksToday.length,
            completedTasks,
            overdueTasks,
          },
          studies: {
            minutesLast7Days: studyMinutesLast7Days,
          },
          goals: {
            active: activeGoals,
            completed: completedGoals,
          },
          habits: {
            totalActive: activeHabits.length,
            completedToday: habitsCompletedToday,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

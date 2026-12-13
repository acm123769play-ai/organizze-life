import { Router } from 'express';
import { z } from 'zod';
import { validateQuery } from '../../middlewares/validate.js';

const reportQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function createReportsRouter(): Router {
  const router = Router();

  router.get('/summary', validateQuery(reportQuerySchema), async (req, res, next) => {
    try {
      const sb = req.auth!.supabase;
      const userId = req.auth!.userId;
      const from = typeof req.query.from === 'string' ? req.query.from : `${new Date().toISOString().slice(0, 7)}-01`;
      const to = typeof req.query.to === 'string' ? req.query.to : '9999-12-31';

      const [txRes, studyRes, goalRes] = await Promise.all([
        sb.from('transactions').select('type, amount, date, paid, is_invoice_payment').eq('user_id', userId).gte('date', from).lte('date', to),
        sb.from('study_sessions').select('minutes, date').eq('user_id', userId).gte('date', from).lte('date', to),
        sb.from('goals').select('completed, progress').eq('user_id', userId),
      ]);

      const txs = (txRes.data ?? []) as Array<Record<string, unknown>>;
      let income = 0;
      let expenses = 0;
      for (const t of txs) {
        if (t.is_invoice_payment) continue;
        const amt = Number(t.amount ?? 0);
        if (t.type === 'income') income += amt;
        else expenses += amt;
      }

      const studyMinutes = ((studyRes.data ?? []) as Array<Record<string, unknown>>).reduce(
        (acc, s) => acc + Number(s.minutes ?? 0),
        0,
      );
      const goals = (goalRes.data ?? []) as Array<Record<string, unknown>>;
      const completedGoals = goals.filter((g) => Boolean(g.completed)).length;

      res.json({
        data: {
          period: { from, to },
          finance: {
            income,
            expenses,
            balance: income - expenses,
            savingsRatePct: income > 0 ? Math.round(((income - expenses) / income) * 100) : 0,
            transactionCount: txs.length,
          },
          studies: {
            totalMinutes: studyMinutes,
          },
          goals: {
            total: goals.length,
            completed: completedGoals,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../middlewares/validate.js';
import { fromDbRow, toDbRow } from '../../repositories/crudRepository.js';
import { AppError } from '../../middlewares/errorHandler.js';

const settingsPatchSchema = z.object({
  currency: z.string().min(3).max(5).optional(),
  locale: z.string().min(2).max(15).optional(),
  dateFormat: z.enum(['dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']).optional(),
  timeFormat: z.enum(['24h', '12h']).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
  modules: z.array(z.object({ id: z.string(), visible: z.boolean() })).optional(),
  moduleLabels: z.record(z.object({ title: z.string().optional(), description: z.string().optional() })).optional(),
  notificationsEnabled: z.boolean().optional(),
  aiPermissions: z
    .object({
      finance: z.boolean(),
      tasks: z.boolean(),
      study: z.boolean(),
      goals: z.boolean(),
      habits: z.boolean(),
      notes: z.boolean(),
    })
    .optional(),
});

export function createSettingsRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const { data, error } = await req.auth!.supabase
        .from('settings')
        .select('*')
        .eq('user_id', req.auth!.userId)
        .maybeSingle();
      if (error) throw new AppError(400, error.message, 'DB_QUERY_ERROR');
      res.json({ data: data ? fromDbRow(data as Record<string, unknown>) : null });
    } catch (err) {
      next(err);
    }
  });

  router.put('/', validateBody(settingsPatchSchema), async (req, res, next) => {
    try {
      const payload = toDbRow({
        ...(req.body as Record<string, unknown>),
        userId: req.auth!.userId,
        updatedAt: new Date().toISOString(),
      });
      const { data, error } = await req.auth!.supabase
        .from('settings')
        .upsert(payload, { onConflict: 'user_id' })
        .select('*')
        .single();
      if (error) throw new AppError(400, error.message, 'DB_UPDATE_ERROR');
      res.json({ data: fromDbRow(data as Record<string, unknown>) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

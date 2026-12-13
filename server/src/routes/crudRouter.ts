import { Router } from 'express';
import { z, type ZodObject, type ZodRawShape } from 'zod';
import { validateBody } from '../middlewares/validate.js';
import { CrudService } from '../services/crudService.js';

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  search: z.string().optional(),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
});

export interface CrudRouteConfig<T extends ZodRawShape> {
  tableName: string;
  createSchema: ZodObject<T>;
  searchColumns?: string[];
  filterableColumns?: string[];
  defaultSortBy?: string;
}

export function createCrudRouter<T extends ZodRawShape>(config: CrudRouteConfig<T>): Router {
  const router = Router();
  const service = new CrudService(config.tableName);
  const updateSchema = config.createSchema.partial();

  router.get('/', async (req, res, next) => {
    try {
      const parsed = listQuerySchema.parse(req.query);
      const filters: Record<string, string> = {};
      for (const col of config.filterableColumns ?? []) {
        const val = req.query[col];
        if (typeof val === 'string' && val.trim() !== '') {
          filters[col] = val.trim();
        }
      }
      const result = await service.list(req.auth!.supabase, req.auth!.userId, {
        page: parsed.page,
        pageSize: parsed.pageSize,
        search: parsed.search,
        searchColumns: config.searchColumns,
        sortBy: parsed.sortBy || config.defaultSortBy || 'createdAt',
        sortDir: parsed.sortDir,
        filters,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const data = await service.getById(req.auth!.supabase, req.auth!.userId, String(req.params.id));
      res.json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(config.createSchema), async (req, res, next) => {
    try {
      const data = await service.create(req.auth!.supabase, req.auth!.userId, req.body as Record<string, unknown>);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateBody(updateSchema), async (req, res, next) => {
    try {
      const data = await service.update(
        req.auth!.supabase,
        req.auth!.userId,
        String(req.params.id),
        req.body as Record<string, unknown>,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      await service.remove(req.auth!.supabase, req.auth!.userId, String(req.params.id));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

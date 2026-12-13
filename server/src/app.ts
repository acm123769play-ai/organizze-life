import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { openApiSpec } from './config/openapi.js';
import { createAuthMiddleware, type TokenVerifier } from './middlewares/auth.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { createCrudRouter } from './routes/crudRouter.js';
import {
  accountSchema,
  assessmentSchema,
  budgetSchema,
  calendarEventSchema,
  categorySchema,
  creditCardSchema,
  debtPaymentSchema,
  debtSchema,
  financialGoalSchema,
  flashcardSchema,
  goalSchema,
  habitLogSchema,
  habitSchema,
  invoiceSchema,
  languageEntrySchema,
  noteFolderSchema,
  noteSchema,
  notificationSchema,
  promptSchema,
  routineLogSchema,
  routineSchema,
  studyPlanSchema,
  studyScheduleSchema,
  studySessionSchema,
  subjectSchema,
  taskSchema,
  topicSchema,
  transactionSchema,
  transferSchema,
  workTaskSchema,
  workTimeEntrySchema,
} from './schemas/domainSchemas.js';
import { createDashboardRouter } from './modules/dashboard/dashboardRoutes.js';
import { createReportsRouter } from './modules/reports/reportsRoutes.js';
import { createAiRouter } from './modules/ai/aiRoutes.js';
import { createSettingsRouter } from './modules/settings/settingsRoutes.js';

export interface CreateAppOptions {
  tokenVerifier?: TokenVerifier;
  disableRateLimit?: boolean;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          cb(null, true);
          return;
        }
        cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  if (!options.disableRateLimit) {
    app.use(
      '/api/',
      rateLimit({
        windowMs: 60_000,
        limit: 180,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
          error: {
            code: 'RATE_LIMITED',
            message: 'Muitas requisicoes em pouco tempo. Tente novamente em instantes.',
          },
        },
      }),
    );
  }

  // Log estruturado de requisicoes
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP request', {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  // Endpoints publicos
  const v1 = express.Router();

  v1.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'organizze-life-api',
      version: '1.0.0',
      environment: env.NODE_ENV,
      supabaseConfigured: env.isSupabaseReady,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  v1.get('/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  v1.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Rotas autenticadas (JWT Supabase + RLS)
  const requireAuth = createAuthMiddleware(options.tokenVerifier);
  v1.use(requireAuth);

  v1.get('/auth/me', (req, res) => {
    res.json({
      data: {
        userId: req.auth!.userId,
        email: req.auth!.email,
      },
    });
  });

  // Modulos compostos
  v1.use('/dashboard', createDashboardRouter());
  v1.use('/reports', createReportsRouter());
  v1.use('/ai', createAiRouter());
  v1.use('/settings', createSettingsRouter());

  // Financeiro
  v1.use('/accounts', createCrudRouter({ tableName: 'accounts', createSchema: accountSchema, searchColumns: ['name'], filterableColumns: ['type'] }));
  v1.use('/categories', createCrudRouter({ tableName: 'categories', createSchema: categorySchema, searchColumns: ['name'], filterableColumns: ['kind'] }));
  v1.use('/transactions', createCrudRouter({ tableName: 'transactions', createSchema: transactionSchema, searchColumns: ['description', 'notes'], filterableColumns: ['type', 'categoryId', 'accountId', 'creditCardId'], defaultSortBy: 'date' }));
  v1.use('/credit-cards', createCrudRouter({ tableName: 'credit_cards', createSchema: creditCardSchema, searchColumns: ['name', 'institution'] }));
  v1.use('/invoices', createCrudRouter({ tableName: 'credit_card_invoices', createSchema: invoiceSchema, filterableColumns: ['cardId', 'month', 'status'] }));
  v1.use('/budgets', createCrudRouter({ tableName: 'budgets', createSchema: budgetSchema, filterableColumns: ['month', 'categoryId'] }));
  v1.use('/transfers', createCrudRouter({ tableName: 'financial_transfers', createSchema: transferSchema, defaultSortBy: 'date' }));
  v1.use('/financial-goals', createCrudRouter({ tableName: 'financial_goals', createSchema: financialGoalSchema, searchColumns: ['title'] }));
  v1.use('/debts', createCrudRouter({ tableName: 'debts', createSchema: debtSchema, searchColumns: ['creditor', 'description'] }));
  v1.use('/debt-payments', createCrudRouter({ tableName: 'debt_payments', createSchema: debtPaymentSchema, filterableColumns: ['debtId'], defaultSortBy: 'date' }));

  // Produtividade e Agenda
  v1.use('/tasks', createCrudRouter({ tableName: 'tasks', createSchema: taskSchema, searchColumns: ['title', 'description', 'tags'], filterableColumns: ['status', 'priority', 'quadrant'], defaultSortBy: 'dueDate' }));
  v1.use('/routines', createCrudRouter({ tableName: 'routines', createSchema: routineSchema, searchColumns: ['name'], filterableColumns: ['period'] }));
  v1.use('/routine-logs', createCrudRouter({ tableName: 'routine_logs', createSchema: routineLogSchema, filterableColumns: ['routineId', 'date'], defaultSortBy: 'date' }));
  v1.use('/calendar', createCrudRouter({ tableName: 'events', createSchema: calendarEventSchema, searchColumns: ['title', 'notes'], filterableColumns: ['date', 'kind'], defaultSortBy: 'date' }));

  // Estudos
  v1.use('/study-plans', createCrudRouter({ tableName: 'study_plans', createSchema: studyPlanSchema, searchColumns: ['name', 'description'] }));
  v1.use('/subjects', createCrudRouter({ tableName: 'subjects', createSchema: subjectSchema, filterableColumns: ['planId'], searchColumns: ['name'] }));
  v1.use('/topics', createCrudRouter({ tableName: 'topics', createSchema: topicSchema, filterableColumns: ['planId', 'subjectId'], searchColumns: ['title'] }));
  v1.use('/study-sessions', createCrudRouter({ tableName: 'study_sessions', createSchema: studySessionSchema, filterableColumns: ['planId', 'subjectId'], defaultSortBy: 'date' }));
  v1.use('/study-schedules', createCrudRouter({ tableName: 'study_schedules', createSchema: studyScheduleSchema, filterableColumns: ['planId'] }));
  v1.use('/assessments', createCrudRouter({ tableName: 'assessments', createSchema: assessmentSchema, filterableColumns: ['planId', 'type'], defaultSortBy: 'dueDate' }));
  v1.use('/flashcards', createCrudRouter({ tableName: 'flashcards', createSchema: flashcardSchema, filterableColumns: ['planId', 'subjectId'], searchColumns: ['front', 'back'] }));
  v1.use('/languages', createCrudRouter({ tableName: 'language_entries', createSchema: languageEntrySchema, filterableColumns: ['language', 'kind'], searchColumns: ['term', 'translation'] }));

  // Metas e Habitos
  v1.use('/goals', createCrudRouter({ tableName: 'goals', createSchema: goalSchema, searchColumns: ['title', 'description'], filterableColumns: ['priority', 'term'] }));
  v1.use('/habits', createCrudRouter({ tableName: 'habits', createSchema: habitSchema, searchColumns: ['name', 'category'], filterableColumns: ['frequency', 'polarity'] }));
  v1.use('/habit-logs', createCrudRouter({ tableName: 'habit_logs', createSchema: habitLogSchema, filterableColumns: ['habitId', 'date'], defaultSortBy: 'date' }));

  // Notas, Prompts e Trabalho
  v1.use('/note-folders', createCrudRouter({ tableName: 'note_folders', createSchema: noteFolderSchema, searchColumns: ['name'] }));
  v1.use('/notes', createCrudRouter({ tableName: 'notes', createSchema: noteSchema, searchColumns: ['title', 'content', 'tags'], filterableColumns: ['folderId'] }));
  v1.use('/prompts', createCrudRouter({ tableName: 'work_prompts', createSchema: promptSchema, searchColumns: ['title', 'content', 'project', 'tags'], filterableColumns: ['kind', 'status', 'category'] }));
  v1.use('/work-tasks', createCrudRouter({ tableName: 'work_tasks', createSchema: workTaskSchema, searchColumns: ['title', 'project'], filterableColumns: ['status', 'priority'] }));
  v1.use('/work-time-entries', createCrudRouter({ tableName: 'work_time_entries', createSchema: workTimeEntrySchema, searchColumns: ['activity', 'project'], defaultSortBy: 'date' }));

  // Notificacoes e Auditoria
  v1.use('/notifications', createCrudRouter({ tableName: 'notifications', createSchema: notificationSchema, filterableColumns: ['kind'] }));

  app.use('/api/v1', v1);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

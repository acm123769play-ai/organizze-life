import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato AAAA-MM-DD');
const isoMonth = z.string().regex(/^\d{4}-\d{2}$/, 'Mes deve estar no formato AAAA-MM');
const timeHHMM = z.string().regex(/^\d{2}:\d{2}$/, 'Horario deve estar no formato HH:mm');
const nonNegativeCents = z.number().int().min(0);
const positiveCents = z.number().int().positive('Valor deve ser maior que zero');

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Nome obrigatorio').max(120),
  type: z.enum(['checking', 'savings', 'cash', 'credit', 'investment', 'other']),
  initialBalance: z.number().int(),
  color: z.string().min(4).max(20).default('#2550eb'),
  archived: z.boolean().optional().default(false),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['income', 'expense', 'goal', 'event']),
  color: z.string().min(4).max(20).default('#2550eb'),
  parentId: z.string().nullable().optional(),
  description: z.string().max(240).optional(),
});

export const transactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  description: z.string().trim().min(1, 'Descricao obrigatoria').max(200),
  amount: positiveCents,
  date: isoDate,
  dueDate: isoDate.nullable().optional(),
  categoryId: z.string().nullable().optional(),
  subcategoryId: z.string().nullable().optional(),
  accountId: z.string().nullable().optional(),
  creditCardId: z.string().nullable().optional(),
  invoiceMonth: isoMonth.nullable().optional(),
  isInvoicePayment: z.boolean().optional().default(false),
  essential: z.boolean().optional().default(true),
  tags: z.string().max(200).optional(),
  transferId: z.string().nullable().optional(),
  paymentMethod: z.enum(['cash', 'debit', 'credit', 'pix', 'transfer', 'boleto', 'other']).default('pix'),
  notes: z.string().max(1000).optional(),
  paid: z.boolean().default(true),
  groupId: z.string().nullable().optional(),
  groupKind: z.enum(['recurring', 'installment']).nullable().optional(),
  groupIndex: z.number().int().min(1).optional(),
  groupTotal: z.number().int().min(1).optional(),
  debtPaymentId: z.string().nullable().optional(),
});

export const creditCardSchema = z.object({
  name: z.string().trim().min(1).max(100),
  institution: z.string().max(100).optional(),
  brand: z.string().max(40).optional(),
  creditLimit: nonNegativeCents,
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  color: z.string().min(4).max(20).default('#1e3a8a'),
  archived: z.boolean().optional().default(false),
});

export const invoiceSchema = z.object({
  cardId: z.string().min(1),
  month: isoMonth,
  status: z.enum(['open', 'closed', 'paid']).default('open'),
  paidAmount: nonNegativeCents.default(0),
  paidAt: isoDate.nullable().optional(),
  paymentTransactionId: z.string().nullable().optional(),
});

export const budgetSchema = z.object({
  month: isoMonth,
  categoryId: z.string().min(1),
  limitAmount: positiveCents,
  alertPercent: z.number().int().min(1).max(100).default(80),
  notes: z.string().max(500).optional(),
});

export const transferSchema = z.object({
  fromAccountId: z.string().min(1),
  toAccountId: z.string().min(1),
  amount: positiveCents,
  date: isoDate,
  description: z.string().max(200).optional(),
});

export const financialGoalSchema = z.object({
  title: z.string().trim().min(1).max(140),
  kind: z.enum(['emergency', 'savings', 'purchase', 'travel', 'asset', 'custom']).default('savings'),
  targetAmount: positiveCents,
  currentAmount: nonNegativeCents.default(0),
  monthlyContribution: nonNegativeCents.default(0),
  deadline: isoDate.nullable().optional(),
  color: z.string().default('#16a34a'),
  notes: z.string().max(1000).optional(),
  completed: z.boolean().default(false),
});

export const debtSchema = z.object({
  creditor: z.string().trim().min(1).max(140),
  description: z.string().max(300).optional(),
  originalAmount: positiveCents,
  startingBalance: nonNegativeCents,
  interestRate: z.number().min(0).max(100).nullable().optional(),
  totalInstallments: z.number().int().min(1).max(600),
  installmentAmount: positiveCents,
  firstDueDate: isoDate,
  notes: z.string().max(1000).optional(),
});

export const debtPaymentSchema = z.object({
  debtId: z.string().min(1),
  amount: positiveCents,
  date: isoDate,
  note: z.string().max(300).optional(),
  transactionId: z.string().nullable().optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  category: z.string().max(80).optional(),
  tags: z.string().max(200).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  quadrant: z.enum(['q1', 'q2', 'q3', 'q4']).default('q2'),
  status: z.enum(['not_started', 'in_progress', 'waiting', 'done', 'canceled']).default('not_started'),
  startDate: isoDate.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  startTime: timeHHMM.nullable().optional(),
  endTime: timeHHMM.nullable().optional(),
  estimatedMinutes: z.number().int().min(1).nullable().optional(),
  actualMinutes: z.number().int().min(0).default(0),
  recurrence: z.string().max(40).nullable().optional(),
  subtasks: z.array(z.object({ id: z.string(), title: z.string(), done: z.boolean() })).default([]),
  linkedGoalId: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
});

export const routineSchema = z.object({
  name: z.string().trim().min(1).max(120),
  period: z.enum(['morning', 'work', 'study', 'exercise', 'evening', 'custom']).default('morning'),
  weekdays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  steps: z
    .array(
      z.object({
        id: z.string(),
        title: z.string().min(1),
        time: timeHHMM.optional(),
        durationMinutes: z.number().int().min(1).optional(),
      }),
    )
    .default([]),
  active: z.boolean().default(true),
});

export const routineLogSchema = z.object({
  routineId: z.string().min(1),
  date: isoDate,
  completedStepIds: z.array(z.string()).default([]),
  progress: z.number().int().min(0).max(100).default(0),
});

export const calendarEventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  date: isoDate,
  startTime: timeHHMM.optional(),
  endTime: timeHHMM.optional(),
  allDay: z.boolean().default(false),
  kind: z.enum(['task', 'appointment']).default('appointment'),
  categoryId: z.string().nullable().optional(),
  done: z.boolean().default(false),
  reminderMinutes: z.number().int().min(0).nullable().optional(),
  remindedAt: z.string().nullable().optional(),
  notes: z.string().max(1000).optional(),
});

export const studyPlanSchema = z.object({
  name: z.string().trim().min(1).max(140),
  description: z.string().max(500).optional(),
  color: z.string().default('#9333ea'),
  dailyTargetMinutes: z.number().int().min(0).default(60),
  weeklyTargetMinutes: z.number().int().min(0).default(300),
  notes: z.string().max(5000).optional(),
  archived: z.boolean().optional().default(false),
});

export const subjectSchema = z.object({
  planId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  color: z.string().default('#2550eb'),
  notes: z.string().max(2000).optional(),
});

export const topicSchema = z.object({
  planId: z.string().min(1),
  subjectId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
  order: z.number().int().default(0),
});

export const studySessionSchema = z.object({
  planId: z.string().min(1),
  subjectId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
  date: isoDate,
  minutes: z.number().int().positive(),
  notes: z.string().max(1000).optional(),
});

export const studyScheduleSchema = z.object({
  planId: z.string().min(1),
  subjectId: z.string().nullable().optional(),
  weekday: z.number().int().min(0).max(6),
  startTime: timeHHMM,
  endTime: timeHHMM,
});

export const assessmentSchema = z.object({
  planId: z.string().min(1),
  subjectId: z.string().nullable().optional(),
  type: z.enum(['assignment', 'exam', 'deadline']),
  title: z.string().trim().min(1).max(200),
  dueDate: isoDate,
  dueTime: timeHHMM.optional(),
  done: z.boolean().default(false),
  notes: z.string().max(1000).optional(),
});

export const flashcardSchema = z.object({
  planId: z.string().min(1),
  subjectId: z.string().nullable().optional(),
  front: z.string().trim().min(1).max(1000),
  back: z.string().trim().min(1).max(2000),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  intervalDays: z.number().int().min(1).default(1),
  nextReviewDate: isoDate,
  reviewsCount: z.number().int().min(0).default(0),
  correctCount: z.number().int().min(0).default(0),
});

export const languageEntrySchema = z.object({
  language: z.string().trim().min(1).max(60).default('Inglês'),
  kind: z.enum(['vocabulary', 'grammar', 'phrase']).default('vocabulary'),
  term: z.string().trim().min(1).max(200),
  translation: z.string().trim().min(1).max(300),
  example: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  mastered: z.boolean().default(false),
});

export const goalSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional(),
  categoryId: z.string().nullable().optional(),
  startDate: isoDate,
  deadline: isoDate.nullable().optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  term: z.enum(['short', 'medium', 'long']).default('medium'),
  progressMode: z.enum(['manual', 'subtasks']).default('subtasks'),
  progress: z.number().int().min(0).max(100).default(0),
  subtasks: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        done: z.boolean(),
        milestone: z.boolean(),
        dueDate: isoDate.nullable().optional(),
      }),
    )
    .default([]),
  notes: z.string().max(2000).optional(),
  completed: z.boolean().default(false),
  completedAt: z.string().nullable().optional(),
});

export const habitSchema = z.object({
  name: z.string().trim().min(1).max(140),
  description: z.string().max(400).optional(),
  polarity: z.enum(['positive', 'negative']).default('positive'),
  mode: z.enum(['boolean', 'numeric']).default('boolean'),
  frequency: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
  targetValue: z.number().int().min(1).default(1),
  unit: z.string().max(30).optional(),
  category: z.string().max(60).default('Saúde'),
  color: z.string().default('#16a34a'),
  startDate: isoDate,
  reminderTime: timeHHMM.nullable().optional(),
  archived: z.boolean().optional().default(false),
});

export const habitLogSchema = z.object({
  habitId: z.string().min(1),
  date: isoDate,
  value: z.number().int().min(0).default(1),
  completed: z.boolean().default(true),
  notes: z.string().max(400).optional(),
});

export const noteFolderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  color: z.string().default('#2550eb'),
  parentId: z.string().nullable().optional(),
});

export const noteSchema = z.object({
  folderId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  content: z.string().default(''),
  category: z.string().max(80).optional(),
  tags: z.string().max(200).optional(),
  favorite: z.boolean().default(false),
  archived: z.boolean().default(false),
  deletedAt: z.string().nullable().optional(),
  linkedEntityType: z.string().max(40).nullable().optional(),
  linkedEntityId: z.string().nullable().optional(),
  attachments: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        url: z.string(),
        kind: z.enum(['link', 'pdf', 'image', 'file']),
      }),
    )
    .default([]),
  versions: z.array(z.object({ savedAt: z.string(), title: z.string(), content: z.string() })).default([]),
});

export const promptSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(['prompt', 'ticket', 'spec']).default('prompt'),
  project: z.string().trim().min(1).max(100).default('Geral'),
  category: z.string().max(80).optional().default('Geral'),
  description: z.string().max(400).optional(),
  content: z.string().trim().min(1),
  status: z.enum(['draft', 'ready', 'in_progress', 'done']).default('ready'),
  tags: z.string().max(200).optional(),
  favorite: z.boolean().optional().default(false),
  variables: z.array(z.string()).optional().default([]),
  versions: z.array(z.object({ savedAt: z.string(), content: z.string() })).optional().default([]),
  usageCount: z.number().int().min(0).optional().default(0),
  lastUsedAt: z.string().nullable().optional(),
});

export const workTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  project: z.string().trim().min(1).max(100).default('Trabalho'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  dueDate: isoDate.nullable().optional(),
  status: z.enum(['pending', 'in_progress', 'done']).default('pending'),
});

export const workTimeEntrySchema = z.object({
  date: isoDate,
  activity: z.string().trim().min(1).max(200),
  project: z.string().max(100).optional(),
  startTime: timeHHMM,
  endTime: timeHHMM,
  minutes: z.number().int().positive(),
  notes: z.string().max(500).optional(),
});

export const notificationSchema = z.object({
  kind: z.string().min(1).max(60),
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(500),
  link: z.string().max(200).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  read: z.boolean().default(false),
  refKey: z.string().max(120).nullable().optional(),
});

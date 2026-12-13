import type {
  Account,
  AIConversation,
  AIMessage,
  AppNotification,
  Assessment,
  AuditLog,
  Budget,
  CalendarEvent,
  Category,
  CreditCard,
  CreditCardInvoice,
  Debt,
  DebtPayment,
  FinancialGoal,
  FinancialTransfer,
  Flashcard,
  Goal,
  Habit,
  HabitLog,
  LanguageEntry,
  Note,
  NoteFolder,
  Routine,
  RoutineLog,
  StudyPlan,
  StudySchedule,
  StudySession,
  Subject,
  Task,
  Topic,
  Transaction,
  WorkPrompt,
  WorkTask,
  WorkTimeEntry,
} from '@/types';

/**
 * Mapa centralizado de todas as entidades e suas tabelas no PostgreSQL (Supabase).
 * Evita duplicação entre api.ts, backup.ts e AuthContext.tsx.
 */
export interface EntityMap {
  accounts: Account;
  categories: Category;
  transactions: Transaction;
  creditCards: CreditCard;
  creditCardInvoices: CreditCardInvoice;
  budgets: Budget;
  financialTransfers: FinancialTransfer;
  financialGoals: FinancialGoal;
  debts: Debt;
  debtPayments: DebtPayment;
  studyPlans: StudyPlan;
  subjects: Subject;
  topics: Topic;
  studySessions: StudySession;
  studySchedules: StudySchedule;
  assessments: Assessment;
  flashcards: Flashcard;
  languageEntries: LanguageEntry;
  goals: Goal;
  tasks: Task;
  routines: Routine;
  routineLogs: RoutineLog;
  habits: Habit;
  habitLogs: HabitLog;
  noteFolders: NoteFolder;
  notes: Note;
  events: CalendarEvent;
  workPrompts: WorkPrompt;
  workTasks: WorkTask;
  workTimeEntries: WorkTimeEntry;
  aiConversations: AIConversation;
  aiMessages: AIMessage;
  notifications: AppNotification;
  auditLogs: AuditLog;
}

export type TableName = keyof EntityMap;

export const PG_TABLE: Record<TableName, string> = {
  accounts: 'accounts',
  categories: 'categories',
  transactions: 'transactions',
  creditCards: 'credit_cards',
  creditCardInvoices: 'credit_card_invoices',
  budgets: 'budgets',
  financialTransfers: 'financial_transfers',
  financialGoals: 'financial_goals',
  debts: 'debts',
  debtPayments: 'debt_payments',
  studyPlans: 'study_plans',
  subjects: 'subjects',
  topics: 'topics',
  studySessions: 'study_sessions',
  studySchedules: 'study_schedules',
  assessments: 'assessments',
  flashcards: 'flashcards',
  languageEntries: 'language_entries',
  goals: 'goals',
  tasks: 'tasks',
  routines: 'routines',
  routineLogs: 'routine_logs',
  habits: 'habits',
  habitLogs: 'habit_logs',
  noteFolders: 'note_folders',
  notes: 'notes',
  events: 'events',
  workPrompts: 'work_prompts',
  workTasks: 'work_tasks',
  workTimeEntries: 'work_time_entries',
  aiConversations: 'ai_conversations',
  aiMessages: 'ai_messages',
  notifications: 'notifications',
  auditLogs: 'audit_logs',
};

export const USER_TABLES = Object.keys(PG_TABLE) as TableName[];

/** Tabelas presentes desde o schema inicial v1 (sempre obrigatórias). */
export const CORE_V1_TABLES = new Set<TableName>([
  'accounts',
  'categories',
  'transactions',
  'debts',
  'debtPayments',
  'studyPlans',
  'subjects',
  'topics',
  'studySessions',
  'studySchedules',
  'assessments',
  'goals',
  'events',
  'workPrompts',
  'workTasks',
  'workTimeEntries',
]);

export const NULLABLE_DB_COLS = new Set([
  'parent_id',
  'category_id',
  'subcategory_id',
  'account_id',
  'credit_card_id',
  'invoice_month',
  'transfer_id',
  'group_id',
  'group_kind',
  'debt_payment_id',
  'transaction_id',
  'payment_transaction_id',
  'paid_at',
  'subject_id',
  'topic_id',
  'deadline',
  'start_date',
  'due_date',
  'start_time',
  'end_time',
  'estimated_minutes',
  'recurrence',
  'linked_goal_id',
  'completed_at',
  'reminder_minutes',
  'reminded_at',
  'reminder_time',
  'interest_rate',
  'folder_id',
  'deleted_at',
  'linked_entity_type',
  'linked_entity_id',
  'last_used_at',
  'action_payload',
  'link',
  'ref_key',
  'entity_id',
  'metadata',
]);

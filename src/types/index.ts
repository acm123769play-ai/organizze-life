// Core domain types for Organizze Life.
// Money is ALWAYS stored as integer cents to keep calculations exact.
// Dates are stored as 'yyyy-MM-dd' strings (local calendar dates); timestamps as ISO strings.

export type ID = string;

export interface BaseEntity {
  id: ID;
  userId: ID;
  createdAt: string;
  updatedAt: string;
}

/** Fields that the data layer fills automatically. */
export type NewEntity<T extends BaseEntity> = Omit<T, keyof BaseEntity>;

export interface User {
  id: ID;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  iterations: number;
  recoveryHash?: string;
  recoverySalt?: string;
  recoveryIterations?: number;
  createdAt: string;
}

// ---------- Finance ----------
export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'debit' | 'credit' | 'pix' | 'transfer' | 'boleto' | 'other';
export type AccountType = 'checking' | 'savings' | 'cash' | 'credit' | 'investment' | 'other';

export interface Account extends BaseEntity {
  name: string;
  type: AccountType;
  initialBalance: number; // cents
  color: string;
  archived?: boolean;
}

export type CategoryKind = 'income' | 'expense' | 'goal' | 'event';

export interface Category extends BaseEntity {
  name: string;
  kind: CategoryKind;
  color: string;
  parentId?: ID | null;
  description?: string;
}

export type TransactionGroupKind = 'recurring' | 'installment';

export interface Transaction extends BaseEntity {
  type: TransactionType;
  description: string;
  amount: number; // cents, always positive
  date: string; // yyyy-MM-dd
  dueDate?: string | null;
  categoryId?: ID | null;
  subcategoryId?: ID | null;
  accountId?: ID | null;
  creditCardId?: ID | null;
  invoiceMonth?: string | null; // yyyy-MM
  isInvoicePayment?: boolean;
  essential?: boolean;
  tags?: string;
  transferId?: ID | null;
  paymentMethod: PaymentMethod;
  notes?: string;
  /** false = scheduled / not yet paid (counts for forecasts, not current balance) */
  paid: boolean;
  groupId?: ID | null;
  groupKind?: TransactionGroupKind | null;
  groupIndex?: number;
  groupTotal?: number;
  debtPaymentId?: ID | null;
}

export interface CreditCard extends BaseEntity {
  name: string;
  institution?: string;
  brand?: string;
  creditLimit: number; // cents
  closingDay: number; // 1-31
  dueDay: number; // 1-31
  color: string;
  archived?: boolean;
}

export type InvoiceStatus = 'open' | 'closed' | 'paid';

export interface CreditCardInvoice extends BaseEntity {
  cardId: ID;
  month: string; // yyyy-MM
  status: InvoiceStatus;
  paidAmount: number; // cents
  paidAt?: string | null;
  paymentTransactionId?: ID | null;
}

export interface Budget extends BaseEntity {
  month: string; // yyyy-MM
  categoryId: ID;
  limitAmount: number; // cents
  alertPercent: number; // 1-100
  notes?: string;
}

export interface FinancialTransfer extends BaseEntity {
  fromAccountId: ID;
  toAccountId: ID;
  amount: number; // cents
  date: string;
  description?: string;
}

export type FinancialGoalKind = 'emergency' | 'savings' | 'purchase' | 'travel' | 'asset' | 'custom';

export interface FinancialGoal extends BaseEntity {
  title: string;
  kind: FinancialGoalKind;
  targetAmount: number; // cents
  currentAmount: number; // cents
  monthlyContribution: number; // cents
  deadline?: string | null;
  color: string;
  notes?: string;
  completed: boolean;
}

// ---------- Debts ----------
export type DebtStatus = 'pending' | 'in_progress' | 'overdue' | 'paid';

export interface Debt extends BaseEntity {
  creditor: string;
  description?: string;
  originalAmount: number; // cents
  startingBalance: number; // cents
  interestRate?: number | null; // % per month
  totalInstallments: number;
  installmentAmount: number; // cents
  firstDueDate: string; // yyyy-MM-dd
  notes?: string;
}

export interface DebtPayment extends BaseEntity {
  debtId: ID;
  amount: number; // cents
  date: string;
  note?: string;
  transactionId?: ID | null;
}

// ---------- Study ----------
export interface StudyPlan extends BaseEntity {
  name: string;
  description?: string;
  color: string;
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  notes?: string;
  archived?: boolean;
}

export interface Subject extends BaseEntity {
  planId: ID;
  name: string;
  color: string;
  notes?: string;
}

export interface Topic extends BaseEntity {
  planId: ID;
  subjectId: ID;
  title: string;
  done: boolean;
  notes?: string;
  order: number;
}

export interface StudySession extends BaseEntity {
  planId: ID;
  subjectId?: ID | null;
  topicId?: ID | null;
  date: string;
  minutes: number;
  notes?: string;
}

export interface StudySchedule extends BaseEntity {
  planId: ID;
  subjectId?: ID | null;
  weekday: number; // 0 = Sunday
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export type AssessmentType = 'assignment' | 'exam' | 'deadline';

export interface Assessment extends BaseEntity {
  planId: ID;
  subjectId?: ID | null;
  type: AssessmentType;
  title: string;
  dueDate: string;
  dueTime?: string;
  done: boolean;
  notes?: string;
}

export interface Flashcard extends BaseEntity {
  planId: ID;
  subjectId?: ID | null;
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'hard';
  intervalDays: number;
  nextReviewDate: string;
  reviewsCount: number;
  correctCount: number;
}

export interface LanguageEntry extends BaseEntity {
  language: string;
  kind: 'vocabulary' | 'grammar' | 'phrase';
  term: string;
  translation: string;
  example?: string;
  notes?: string;
  mastered: boolean;
}

// ---------- Goals ----------
export type Priority = 'low' | 'medium' | 'high';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type GoalTerm = 'short' | 'medium' | 'long';

export interface GoalSubtask {
  id: ID;
  title: string;
  done: boolean;
  milestone: boolean;
  dueDate?: string | null;
}

export interface Goal extends BaseEntity {
  title: string;
  description?: string;
  categoryId?: ID | null;
  startDate: string;
  deadline?: string | null;
  priority: Priority;
  term: GoalTerm;
  progressMode: 'manual' | 'subtasks';
  progress: number;
  subtasks: GoalSubtask[];
  notes?: string;
  completed: boolean;
  completedAt?: string | null;
}

// ---------- Productivity: Tasks & Routines ----------
export type TaskStatus = 'not_started' | 'in_progress' | 'waiting' | 'done' | 'canceled';
export type EisenhowerQuadrant = 'q1' | 'q2' | 'q3' | 'q4';

export interface TaskSubtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface Task extends BaseEntity {
  title: string;
  description?: string;
  category?: string;
  tags?: string;
  priority: TaskPriority;
  quadrant: EisenhowerQuadrant;
  status: TaskStatus;
  startDate?: string | null;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  estimatedMinutes?: number | null;
  actualMinutes: number;
  recurrence?: string | null;
  subtasks: TaskSubtask[];
  linkedGoalId?: ID | null;
  completedAt?: string | null;
}

export type RoutinePeriod = 'morning' | 'work' | 'study' | 'exercise' | 'evening' | 'custom';

export interface RoutineStep {
  id: ID;
  title: string;
  time?: string;
  durationMinutes?: number;
}

export interface Routine extends BaseEntity {
  name: string;
  period: RoutinePeriod;
  weekdays: number[];
  steps: RoutineStep[];
  active: boolean;
}

export interface RoutineLog extends BaseEntity {
  routineId: ID;
  date: string; // yyyy-MM-dd
  completedStepIds: ID[];
  progress: number; // 0-100
}

// ---------- Habits ----------
export type HabitPolarity = 'positive' | 'negative';
export type HabitMode = 'boolean' | 'numeric';
export type HabitFrequency = 'daily' | 'weekly' | 'monthly';

export interface Habit extends BaseEntity {
  name: string;
  description?: string;
  polarity: HabitPolarity;
  mode: HabitMode;
  frequency: HabitFrequency;
  targetValue: number;
  unit?: string;
  category: string;
  color: string;
  startDate: string;
  reminderTime?: string | null;
  archived?: boolean;
}

export interface HabitLog extends BaseEntity {
  habitId: ID;
  date: string; // yyyy-MM-dd
  value: number;
  completed: boolean;
  notes?: string;
}

// ---------- Notes & Documents ----------
export interface NoteFolder extends BaseEntity {
  name: string;
  color: string;
  parentId?: ID | null;
}

export interface NoteAttachment {
  id: ID;
  name: string;
  url: string;
  kind: 'link' | 'pdf' | 'image' | 'file';
}

export interface NoteVersion {
  savedAt: string;
  title: string;
  content: string;
}

export interface Note extends BaseEntity {
  folderId?: ID | null;
  title: string;
  content: string;
  category?: string;
  tags?: string;
  favorite: boolean;
  archived: boolean;
  deletedAt?: string | null;
  linkedEntityType?: string | null;
  linkedEntityId?: ID | null;
  attachments: NoteAttachment[];
  versions: NoteVersion[];
}

// ---------- Calendar ----------
export interface CalendarEvent extends BaseEntity {
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  allDay: boolean;
  kind: 'task' | 'appointment';
  categoryId?: ID | null;
  done: boolean;
  reminderMinutes?: number | null;
  remindedAt?: string | null;
  notes?: string;
}

// ---------- Work & Prompts ----------
export type WorkPromptKind = 'prompt' | 'ticket' | 'spec';
export type WorkPromptStatus = 'draft' | 'ready' | 'in_progress' | 'done';
export type WorkTaskStatus = 'pending' | 'in_progress' | 'done';

export interface PromptVersion {
  savedAt: string;
  content: string;
}

export interface WorkPrompt extends BaseEntity {
  title: string;
  kind: WorkPromptKind;
  project: string;
  category?: string;
  description?: string;
  content: string;
  status: WorkPromptStatus;
  tags?: string;
  favorite?: boolean;
  variables?: string[];
  versions?: PromptVersion[];
  usageCount?: number;
  lastUsedAt?: string | null;
}

export interface WorkTask extends BaseEntity {
  title: string;
  description?: string;
  project: string;
  priority: Priority;
  dueDate?: string | null;
  status: WorkTaskStatus;
}

export interface WorkTimeEntry extends BaseEntity {
  date: string;
  activity: string;
  project?: string;
  startTime: string;
  endTime: string;
  minutes: number;
  notes?: string;
}

// ---------- AI & Notifications ----------
export interface AIConversation extends BaseEntity {
  title: string;
  provider: string;
  model: string;
}

export interface AIMessage extends BaseEntity {
  conversationId: ID;
  role: 'user' | 'assistant' | 'system';
  content: string;
  actionPayload?: Record<string, unknown> | null;
  tokensUsed: number;
}

export interface AppNotification extends BaseEntity {
  kind: string;
  title: string;
  message: string;
  link?: string | null;
  priority: 'low' | 'normal' | 'high';
  read: boolean;
  refKey?: string | null;
}

export interface AuditLog extends BaseEntity {
  action: string;
  entity: string;
  entityId?: ID | null;
  metadata?: Record<string, unknown> | null;
}

// ---------- Settings ----------
export type ModuleId =
  | 'finance'
  | 'debts'
  | 'tasks'
  | 'calendar'
  | 'study'
  | 'goals'
  | 'habits'
  | 'work'
  | 'prompts'
  | 'notes'
  | 'ai'
  | 'reports'
  | 'settings';

export type DateFormat = 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd';
export type ThemeMode = 'light' | 'dark' | 'system';
export type TimeFormat = '24h' | '12h';

export interface AIPermissions {
  finance: boolean;
  tasks: boolean;
  study: boolean;
  goals: boolean;
  habits: boolean;
  notes: boolean;
}

export interface DashboardModulePref {
  id: ModuleId;
  visible: boolean;
}

export interface Settings {
  userId: ID;
  currency: string;
  locale: string;
  dateFormat: DateFormat;
  timeFormat?: TimeFormat;
  theme?: ThemeMode;
  weekStartsOn: 0 | 1;
  modules: DashboardModulePref[];
  moduleLabels?: Partial<Record<ModuleId, { title?: string; description?: string }>>;
  notificationsEnabled?: boolean;
  aiPermissions?: AIPermissions;
  updatedAt: string;
}

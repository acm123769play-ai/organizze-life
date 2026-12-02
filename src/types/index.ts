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
  passwordHash: string; // PBKDF2-SHA256, base64
  salt: string; // base64
  iterations: number;
  recoveryHash?: string; // PBKDF2-SHA256 da chave de recuperação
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
  parentId?: ID | null; // subcategory when set
  description?: string;
}

export type TransactionGroupKind = 'recurring' | 'installment';

export interface Transaction extends BaseEntity {
  type: TransactionType;
  description: string;
  amount: number; // cents, always positive
  date: string; // yyyy-MM-dd
  categoryId?: ID | null;
  subcategoryId?: ID | null;
  accountId?: ID | null;
  paymentMethod: PaymentMethod;
  notes?: string;
  /** false = scheduled / not yet paid (counts for forecasts, not current balance) */
  paid: boolean;
  groupId?: ID | null;
  groupKind?: TransactionGroupKind | null;
  groupIndex?: number; // 1-based
  groupTotal?: number;
  debtPaymentId?: ID | null;
}

// ---------- Debts ----------
export type DebtStatus = 'pending' | 'in_progress' | 'overdue' | 'paid';

export interface Debt extends BaseEntity {
  creditor: string;
  description?: string;
  originalAmount: number; // cents
  /** Outstanding balance at the time of registration (before payments recorded in the app). */
  startingBalance: number; // cents
  interestRate?: number | null; // % per month (optional)
  totalInstallments: number;
  installmentAmount: number; // cents
  firstDueDate: string; // yyyy-MM-dd; following installments are monthly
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

// ---------- Goals ----------
export type Priority = 'low' | 'medium' | 'high';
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
  categoryId?: ID | null; // Category with kind 'goal'
  startDate: string;
  deadline?: string | null;
  priority: Priority;
  term: GoalTerm;
  progressMode: 'manual' | 'subtasks';
  progress: number; // 0-100 (used when progressMode = manual)
  subtasks: GoalSubtask[];
  notes?: string;
  completed: boolean;
  completedAt?: string | null;
}

// ---------- Calendar ----------
export interface CalendarEvent extends BaseEntity {
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  allDay: boolean;
  kind: 'task' | 'appointment';
  categoryId?: ID | null; // Category with kind 'event'
  done: boolean;
  reminderMinutes?: number | null; // minutes before start
  remindedAt?: string | null;
  notes?: string;
}

// ---------- Work & Prompts ----------
export type WorkPromptKind = 'prompt' | 'ticket' | 'spec';
export type WorkPromptStatus = 'draft' | 'ready' | 'in_progress' | 'done';
export type WorkTaskStatus = 'pending' | 'in_progress' | 'done';

export interface WorkPrompt extends BaseEntity {
  title: string;
  kind: WorkPromptKind;
  project: string;
  content: string;
  status: WorkPromptStatus;
  tags?: string;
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
  date: string; // yyyy-MM-dd
  activity: string;
  project?: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  minutes: number;
  notes?: string;
}

// ---------- Settings ----------
export type ModuleId = 'finance' | 'debts' | 'study' | 'goals' | 'work' | 'calendar' | 'settings';
export type DateFormat = 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd';

export interface DashboardModulePref {
  id: ModuleId;
  visible: boolean;
}

export interface Settings {
  userId: ID; // primary key
  currency: string; // ISO 4217
  locale: string; // BCP 47
  dateFormat: DateFormat;
  weekStartsOn: 0 | 1;
  modules: DashboardModulePref[];
  moduleLabels?: Partial<Record<ModuleId, { title?: string; description?: string }>>;
  notificationsEnabled?: boolean;
  updatedAt: string;
}

import Dexie, { type Table } from 'dexie';
import type {
  Account,
  Assessment,
  CalendarEvent,
  Category,
  Debt,
  DebtPayment,
  Goal,
  Settings,
  StudyPlan,
  StudySchedule,
  StudySession,
  Subject,
  Topic,
  Transaction,
  User,
  WorkPrompt,
  WorkTask,
  WorkTimeEntry,
} from '@/types';

/**
 * Local persistence (IndexedDB via Dexie).
 * Every user-owned table is indexed by `userId` so data is isolated per account.
 * The rest of the app talks to `src/data/api.ts`, never to this file directly
 * (except for auth), which makes swapping to Supabase a contained change.
 */
export class AppDB extends Dexie {
  users!: Table<User, string>;
  settings!: Table<Settings, string>;
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  debts!: Table<Debt, string>;
  debtPayments!: Table<DebtPayment, string>;
  studyPlans!: Table<StudyPlan, string>;
  subjects!: Table<Subject, string>;
  topics!: Table<Topic, string>;
  studySessions!: Table<StudySession, string>;
  studySchedules!: Table<StudySchedule, string>;
  assessments!: Table<Assessment, string>;
  goals!: Table<Goal, string>;
  events!: Table<CalendarEvent, string>;
  workPrompts!: Table<WorkPrompt, string>;
  workTasks!: Table<WorkTask, string>;
  workTimeEntries!: Table<WorkTimeEntry, string>;

  constructor(name = 'organizze-life') {
    super(name);
    this.version(1).stores({
      users: 'id, &email',
      settings: 'userId',
      accounts: 'id, userId',
      categories: 'id, userId, [userId+kind]',
      transactions: 'id, userId, [userId+date], groupId',
      debts: 'id, userId',
      debtPayments: 'id, userId, debtId',
      studyPlans: 'id, userId',
      subjects: 'id, userId, planId',
      topics: 'id, userId, planId, subjectId',
      studySessions: 'id, userId, planId, [userId+date]',
      studySchedules: 'id, userId, planId',
      assessments: 'id, userId, planId',
      goals: 'id, userId',
      events: 'id, userId, [userId+date]',
    });
    this.version(2).stores({
      workPrompts: 'id, userId',
      workTasks: 'id, userId',
      workTimeEntries: 'id, userId, [userId+date]',
    });
  }
}

export const db = new AppDB();

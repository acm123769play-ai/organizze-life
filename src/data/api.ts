import { useLiveQuery } from 'dexie-react-hooks';
import type { Table } from 'dexie';
import { db } from './db';
import type {
  Account,
  Assessment,
  BaseEntity,
  CalendarEvent,
  Category,
  Debt,
  DebtPayment,
  Goal,
  NewEntity,
  StudyPlan,
  StudySchedule,
  StudySession,
  Subject,
  Topic,
  Transaction,
  WorkPrompt,
  WorkTask,
  WorkTimeEntry,
} from '@/types';
import { uid } from '@/lib/id';

/**
 * Data access layer.
 *
 * All modules read and write data through these functions only.
 * Every operation is scoped to the signed-in user and ownership is verified on
 * update/delete. To move to Supabase, re-implement these functions against
 * Supabase tables (same shapes, with RLS on `user_id`) and replace `useList`
 * with a realtime subscription hook - module code does not need to change.
 */

export interface EntityMap {
  accounts: Account;
  categories: Category;
  transactions: Transaction;
  debts: Debt;
  debtPayments: DebtPayment;
  studyPlans: StudyPlan;
  subjects: Subject;
  topics: Topic;
  studySessions: StudySession;
  studySchedules: StudySchedule;
  assessments: Assessment;
  goals: Goal;
  events: CalendarEvent;
  workPrompts: WorkPrompt;
  workTasks: WorkTask;
  workTimeEntries: WorkTimeEntry;
}

export type TableName = keyof EntityMap;

export const USER_TABLES: TableName[] = [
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
];

let currentUserId: string | null = null;

export function setSessionUser(id: string | null) {
  currentUserId = id;
}

export function requireUserId(): string {
  if (!currentUserId) throw new Error('Você precisa estar conectado para fazer isso.');
  return currentUserId;
}

function table<K extends TableName>(name: K): Table<EntityMap[K], string> {
  return db[name] as unknown as Table<EntityMap[K], string>;
}

const nowIso = () => new Date().toISOString();

/** Reactive list of all records of a table for the current user. `undefined` while loading. */
export function useList<K extends TableName>(name: K): EntityMap[K][] | undefined {
  const userId = currentUserId;
  return useLiveQuery(
    () => (userId ? table(name).where('userId').equals(userId).toArray() : Promise.resolve([] as EntityMap[K][])),
    [name, userId],
  );
}

/** Reactive single record (only if owned by current user). `null` = not found. */
export function useItem<K extends TableName>(name: K, id: string | undefined): EntityMap[K] | null | undefined {
  const userId = currentUserId;
  return useLiveQuery(async () => {
    if (!id || !userId) return null;
    const row = await table(name).get(id);
    return row && (row as BaseEntity).userId === userId ? row : null;
  }, [name, id, userId]);
}

export async function listAll<K extends TableName>(name: K): Promise<EntityMap[K][]> {
  const userId = requireUserId();
  return table(name).where('userId').equals(userId).toArray();
}

export async function getItem<K extends TableName>(name: K, id: string): Promise<EntityMap[K] | undefined> {
  const userId = requireUserId();
  const row = await table(name).get(id);
  return row && (row as BaseEntity).userId === userId ? row : undefined;
}

export async function create<K extends TableName>(name: K, data: NewEntity<EntityMap[K]>): Promise<EntityMap[K]> {
  const userId = requireUserId();
  const ts = nowIso();
  const row = { ...data, id: uid(), userId, createdAt: ts, updatedAt: ts } as EntityMap[K];
  await table(name).add(row);
  return row;
}

export async function bulkCreate<K extends TableName>(name: K, items: NewEntity<EntityMap[K]>[]): Promise<EntityMap[K][]> {
  const userId = requireUserId();
  const ts = nowIso();
  const rows = items.map((d) => ({ ...d, id: uid(), userId, createdAt: ts, updatedAt: ts }) as EntityMap[K]);
  await table(name).bulkAdd(rows);
  return rows;
}

async function assertOwned<K extends TableName>(name: K, id: string) {
  const userId = requireUserId();
  const row = await table(name).get(id);
  if (!row) throw new Error('Registro não encontrado.');
  if ((row as BaseEntity).userId !== userId) throw new Error('Acesso não permitido.');
  return row;
}

export async function update<K extends TableName>(
  name: K,
  id: string,
  patch: Partial<NewEntity<EntityMap[K]>>,
): Promise<void> {
  await assertOwned(name, id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await table(name).update(id, { ...patch, updatedAt: nowIso() } as any);
}

export async function remove<K extends TableName>(name: K, id: string): Promise<void> {
  await assertOwned(name, id);
  await table(name).delete(id);
}

export async function removeMany<K extends TableName>(name: K, ids: string[]): Promise<void> {
  const userId = requireUserId();
  const rows = await table(name).bulkGet(ids);
  const owned = rows.filter((r): r is EntityMap[K] => !!r && (r as BaseEntity).userId === userId).map((r) => (r as BaseEntity).id);
  await table(name).bulkDelete(owned);
}

/** Run several writes atomically. */
export function transaction<T>(tables: TableName[], fn: () => Promise<T>): Promise<T> {
  return db.transaction('rw', tables.map((t) => db[t]), fn);
}

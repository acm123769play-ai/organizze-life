import { useEffect, useState } from 'react';
import { requireSupabase } from '@/lib/supabase';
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
 * Data access layer backed by Supabase (PostgreSQL + RLS on `user_id`),
 * with an in-memory reactive cache so `useList` and `useItem` update
 * immediately across components.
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

const PG_TABLE: Record<TableName, string> = {
  accounts: 'accounts',
  categories: 'categories',
  transactions: 'transactions',
  debts: 'debts',
  debtPayments: 'debt_payments',
  studyPlans: 'study_plans',
  subjects: 'subjects',
  topics: 'topics',
  studySessions: 'study_sessions',
  studySchedules: 'study_schedules',
  assessments: 'assessments',
  goals: 'goals',
  events: 'events',
  workPrompts: 'work_prompts',
  workTasks: 'work_tasks',
  workTimeEntries: 'work_time_entries',
};

const toSnakeKey = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
const toCamelKey = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function rowToDb(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[toSnakeKey(k)] = v;
  }
  return out;
}

export function rowFromDb<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v !== null && v !== undefined) {
      out[toCamelKey(k)] = v;
    } else if (k === 'parent_id' || k === 'category_id' || k === 'subcategory_id' || k === 'account_id' || k === 'group_id' || k === 'group_kind' || k === 'debt_payment_id' || k === 'transaction_id' || k === 'subject_id' || k === 'topic_id' || k === 'deadline' || k === 'due_date' || k === 'completed_at' || k === 'reminder_minutes' || k === 'reminded_at' || k === 'interest_rate') {
      out[toCamelKey(k)] = null;
    }
  }
  return out as T;
}

let currentUserId: string | null = null;

type CacheEntry = {
  rows?: unknown[];
  inflight?: Promise<unknown[]>;
};

const cache = new Map<string, CacheEntry>();
const listeners = new Map<string, Set<() => void>>();

function cacheKey(userId: string, name: TableName) {
  return `${userId}:${name}`;
}

function notify(userId: string, name: TableName) {
  const subs = listeners.get(cacheKey(userId, name));
  if (subs) subs.forEach((fn) => fn());
}

export function clearDataCache() {
  cache.clear();
  listeners.forEach((subs) => subs.forEach((fn) => fn()));
}

export function setSessionUser(id: string | null) {
  if (currentUserId !== id) {
    currentUserId = id;
    clearDataCache();
  }
}

export function requireUserId(): string {
  if (!currentUserId) throw new Error('Você precisa estar conectado para fazer isso.');
  return currentUserId;
}

const nowIso = () => new Date().toISOString();

async function fetchTable<K extends TableName>(userId: string, name: K): Promise<EntityMap[K][]> {
  const key = cacheKey(userId, name);
  const existing = cache.get(key);
  if (existing?.rows) return existing.rows as EntityMap[K][];
  if (existing?.inflight) return existing.inflight as Promise<EntityMap[K][]>;

  const sb = requireSupabase();
  const promise = (async () => {
    const { data, error } = await sb.from(PG_TABLE[name]).select('*').eq('user_id', userId);
    if (error) throw new Error(error.message);
    const parsed = (data ?? []).map((r) => rowFromDb<EntityMap[K]>(r as Record<string, unknown>));
    cache.set(key, { rows: parsed });
    notify(userId, name);
    return parsed;
  })();

  cache.set(key, { inflight: promise });
  try {
    return await promise;
  } catch (err) {
    cache.delete(key);
    throw err;
  }
}

/** Reactive list of all records of a table for the current user. `undefined` while loading. */
export function useList<K extends TableName>(name: K): EntityMap[K][] | undefined {
  const userId = currentUserId;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const key = cacheKey(userId, name);
    let set = listeners.get(key);
    if (!set) {
      set = new Set();
      listeners.set(key, set);
    }
    const cb = () => setTick((t) => t + 1);
    set.add(cb);

    const entry = cache.get(key);
    if (!entry?.rows && !entry?.inflight) {
      void fetchTable(userId, name).catch((err) => console.error(`Erro ao carregar ${name}:`, err));
    }

    return () => {
      set?.delete(cb);
    };
  }, [name, userId]);

  if (!userId) return [];
  const entry = cache.get(cacheKey(userId, name));
  return entry?.rows as EntityMap[K][] | undefined;
}

/** Reactive single record (only if owned by current user). `null` = not found. */
export function useItem<K extends TableName>(name: K, id: string | undefined): EntityMap[K] | null | undefined {
  const list = useList(name);
  if (!id || !currentUserId) return null;
  if (list === undefined) return undefined;
  return list.find((r) => (r as BaseEntity).id === id) ?? null;
}

export async function listAll<K extends TableName>(name: K): Promise<EntityMap[K][]> {
  const userId = requireUserId();
  return fetchTable(userId, name);
}

export async function getItem<K extends TableName>(name: K, id: string): Promise<EntityMap[K] | undefined> {
  const rows = await listAll(name);
  return rows.find((r) => (r as BaseEntity).id === id);
}

export async function create<K extends TableName>(name: K, data: NewEntity<EntityMap[K]>): Promise<EntityMap[K]> {
  const userId = requireUserId();
  const sb = requireSupabase();
  const ts = nowIso();
  const row = { ...data, id: uid(), userId, createdAt: ts, updatedAt: ts } as EntityMap[K];

  const { error } = await sb.from(PG_TABLE[name]).insert(rowToDb(row as unknown as Record<string, unknown>));
  if (error) throw new Error(error.message);

  const key = cacheKey(userId, name);
  const entry = cache.get(key);
  if (entry?.rows) {
    entry.rows = [...entry.rows, row];
    notify(userId, name);
  }
  return row;
}

export async function bulkCreate<K extends TableName>(name: K, items: NewEntity<EntityMap[K]>[]): Promise<EntityMap[K][]> {
  if (items.length === 0) return [];
  const userId = requireUserId();
  const sb = requireSupabase();
  const ts = nowIso();
  const rows = items.map((d) => ({ ...d, id: uid(), userId, createdAt: ts, updatedAt: ts }) as EntityMap[K]);

  const { error } = await sb
    .from(PG_TABLE[name])
    .insert(rows.map((r) => rowToDb(r as unknown as Record<string, unknown>)));
  if (error) throw new Error(error.message);

  const key = cacheKey(userId, name);
  const entry = cache.get(key);
  if (entry?.rows) {
    entry.rows = [...entry.rows, ...rows];
    notify(userId, name);
  }
  return rows;
}

export async function update<K extends TableName>(
  name: K,
  id: string,
  patch: Partial<NewEntity<EntityMap[K]>>,
): Promise<void> {
  const userId = requireUserId();
  const sb = requireSupabase();
  const updatedAt = nowIso();
  const payload = rowToDb({ ...patch, updatedAt } as Record<string, unknown>);

  const { error } = await sb.from(PG_TABLE[name]).update(payload).eq('id', id).eq('user_id', userId);
  if (error) throw new Error(error.message);

  const key = cacheKey(userId, name);
  const entry = cache.get(key);
  if (entry?.rows) {
    entry.rows = entry.rows.map((r) => ((r as BaseEntity).id === id ? { ...(r as object), ...patch, updatedAt } : r));
    notify(userId, name);
  }
}

export async function remove<K extends TableName>(name: K, id: string): Promise<void> {
  const userId = requireUserId();
  const sb = requireSupabase();

  const { error } = await sb.from(PG_TABLE[name]).delete().eq('id', id).eq('user_id', userId);
  if (error) throw new Error(error.message);

  const key = cacheKey(userId, name);
  const entry = cache.get(key);
  if (entry?.rows) {
    entry.rows = entry.rows.filter((r) => (r as BaseEntity).id !== id);
    notify(userId, name);
  }
}

export async function removeMany<K extends TableName>(name: K, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const userId = requireUserId();
  const sb = requireSupabase();

  const { error } = await sb.from(PG_TABLE[name]).delete().in('id', ids).eq('user_id', userId);
  if (error) throw new Error(error.message);

  const idSet = new Set(ids);
  const key = cacheKey(userId, name);
  const entry = cache.get(key);
  if (entry?.rows) {
    entry.rows = entry.rows.filter((r) => !idSet.has((r as BaseEntity).id));
    notify(userId, name);
  }
}

/** Run several writes sequentially (Supabase PostgREST does not expose client multi-table transactions). */
export async function transaction<T>(_tables: TableName[], fn: () => Promise<T>): Promise<T> {
  return fn();
}

export async function refreshTable<K extends TableName>(name: K): Promise<void> {
  const userId = requireUserId();
  cache.delete(cacheKey(userId, name));
  await fetchTable(userId, name);
}

import { clearDataCache, listAll, requireUserId, rowFromDb, rowToDb, USER_TABLES, type TableName } from '@/data/api';
import { requireSupabase } from '@/lib/supabase';
import type { Settings } from '@/types';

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

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings?: Settings;
  data: Partial<Record<TableName, Record<string, unknown>[]>>;
}

export async function exportUserBackup(): Promise<BackupPayload> {
  const userId = requireUserId();
  const sb = requireSupabase();
  const data: Partial<Record<TableName, Record<string, unknown>[]>> = {};
  for (const t of USER_TABLES) {
    data[t] = (await listAll(t)) as unknown as Record<string, unknown>[];
  }
  const { data: settingsRow } = await sb.from('settings').select('*').eq('user_id', userId).maybeSingle();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: settingsRow ? rowFromDb<Settings>(settingsRow as Record<string, unknown>) : undefined,
    data,
  };
}

export function parseBackupFile(raw: string): BackupPayload {
  const parsed = JSON.parse(raw) as BackupPayload;
  if (!parsed || parsed.version !== 1 || typeof parsed.data !== 'object' || parsed.data === null) {
    throw new Error('Formato de arquivo de backup inválido.');
  }
  return parsed;
}

/**
 * Restore a backup for the currently signed-in user in Supabase.
 */
export async function restoreUserBackup(payload: BackupPayload): Promise<void> {
  const userId = requireUserId();
  const sb = requireSupabase();

  for (const t of USER_TABLES) {
    const pgTable = PG_TABLE[t];
    await sb.from(pgTable).delete().eq('user_id', userId);
    const rows = payload.data[t];
    if (Array.isArray(rows) && rows.length > 0) {
      const rescoped = rows
        .filter((r) => r && typeof r === 'object' && typeof r.id === 'string')
        .map((r) => rowToDb({ ...r, userId }));
      if (rescoped.length > 0) {
        const { error } = await sb.from(pgTable).upsert(rescoped);
        if (error) throw new Error(error.message);
      }
    }
  }

  if (payload.settings && typeof payload.settings === 'object') {
    await sb
      .from('settings')
      .upsert(rowToDb({ ...payload.settings, userId, updatedAt: new Date().toISOString() }), { onConflict: 'user_id' });
  }

  clearDataCache();
}

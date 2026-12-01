import type { Table } from 'dexie';
import { db } from '@/data/db';
import { requireUserId, USER_TABLES, type TableName } from '@/data/api';
import type { Settings } from '@/types';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings?: Settings;
  data: Partial<Record<TableName, Record<string, unknown>[]>>;
}

export async function exportUserBackup(): Promise<BackupPayload> {
  const userId = requireUserId();
  const data: Partial<Record<TableName, Record<string, unknown>[]>> = {};
  for (const t of USER_TABLES) {
    data[t] = (await db[t].where('userId').equals(userId).toArray()) as unknown as Record<string, unknown>[];
  }
  const settings = await db.settings.get(userId);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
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
 * Restore a backup for the currently signed-in user.
 * Replaces all records in user tables and re-scopes `userId` to the current user
 * so backups can be restored across devices or new accounts cleanly.
 */
export async function restoreUserBackup(payload: BackupPayload): Promise<void> {
  const userId = requireUserId();
  const tables = [...USER_TABLES.map((t) => db[t]), db.settings];
  await db.transaction('rw', tables, async () => {
    for (const t of USER_TABLES) {
      await db[t].where('userId').equals(userId).delete();
      const rows = payload.data[t];
      if (Array.isArray(rows) && rows.length > 0) {
        const rescoped = rows
          .filter((r) => r && typeof r === 'object' && typeof r.id === 'string')
          .map((r) => ({ ...r, userId }));
        if (rescoped.length > 0) {
          await (db[t] as unknown as Table<Record<string, unknown>, string>).bulkPut(rescoped);
        }
      }
    }
    if (payload.settings && typeof payload.settings === 'object') {
      await db.settings.put({ ...payload.settings, userId, updatedAt: new Date().toISOString() });
    }
  });
}

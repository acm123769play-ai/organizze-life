import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { db } from '@/data/db';
import { requireUserId } from '@/data/api';
import { useAuth, defaultSettings } from './AuthContext';
import { formatMoney } from '@/lib/money';
import { parseDate } from '@/lib/dates';
import { MODULES } from '@/lib/constants';
import type { Settings } from '@/types';

/** Current user's settings (with defaults while loading). */
export function useSettings(): Settings {
  const { user } = useAuth();
  const s = useLiveQuery(() => (user ? db.settings.get(user.id) : undefined), [user?.id]);
  return useMemo(() => {
    const base = defaultSettings(user?.id ?? '');
    if (!s) return base;
    // make sure newly added modules show up
    const known = new Set(s.modules.map((m) => m.id));
    const modules = [...s.modules, ...MODULES.filter((m) => !known.has(m.id)).map((m) => ({ id: m.id, visible: true }))];
    return { ...base, ...s, modules };
  }, [s, user?.id]);
}

export async function saveSettings(patch: Partial<Omit<Settings, 'userId'>>) {
  const userId = requireUserId();
  const current = (await db.settings.get(userId)) ?? defaultSettings(userId);
  await db.settings.put({ ...current, ...patch, userId, updatedAt: new Date().toISOString() });
}

/** Formatting helpers bound to the user's preferences. */
export function useFormat() {
  const s = useSettings();
  const money = useCallback((cents: number) => formatMoney(cents, s.currency, s.locale), [s.currency, s.locale]);
  const date = useCallback(
    (iso: string | null | undefined) => {
      if (!iso) return '';
      try {
        return format(parseDate(iso), s.dateFormat);
      } catch {
        return iso;
      }
    },
    [s.dateFormat],
  );
  const shortDate = useCallback(
    (iso: string) => {
      try {
        const d = parseDate(iso);
        return s.dateFormat === 'MM/dd/yyyy' ? format(d, 'MM/dd') : s.dateFormat === 'yyyy-MM-dd' ? format(d, 'MM-dd') : format(d, 'dd/MM');
      } catch {
        return iso;
      }
    },
    [s.dateFormat],
  );
  const month = useCallback(
    (key: string) => {
      try {
        return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(parseDate(key + '-01'));
      } catch {
        return key;
      }
    },
    [],
  );
  const monthShort = useCallback(
    (key: string) => {
      try {
        return new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(parseDate(key + '-01'));
      } catch {
        return key;
      }
    },
    [],
  );
  return { money, date, shortDate, month, monthShort, settings: s };
}

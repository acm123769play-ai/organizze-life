import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { requireSupabase } from '@/lib/supabase';
import { requireUserId, rowFromDb, rowToDb } from '@/data/api';
import { useAuth, defaultSettings } from './AuthContext';
import { formatMoney } from '@/lib/money';
import { parseDate } from '@/lib/dates';
import { MODULES } from '@/lib/constants';
import type { Settings } from '@/types';

const settingsCache = new Map<string, Settings>();
const settingsInflight = new Map<string, Promise<Settings | null>>();
const settingsListeners = new Map<string, Set<() => void>>();

function notifySettings(userId: string) {
  settingsListeners.get(userId)?.forEach((fn) => fn());
}

async function fetchSettings(userId: string): Promise<Settings | null> {
  if (settingsCache.has(userId)) return settingsCache.get(userId)!;
  if (settingsInflight.has(userId)) return settingsInflight.get(userId)!;

  const sb = requireSupabase();
  const promise = (async () => {
    const { data, error } = await sb.from('settings').select('*').eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const parsed = rowFromDb<Settings>(data as Record<string, unknown>);
    settingsCache.set(userId, parsed);
    notifySettings(userId);
    return parsed;
  })();

  settingsInflight.set(userId, promise);
  try {
    return await promise;
  } finally {
    settingsInflight.delete(userId);
  }
}

/** Current user's settings (with defaults while loading). */
export function useSettings(): Settings {
  const { user } = useAuth();
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let set = settingsListeners.get(user.id);
    if (!set) {
      set = new Set();
      settingsListeners.set(user.id, set);
    }
    const cb = () => setTick((t) => t + 1);
    set.add(cb);

    if (!settingsCache.has(user.id)) {
      void fetchSettings(user.id).catch((e) => console.error('Erro ao carregar configurações:', e));
    }
    return () => {
      set?.delete(cb);
    };
  }, [user?.id]);

  const s = user?.id ? settingsCache.get(user.id) : undefined;

  return useMemo(() => {
    const base = defaultSettings(user?.id ?? '');
    if (!s) return base;
    const known = new Set((s.modules ?? []).map((m) => m.id));
    const modules = [
      ...(s.modules ?? []),
      ...MODULES.filter((m) => !known.has(m.id)).map((m) => ({ id: m.id, visible: true })),
    ];
    return { ...base, ...s, modules };
  }, [s, user?.id]);
}

export async function saveSettings(patch: Partial<Omit<Settings, 'userId'>>) {
  const userId = requireUserId();
  const sb = requireSupabase();
  const current = settingsCache.get(userId) ?? (await fetchSettings(userId)) ?? defaultSettings(userId);
  const next: Settings = { ...current, ...patch, userId, updatedAt: new Date().toISOString() };

  if (patch.theme) {
    try {
      localStorage.setItem('organizze.theme', patch.theme);
    } catch {
      // ignora armazenamento indisponivel
    }
  }

  const { error } = await sb
    .from('settings')
    .upsert(rowToDb(next as unknown as Record<string, unknown>), { onConflict: 'user_id' });

  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (error.code === '42703' || error.code === 'PGRST204' || msg.includes('column')) {
      const v1Payload = {
        user_id: next.userId,
        currency: next.currency,
        locale: next.locale,
        date_format: next.dateFormat,
        week_starts_on: next.weekStartsOn,
        modules: next.modules,
        module_labels: next.moduleLabels ?? null,
        notifications_enabled: Boolean(next.notificationsEnabled),
        updated_at: next.updatedAt,
      };
      const { error: fallbackErr } = await sb.from('settings').upsert(v1Payload, { onConflict: 'user_id' });
      if (fallbackErr) throw new Error(fallbackErr.message);
    } else {
      throw new Error(error.message);
    }
  }

  settingsCache.set(userId, next);
  notifySettings(userId);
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
        return s.dateFormat === 'MM/dd/yyyy'
          ? format(d, 'MM/dd')
          : s.dateFormat === 'yyyy-MM-dd'
            ? format(d, 'MM-dd')
            : format(d, 'dd/MM');
      } catch {
        return iso;
      }
    },
    [s.dateFormat],
  );
  const month = useCallback((key: string) => {
    try {
      return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(parseDate(key + '-01'));
    } catch {
      return key;
    }
  }, []);
  const monthShort = useCallback((key: string) => {
    try {
      return new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(parseDate(key + '-01'));
    } catch {
      return key;
    }
  }, []);
  return { money, date, shortDate, month, monthShort, settings: s };
}

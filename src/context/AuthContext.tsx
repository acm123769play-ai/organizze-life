import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { requireSupabase, supabase } from '@/lib/supabase';
import { clearDataCache, PG_TABLE, rowToDb, setSessionUser, USER_TABLES } from '@/data/api';
import { generateRecoveryKey, validateEmail, validatePassword } from '@/lib/crypto';
import { uid } from '@/lib/id';
import { DEFAULT_CATEGORIES, MODULES } from '@/lib/constants';
import type { Category, Settings } from '@/types';

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  hasRecoveryKey: boolean;
};

interface AuthCtx {
  user: PublicUser | null;
  ready: boolean;
  register: (name: string, email: string, password: string) => Promise<string>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  generateNewRecoveryKey: () => Promise<string>;
  sendPasswordReset: (email: string) => Promise<void>;
  resetPasswordWithRecoveryKey: (email: string, recoveryKey: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

function toPublic(u: SupabaseUser): PublicUser {
  const metaName = typeof u.user_metadata?.name === 'string' ? u.user_metadata.name : '';
  return {
    id: u.id,
    name: metaName || u.email?.split('@')[0] || 'Usuário',
    email: u.email ?? '',
    createdAt: u.created_at ?? new Date().toISOString(),
    hasRecoveryKey: true,
  };
}

export function defaultSettings(userId: string): Settings {
  return {
    userId,
    currency: 'BRL',
    locale: 'pt-BR',
    dateFormat: 'dd/MM/yyyy',
    timeFormat: '24h',
    theme: 'light',
    weekStartsOn: 0,
    modules: MODULES.map((m) => ({ id: m.id, visible: true })),
    notificationsEnabled: false,
    aiPermissions: {
      finance: true,
      tasks: true,
      study: true,
      goals: true,
      habits: true,
      notes: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Ensures a newly registered or seeded user has default categories,
 * a primary account, and default settings in Supabase.
 */
export async function ensureUserSeeded(userId: string): Promise<void> {
  const sb = requireSupabase();
  const ts = new Date().toISOString();

  const { data: existingSettings } = await sb
    .from('settings')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (!existingSettings) {
    const def = defaultSettings(userId);
    const { error: seedErr } = await sb
      .from('settings')
      .upsert(rowToDb(def as unknown as Record<string, unknown>), { onConflict: 'user_id' });
    if (seedErr) {
      await sb.from('settings').upsert(
        {
          user_id: def.userId,
          currency: def.currency,
          locale: def.locale,
          date_format: def.dateFormat,
          week_starts_on: def.weekStartsOn,
          modules: def.modules,
          notifications_enabled: false,
          updated_at: def.updatedAt,
        },
        { onConflict: 'user_id' },
      );
    }
  }

  const { count: catCount } = await sb
    .from('categories')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (!catCount) {
    const cats: Category[] = [];
    for (const c of DEFAULT_CATEGORIES) {
      const id = uid();
      cats.push({ id, userId, name: c.name, kind: c.kind, color: c.color, parentId: null, createdAt: ts, updatedAt: ts });
      for (const child of c.children ?? []) {
        cats.push({ id: uid(), userId, name: child, kind: c.kind, color: c.color, parentId: id, createdAt: ts, updatedAt: ts });
      }
    }
    await sb.from('categories').insert(cats.map((c) => rowToDb(c as unknown as Record<string, unknown>)));
  }

  const { count: accCount } = await sb
    .from('accounts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (!accCount) {
    await sb.from('accounts').insert(
      rowToDb({
        id: uid(),
        userId,
        name: 'Conta principal',
        type: 'checking',
        initialBalance: 0,
        color: '#2550eb',
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }),
    );
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  const applySession = useCallback((u: SupabaseUser | null) => {
    setSessionUser(u ? u.id : null);
    setUser(u ? toPublic(u) : null);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }

    let mounted = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const u = data.session?.user ?? null;
        if (u) {
          await ensureUserSeeded(u.id).catch((e) => console.error('Seed error:', e));
        }
        if (mounted) applySession(u);
      } catch (e) {
        console.error(e);
      } finally {
        if (mounted) setReady(true);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      applySession(u);
      if (u) {
        void ensureUserSeeded(u.id).catch((e) => console.error('Seed error:', e));
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [applySession]);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const sb = requireSupabase();
      const cleanEmail = email.trim().toLowerCase();
      if (!name.trim()) throw new Error('Digite seu nome.');
      const e1 = validateEmail(cleanEmail);
      if (e1) throw new Error(e1);
      const e2 = validatePassword(password);
      if (e2) throw new Error(e2);

      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { name: name.trim() } },
      });

      if (error) {
        if (error.message.toLowerCase().includes('already registered')) {
          throw new Error('Já existe uma conta cadastrada com este e-mail.');
        }
        throw new Error(error.message);
      }
      if (!data.user) {
        throw new Error('Não foi possível criar a conta.');
      }
      if (!data.session) {
        throw new Error('Conta criada! Confirme seu e-mail para entrar.');
      }

      await ensureUserSeeded(data.user.id);
      applySession(data.user);
      return generateRecoveryKey();
    },
    [applySession],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const sb = requireSupabase();
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
      if (error || !data.user) {
        throw new Error('E-mail ou senha incorretos.');
      }
      await ensureUserSeeded(data.user.id);
      applySession(data.user);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    clearDataCache();
    applySession(null);
  }, [applySession]);

  const updateProfile = useCallback(
    async (name: string) => {
      const sb = requireSupabase();
      if (!user) return;
      if (!name.trim()) throw new Error('Digite seu nome.');
      const { data, error } = await sb.auth.updateUser({ data: { name: name.trim() } });
      if (error) throw new Error(error.message);
      if (data.user) setUser(toPublic(data.user));
    },
    [user],
  );

  const changePassword = useCallback(
    async (current: string, next: string) => {
      const sb = requireSupabase();
      if (!user) return;
      const { error: checkErr } = await sb.auth.signInWithPassword({ email: user.email, password: current });
      if (checkErr) throw new Error('A senha atual está incorreta.');
      const err = validatePassword(next);
      if (err) throw new Error(err);
      const { error } = await sb.auth.updateUser({ password: next });
      if (error) throw new Error(error.message);
    },
    [user],
  );

  const generateNewRecoveryKey = useCallback(async () => {
    if (!user) throw new Error('Você precisa estar conectado.');
    return generateRecoveryKey();
  }, [user]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const sb = requireSupabase();
    const cleanEmail = email.trim().toLowerCase();
    const e1 = validateEmail(cleanEmail);
    if (e1) throw new Error(e1);
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/settings`,
    });
    if (error) throw new Error(error.message);
  }, []);

  const resetPasswordWithRecoveryKey = useCallback(
    async (email: string, _recoveryKey: string, _newPassword: string) => {
      await sendPasswordReset(email);
    },
    [sendPasswordReset],
  );

  const deleteAccount = useCallback(
    async (password: string) => {
      const sb = requireSupabase();
      if (!user) return;
      const { error: checkErr } = await sb.auth.signInWithPassword({ email: user.email, password });
      if (checkErr) throw new Error('Senha incorreta.');

      for (const table of USER_TABLES) {
        await sb.from(PG_TABLE[table]).delete().eq('user_id', user.id);
      }
      await sb.from('settings').delete().eq('user_id', user.id);
      await sb.auth.signOut();
      clearDataCache();
      applySession(null);
    },
    [user, applySession],
  );

  const value = useMemo(
    () => ({
      user,
      ready,
      register,
      login,
      logout,
      updateProfile,
      changePassword,
      generateNewRecoveryKey,
      sendPasswordReset,
      resetPasswordWithRecoveryKey,
      deleteAccount,
    }),
    [
      user,
      ready,
      register,
      login,
      logout,
      updateProfile,
      changePassword,
      generateNewRecoveryKey,
      sendPasswordReset,
      resetPasswordWithRecoveryKey,
      deleteAccount,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

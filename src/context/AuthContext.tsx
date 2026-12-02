import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '@/data/db';
import { setSessionUser, USER_TABLES } from '@/data/api';
import { generateRecoveryKey, hashPassword, normalizeRecoveryKey, validateEmail, validatePassword, verifyPassword } from '@/lib/crypto';
import { uid } from '@/lib/id';
import { DEFAULT_CATEGORIES, MODULES } from '@/lib/constants';
import type { Category, Settings, User } from '@/types';

/**
 * Local authentication. Accounts live in IndexedDB on this device, passwords are hashed
 * with PBKDF2. When a backend is added, replace register/login/logout with Supabase Auth
 * calls - the rest of the app only depends on `user` and `setSessionUser`.
 */

const SESSION_KEY = 'organizze.session';

type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'createdAt'> & { hasRecoveryKey: boolean };

interface AuthCtx {
  user: PublicUser | null;
  ready: boolean;
  register: (name: string, email: string, password: string) => Promise<string>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  generateNewRecoveryKey: () => Promise<string>;
  resetPasswordWithRecoveryKey: (email: string, recoveryKey: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

function toPublic(u: User): PublicUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt,
    hasRecoveryKey: Boolean(u.recoveryHash && u.recoverySalt && u.recoveryIterations),
  };
}

export function defaultSettings(userId: string): Settings {
  return {
    userId,
    currency: 'BRL',
    locale: 'pt-BR',
    dateFormat: 'dd/MM/yyyy',
    weekStartsOn: 0,
    modules: MODULES.map((m) => ({ id: m.id, visible: true })),
    notificationsEnabled: false,
    updatedAt: new Date().toISOString(),
  };
}

async function seedUser(userId: string) {
  const ts = new Date().toISOString();
  const cats: Category[] = [];
  for (const c of DEFAULT_CATEGORIES) {
    const id = uid();
    cats.push({ id, userId, name: c.name, kind: c.kind, color: c.color, parentId: null, createdAt: ts, updatedAt: ts });
    for (const child of c.children ?? []) {
      cats.push({ id: uid(), userId, name: child, kind: c.kind, color: c.color, parentId: id, createdAt: ts, updatedAt: ts });
    }
  }
  await db.categories.bulkAdd(cats);
  await db.accounts.add({
    id: uid(),
    userId,
    name: 'Conta principal',
    type: 'checking',
    initialBalance: 0,
    color: '#2550eb',
    createdAt: ts,
    updatedAt: ts,
  });
  await db.settings.put(defaultSettings(userId));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  const applySession = useCallback((u: User | null) => {
    setSessionUser(u ? u.id : null);
    setUser(u ? toPublic(u) : null);
    if (u) localStorage.setItem(SESSION_KEY, u.id);
    else localStorage.removeItem(SESSION_KEY);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const id = localStorage.getItem(SESSION_KEY);
        if (id) {
          const u = await db.users.get(id);
          applySession(u ?? null);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setReady(true);
      }
    })();
  }, [applySession]);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!name.trim()) throw new Error('Digite seu nome.');
      const e1 = validateEmail(cleanEmail);
      if (e1) throw new Error(e1);
      const e2 = validatePassword(password);
      if (e2) throw new Error(e2);
      const exists = await db.users.where('email').equals(cleanEmail).first();
      if (exists) throw new Error('Já existe uma conta com este e-mail neste dispositivo.');
      const { hash, salt, iterations } = await hashPassword(password);
      const recoveryKey = generateRecoveryKey();
      const rec = await hashPassword(normalizeRecoveryKey(recoveryKey));
      const u: User = {
        id: uid(),
        name: name.trim(),
        email: cleanEmail,
        passwordHash: hash,
        salt,
        iterations,
        recoveryHash: rec.hash,
        recoverySalt: rec.salt,
        recoveryIterations: rec.iterations,
        createdAt: new Date().toISOString(),
      };
      await db.transaction('rw', [db.users, db.categories, db.accounts, db.settings], async () => {
        await db.users.add(u);
        await seedUser(u.id);
      });
      applySession(u);
      return recoveryKey;
    },
    [applySession],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const u = await db.users.where('email').equals(email.trim().toLowerCase()).first();
      if (!u || !(await verifyPassword(password, u.passwordHash, u.salt, u.iterations))) {
        throw new Error('E-mail ou senha incorretos.');
      }
      applySession(u);
    },
    [applySession],
  );

  const logout = useCallback(() => applySession(null), [applySession]);

  const updateProfile = useCallback(
    async (name: string) => {
      if (!user) return;
      if (!name.trim()) throw new Error('Digite seu nome.');
      await db.users.update(user.id, { name: name.trim() });
      setUser({ ...user, name: name.trim() });
    },
    [user],
  );

  const changePassword = useCallback(
    async (current: string, next: string) => {
      if (!user) return;
      const u = await db.users.get(user.id);
      if (!u || !(await verifyPassword(current, u.passwordHash, u.salt, u.iterations))) {
        throw new Error('A senha atual está incorreta.');
      }
      const err = validatePassword(next);
      if (err) throw new Error(err);
      const { hash, salt, iterations } = await hashPassword(next);
      await db.users.update(user.id, { passwordHash: hash, salt, iterations });
    },
    [user],
  );

  const generateNewRecoveryKey = useCallback(async () => {
    if (!user) throw new Error('Você precisa estar conectado.');
    const recoveryKey = generateRecoveryKey();
    const rec = await hashPassword(normalizeRecoveryKey(recoveryKey));
    await db.users.update(user.id, {
      recoveryHash: rec.hash,
      recoverySalt: rec.salt,
      recoveryIterations: rec.iterations,
    });
    setUser({ ...user, hasRecoveryKey: true });
    return recoveryKey;
  }, [user]);

  const resetPasswordWithRecoveryKey = useCallback(
    async (email: string, recoveryKey: string, newPassword: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const e1 = validateEmail(cleanEmail);
      if (e1) throw new Error(e1);
      const err = validatePassword(newPassword);
      if (err) throw new Error(err);

      const u = await db.users.where('email').equals(cleanEmail).first();
      if (!u || !u.recoveryHash || !u.recoverySalt || !u.recoveryIterations) {
        throw new Error('E-mail ou chave de recuperação inválidos.');
      }
      const valid = await verifyPassword(
        normalizeRecoveryKey(recoveryKey),
        u.recoveryHash,
        u.recoverySalt,
        u.recoveryIterations,
      );
      if (!valid) {
        throw new Error('E-mail ou chave de recuperação inválidos.');
      }
      const { hash, salt, iterations } = await hashPassword(newPassword);
      await db.users.update(u.id, { passwordHash: hash, salt, iterations });
    },
    [],
  );

  const deleteAccount = useCallback(
    async (password: string) => {
      if (!user) return;
      const u = await db.users.get(user.id);
      if (!u || !(await verifyPassword(password, u.passwordHash, u.salt, u.iterations))) {
        throw new Error('Senha incorreta.');
      }
      const tables = [...USER_TABLES.map((t) => db[t]), db.settings, db.users];
      await db.transaction('rw', tables, async () => {
        for (const t of USER_TABLES) await db[t].where('userId').equals(user.id).delete();
        await db.settings.delete(user.id);
        await db.users.delete(user.id);
      });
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
      resetPasswordWithRecoveryKey,
      deleteAccount,
    }),
    [user, ready, register, login, logout, updateProfile, changePassword, generateNewRecoveryKey, resetPasswordWithRecoveryKey, deleteAccount],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

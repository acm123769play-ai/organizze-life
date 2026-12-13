import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';

/**
 * Cria um cliente Supabase escopado com o JWT do usuario autenticado.
 * Todas as consultas executam sob Row Level Security (RLS) do PostgreSQL.
 */
export function createUserSupabaseClient(accessToken: string): SupabaseClient {
  if (!env.isSupabaseReady) {
    throw new Error('Supabase nao configurado no servidor. Defina SUPABASE_URL e SUPABASE_ANON_KEY.');
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function createPublicSupabaseClient(): SupabaseClient {
  if (!env.isSupabaseReady) {
    throw new Error('Supabase nao configurado no servidor.');
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

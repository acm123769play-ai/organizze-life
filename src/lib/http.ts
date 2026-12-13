import { supabase } from './supabase';

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
export const API_BASE_URL = rawApiUrl.replace(/\/$/, '');
export const isApiConfigured = Boolean(API_BASE_URL);

export class ApiHttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

/**
 * Cliente HTTP centralizado para a API REST /api/v1 do Organizze Life.
 * Injeta o JWT do Supabase automaticamente e padroniza respostas e erros.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiHttpError(0, 'VITE_API_URL nao configurada.', 'API_NOT_CONFIGURED');
  }

  const url = new URL(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const token = await getAccessToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const payload = (await res.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; details?: unknown } }
    | null;

  if (!res.ok) {
    const err = payload?.error;
    throw new ApiHttpError(
      res.status,
      err?.message || `Erro HTTP ${res.status}`,
      err?.code || 'HTTP_ERROR',
      err?.details,
    );
  }

  return payload as T;
}

export async function checkApiHealth(): Promise<{ status: string; version: string; supabaseConfigured: boolean } | null> {
  if (!API_BASE_URL) return null;
  try {
    return await apiRequest('/health');
  } catch {
    return null;
  }
}

import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../middlewares/errorHandler.js';

const toSnake = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function toDbRow(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[toSnake(k)] = v;
  }
  return out;
}

export function fromDbRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamel(k)] = v;
  }
  return out;
}

export interface ListOptions {
  page: number;
  pageSize: number;
  search?: string;
  searchColumns?: string[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  filters?: Record<string, string>;
}

export interface PaginatedResult<T = Record<string, unknown>> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export class CrudRepository {
  constructor(private readonly tableName: string) {}

  async list(sb: SupabaseClient, userId: string, opts: ListOptions): Promise<PaginatedResult> {
    const from = (opts.page - 1) * opts.pageSize;
    const to = from + opts.pageSize - 1;

    let query = sb.from(this.tableName).select('*', { count: 'exact' }).eq('user_id', userId);

    if (opts.filters) {
      for (const [key, val] of Object.entries(opts.filters)) {
        if (val !== undefined && val !== '') {
          query = query.eq(toSnake(key), val);
        }
      }
    }

    if (opts.search && opts.searchColumns && opts.searchColumns.length > 0) {
      const escaped = opts.search.replace(/[%_,]/g, '');
      if (escaped) {
        const expr = opts.searchColumns.map((col) => `${toSnake(col)}.ilike.%${escaped}%`).join(',');
        query = query.or(expr);
      }
    }

    const orderCol = toSnake(opts.sortBy || 'created_at');
    query = query.order(orderCol, { ascending: opts.sortDir === 'asc' }).range(from, to);

    const { data, count, error } = await query;
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        throw new AppError(503, `Tabela ${this.tableName} ainda nao foi migrada no banco de dados.`, 'MIGRATION_REQUIRED');
      }
      throw new AppError(400, error.message, 'DB_QUERY_ERROR');
    }

    const total = count ?? 0;
    return {
      data: (data ?? []).map((r) => fromDbRow(r as Record<string, unknown>)),
      meta: {
        page: opts.page,
        pageSize: opts.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / opts.pageSize)),
      },
    };
  }

  async getById(sb: SupabaseClient, userId: string, id: string): Promise<Record<string, unknown>> {
    const { data, error } = await sb
      .from(this.tableName)
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new AppError(400, error.message, 'DB_QUERY_ERROR');
    if (!data) throw new AppError(404, 'Registro nao encontrado.', 'NOT_FOUND');
    return fromDbRow(data as Record<string, unknown>);
  }

  async create(sb: SupabaseClient, userId: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const row = toDbRow({
      ...payload,
      id,
      userId,
      createdAt: now,
      updatedAt: now,
    });

    const { data, error } = await sb.from(this.tableName).insert(row).select('*').single();
    if (error) throw new AppError(400, error.message, 'DB_INSERT_ERROR');
    void this.recordAudit(sb, userId, 'create', id);
    return fromDbRow(data as Record<string, unknown>);
  }

  async update(
    sb: SupabaseClient,
    userId: string,
    id: string,
    patch: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const row = toDbRow({
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    delete row.id;
    delete row.user_id;

    const { data, error } = await sb
      .from(this.tableName)
      .update(row)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();

    if (error) throw new AppError(400, error.message, 'DB_UPDATE_ERROR');
    if (!data) throw new AppError(404, 'Registro nao encontrado.', 'NOT_FOUND');
    void this.recordAudit(sb, userId, 'update', id);
    return fromDbRow(data as Record<string, unknown>);
  }

  async remove(sb: SupabaseClient, userId: string, id: string): Promise<void> {
    const { error, count } = await sb
      .from(this.tableName)
      .delete({ count: 'exact' })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw new AppError(400, error.message, 'DB_DELETE_ERROR');
    if (!count) throw new AppError(404, 'Registro nao encontrado.', 'NOT_FOUND');
    void this.recordAudit(sb, userId, 'delete', id);
  }

  private async recordAudit(sb: SupabaseClient, userId: string, action: string, entityId: string) {
    if (this.tableName === 'audit_logs') return;
    try {
      const now = new Date().toISOString();
      await sb.from('audit_logs').insert({
        id: crypto.randomUUID(),
        user_id: userId,
        action,
        entity: this.tableName,
        entity_id: entityId,
        created_at: now,
        updated_at: now,
      });
    } catch {
      // Nao bloqueia a operacao se audit_logs ainda nao estiver migrada
    }
  }
}

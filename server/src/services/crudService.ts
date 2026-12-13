import type { SupabaseClient } from '@supabase/supabase-js';
import { CrudRepository, type ListOptions, type PaginatedResult } from '../repositories/crudRepository.js';

export class CrudService {
  private readonly repo: CrudRepository;

  constructor(tableName: string) {
    this.repo = new CrudRepository(tableName);
  }

  list(sb: SupabaseClient, userId: string, opts: ListOptions): Promise<PaginatedResult> {
    return this.repo.list(sb, userId, opts);
  }

  getById(sb: SupabaseClient, userId: string, id: string): Promise<Record<string, unknown>> {
    return this.repo.getById(sb, userId, id);
  }

  create(sb: SupabaseClient, userId: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.repo.create(sb, userId, payload);
  }

  update(sb: SupabaseClient, userId: string, id: string, patch: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.repo.update(sb, userId, id, patch);
  }

  remove(sb: SupabaseClient, userId: string, id: string): Promise<void> {
    return this.repo.remove(sb, userId, id);
  }
}

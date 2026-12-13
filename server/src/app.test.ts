import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from './app.js';

function createMockSupabase(rows: Record<string, unknown>[] = []): SupabaseClient {
  const store = [...rows];
  const makeQuery = () => {
    const q = {
      select: () => q,
      eq: () => q,
      gte: () => q,
      lte: () => q,
      or: () => q,
      order: () => q,
      range: async () => ({ data: store, count: store.length, error: null }),
      maybeSingle: async () => ({ data: store[0] ?? null, error: null }),
      single: async () => ({ data: store[store.length - 1] ?? null, error: null }),
      insert: (payload: Record<string, unknown>) => {
        store.push(payload);
        return q;
      },
      update: () => q,
      delete: () => ({ eq: () => ({ eq: async () => ({ error: null, count: 1 }) }) }),
      upsert: (payload: Record<string, unknown>) => {
        store.push(payload);
        return q;
      },
    };
    return q;
  };

  return {
    from: () => makeQuery(),
  } as unknown as SupabaseClient;
}

describe('Organizze Life API v1', () => {
  it('responde 200 em GET /api/v1/health com headers de seguranca', async () => {
    const app = createApp({ disableRateLimit: true });
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('organizze-life-api');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('expoe especificacao OpenAPI em GET /api/v1/openapi.json', async () => {
    const app = createApp({ disableRateLimit: true });
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/transactions']).toBeDefined();
  });

  it('bloqueia acesso sem Bearer token com 401', async () => {
    const app = createApp({ disableRateLimit: true });
    const res = await request(app).get('/api/v1/transactions');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('valida payload com Zod e retorna 400 para transacao invalida', async () => {
    const mockSb = createMockSupabase();
    const app = createApp({
      disableRateLimit: true,
      tokenVerifier: async () => ({ userId: 'user-1', email: 'teste@organizze.life', supabase: mockSb }),
    });

    const res = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', 'Bearer token-valido')
      .send({ type: 'expense', description: '', amount: -50, date: 'invalida' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('permite listar e criar transacoes validas com isolamento por usuario', async () => {
    const mockSb = createMockSupabase();
    const app = createApp({
      disableRateLimit: true,
      tokenVerifier: async () => ({ userId: 'user-1', email: 'teste@organizze.life', supabase: mockSb }),
    });

    const created = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', 'Bearer token-valido')
      .send({
        type: 'expense',
        description: 'Supermercado',
        amount: 8500,
        date: '2026-12-08',
        paymentMethod: 'pix',
        paid: true,
      });

    expect(created.status).toBe(201);
    expect(created.body.data.description).toBe('Supermercado');
    expect(created.body.data.amount).toBe(8500);

    const listed = await request(app).get('/api/v1/transactions').set('Authorization', 'Bearer token-valido');
    expect(listed.status).toBe(200);
    expect(listed.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('interpreta comando em portugues em POST /api/v1/ai/interpret', async () => {
    const mockSb = createMockSupabase();
    const app = createApp({
      disableRateLimit: true,
      tokenVerifier: async () => ({ userId: 'user-1', email: 'teste@organizze.life', supabase: mockSb }),
    });

    const res = await request(app)
      .post('/api/v1/ai/interpret')
      .set('Authorization', 'Bearer token-valido')
      .send({ message: 'Registrar despesa de R$ 85 no supermercado' });

    expect(res.status).toBe(200);
    expect(res.body.data.intent).toBe('create_expense');
    expect(res.body.data.requiresConfirmation).toBe(true);
  });
});

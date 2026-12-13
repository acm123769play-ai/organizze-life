import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createPublicSupabaseClient, createUserSupabaseClient } from '../config/supabase.js';
import { AppError } from './errorHandler.js';

export interface AuthContext {
  userId: string;
  email: string;
  token: string;
  supabase: SupabaseClient;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export type TokenVerifier = (token: string) => Promise<{ userId: string; email: string; supabase: SupabaseClient } | null>;

const defaultVerifier: TokenVerifier = async (token: string) => {
  const pub = createPublicSupabaseClient();
  const { data, error } = await pub.auth.getUser(token);
  if (error || !data.user) return null;
  return {
    userId: data.user.id,
    email: data.user.email ?? '',
    supabase: createUserSupabaseClient(token),
  };
};

export function createAuthMiddleware(verifier: TokenVerifier = defaultVerifier) {
  return async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new AppError(401, 'Token de autenticacao ausente.', 'UNAUTHORIZED');
      }
      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError(401, 'Token de autenticacao invalido.', 'UNAUTHORIZED');
      }
      const verified = await verifier(token);
      if (!verified) {
        throw new AppError(401, 'Sessao expirada ou token invalido.', 'UNAUTHORIZED');
      }
      req.auth = { ...verified, token };
      next();
    } catch (err) {
      next(err);
    }
  };
}

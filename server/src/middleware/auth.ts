import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ROLE_PERMISSIONS, type Permission, type UserRole } from '@grocdash/shared-types';
import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';

export interface AuthPayload {
  userId: string;
  role: UserRole;
  email: string;
  name: string;
  storeId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function signAccessToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN as any });
}

export function signRefreshToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN as any });
}

export function verifyAccessToken(token: string): AuthPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPayload;
}

export function verifyRefreshToken(token: string): AuthPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as AuthPayload;
}

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  if (req.cookies?.gd_access_token) {
    return req.cookies.gd_access_token;
  }
  return null;
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) {
    return next(new AppError('Authentication required. Please log in.', 401));
  }
  try {
    req.user = verifyAccessToken(token);
    return next();
  } catch {
    return next(new AppError('Invalid or expired session. Please refresh or log in again.', 401));
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    req.user = verifyAccessToken(token);
  } catch {
    // ignore invalid optional token
  }
  return next();
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden: insufficient permissions for this action', 403));
    }
    return next();
  };
}

export function requirePermission(...required: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    const granted = ROLE_PERMISSIONS[req.user.role] || [];
    const hasAll = required.every((p) => granted.includes(p));
    if (!hasAll) {
      return next(new AppError('Forbidden: missing required permission for this action', 403));
    }
    return next();
  };
}

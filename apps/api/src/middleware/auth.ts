import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { db } from '../db/adapter';
import { UserRow } from '../types';

export interface AuthTokenPayload {
  sub: string;
  role: string;
  type: 'user' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  user?: UserRow;
  adminEmail?: string;
}

export function signUserToken(user: Pick<UserRow, 'id' | 'role'>): string {
  return jwt.sign({ sub: user.id, role: user.role, type: 'user' } satisfies AuthTokenPayload, config.jwtSecret, {
    expiresIn: '30d',
  });
}

export function signAdminToken(email: string): string {
  return jwt.sign({ sub: email, role: 'ADMIN', type: 'admin' } satisfies AuthTokenPayload, config.jwtSecret, {
    expiresIn: '12h',
  });
}

export function signOnboardingToken(phone: string): string {
  return jwt.sign({ sub: phone, purpose: 'otp-register' }, config.jwtSecret, {
    expiresIn: '10m',
  });
}

export function verifyOnboardingToken(token: string): string {
  const payload = jwt.verify(token, config.jwtSecret) as { sub?: string; purpose?: string };
  if (payload.purpose !== 'otp-register' || !payload.sub) {
    throw new Error('Invalid or expired registration session. Please verify OTP again.');
  }
  return payload.sub;
}

export function verifyToken(token: string): AuthTokenPayload {
  return jwt.verify(token, config.jwtSecret) as AuthTokenPayload;
}

export async function requireUser(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const payload = verifyToken(header.slice(7));
    if (payload.type !== 'user') {
      res.status(403).json({ error: 'Invalid user token' });
      return;
    }

    const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [payload.sub]);
    if (!user || user.deleted_at) {
      res.status(401).json({ error: 'Account not found or deleted' });
      return;
    }
    if (user.is_banned) {
      res.status(403).json({ error: 'Account is suspended. Submit an appeal if you believe this is an error.' });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Admin authentication required' });
      return;
    }

    const payload = verifyToken(header.slice(7));
    if (payload.type !== 'admin' || payload.role !== 'ADMIN') {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    req.adminEmail = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired admin token' });
  }
}

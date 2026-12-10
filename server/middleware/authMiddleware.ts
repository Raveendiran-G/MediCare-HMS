import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { repo } from '../services/repository.js';
import type { UserRole } from '../models/index.js';

// Runtime-safe signing secret: prefers process.env.JWT_SECRET, falls back to per-boot CSPRNG secret (never hardcoded)
const FALLBACK_RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingSecret = false;

export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!warnedMissingSecret && (process.env.VERCEL || process.env.NODE_ENV === 'production')) {
    warnedMissingSecret = true;
    console.warn(
      '[MediCare HMS] JWT_SECRET is missing or shorter than 16 characters. Set JWT_SECRET in Vercel Environment Variables so sessions persist across serverless invocations.'
    );
  }
  return FALLBACK_RUNTIME_SECRET;
}

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  profileImage: string;
  isActive: boolean;
  hospitalId: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user._id, role: user.role, hospitalId: user.hospitalId, type: 'access' },
    getJwtSecret(),
    { expiresIn: '2h' }
  );
}

export function signRefreshToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user._id, role: user.role, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie('hms_refresh', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api',
  } as any);
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie('hms_refresh', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/api',
  } as any);
}

export async function protect(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    const decoded = jwt.verify(token, getJwtSecret()) as { sub?: string; type?: string };
    if (!decoded.sub || decoded.type !== 'access') {
      res.status(401).json({ error: 'Invalid or expired access token.' });
      return;
    }

    const user = await repo.findById('users', decoded.sub);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account is inactive or no longer exists.' });
      return;
    }

    req.user = {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone || '',
      profileImage: user.profileImage || '',
      isActive: Boolean(user.isActive),
      hospitalId: user.hospitalId || 'HOSP-001',
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

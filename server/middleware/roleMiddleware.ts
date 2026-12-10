import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../models/index.js';
import type { AuthenticatedRequest } from './authMiddleware.js';
import { sanitizePayload } from '../utils/helpers.js';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Role '${req.user.role}' is not permitted to perform this action.`,
      });
      return;
    }
    next();
  };
}

export function sanitizeMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizePayload(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizePayload(req.query as Record<string, any>);
    for (const key of Object.keys(req.query)) {
      if (!(key in cleanQuery)) {
        delete (req.query as any)[key];
      } else {
        (req.query as any)[key] = cleanQuery[key];
      }
    }
  }
  next();
}

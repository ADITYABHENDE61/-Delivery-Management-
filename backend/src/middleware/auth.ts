import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '../types/user.js';

type Claims = { sub: string; role: Role; riderId: string | null };
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Authentication required.' });
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET!) as Claims;
    req.auth = { userId: claims.sub, role: claims.role, riderId: claims.riderId };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

export function allowRoles(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: 'Authentication required.' });
    if (!roles.includes(req.auth.role)) return res.status(403).json({ error: 'You do not have permission for this action.' });
    return next();
  };
}

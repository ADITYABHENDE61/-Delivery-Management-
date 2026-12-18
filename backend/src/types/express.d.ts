import type { Role } from './user.js';
declare global {
  namespace Express {
    interface Request { auth?: { userId: string; role: Role; riderId: string | null } }
  }
}
export {};

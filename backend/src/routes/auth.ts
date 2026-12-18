import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { pool } from '../db/pool.js';

export const authRouter = Router();
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many login attempts. Try again in 15 minutes.' } });

authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and password.' });
    const result = await pool.query('SELECT id,email,password_hash,role,rider_id FROM users WHERE email=$1', [parsed.data.email.toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const token = jwt.sign({ role: user.role, riderId: user.rider_id }, process.env.JWT_SECRET!, { subject: user.id, expiresIn: (process.env.JWT_EXPIRES_IN || '12h') as jwt.SignOptions['expiresIn'] });
    return res.json({ token, user: { id: user.id, email: user.email, role: user.role, riderId: user.rider_id } });
  } catch (error) { return next(error); }
});

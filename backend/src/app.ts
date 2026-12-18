import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authRouter } from './routes/auth.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import { ordersRouter } from './routes/orders.js';

export const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN?.split(',') ?? 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use((req, _res, next) => { console.info(`${new Date().toISOString()} ${req.method} ${req.path}`); next(); });
app.get('/', (_req, res) => res.json({ name: 'DispatchOS API', status: 'running', health: '/health' }));
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/auth', authRouter);
app.use('/api/orders', ordersRouter);
app.get('/api/me', requireAuth, (req, res) => res.json({ user: req.auth }));
app.use(errorHandler);

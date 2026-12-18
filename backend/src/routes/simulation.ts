import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, allowRoles } from '../middleware/auth.js';
import { getSimulationSettings, updateSimulationSettings } from '../services/simulation.js';

export const simulationRouter = Router();
simulationRouter.use(requireAuth, allowRoles('ADMIN'));
simulationRouter.get('/', (_req, res) => res.json(getSimulationSettings()));
simulationRouter.patch('/', (req, res) => {
  const parsed = z.object({ speed: z.union([z.literal(1),z.literal(2),z.literal(5),z.literal(10)]).optional(), paused: z.boolean().optional() }).refine((value) => Object.keys(value).length > 0).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Set a supported speed (1x, 2x, 5x, 10x) or paused state.' });
  return res.json(updateSimulationSettings(parsed.data));
});

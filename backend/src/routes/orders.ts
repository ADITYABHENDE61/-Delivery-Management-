import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, allowRoles } from '../middleware/auth.js';
import { createOrder, getOrder, listOrders, transitionOrder } from '../services/orders.js';
import { ORDER_STATUSES } from '../services/orderStatus.js';
import { assignAcceptedOrder } from '../services/assignment.js';

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

const createSchema = z.object({
  store_id: z.string().uuid(),
  customer_lat: z.number().finite().min(-90).max(90),
  customer_lng: z.number().finite().min(-180).max(180),
  amount: z.number().finite().positive(),
});
const statusSchema = z.object({ status: z.enum(ORDER_STATUSES) });

ordersRouter.post('/', allowRoles('ADMIN'), async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid order details.', details: parsed.error.flatten().fieldErrors });
    return res.status(201).json({ order: await createOrder({ storeId: parsed.data.store_id, customerLat: parsed.data.customer_lat, customerLng: parsed.data.customer_lng, amount: parsed.data.amount }, req.auth!.userId) });
  } catch (error) { return next(error); }
});

ordersRouter.get('/', async (req, res, next) => {
  try {
    const querySchema = z.object({ status: z.enum(ORDER_STATUSES).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), offset: z.coerce.number().int().min(0).default(0) });
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid list filters.', details: parsed.error.flatten().fieldErrors });
    const riderId = req.auth!.role === 'RIDER' ? req.auth!.riderId : undefined;
    return res.json({ orders: await listOrders({ ...parsed.data, riderId }), limit: parsed.data.limit, offset: parsed.data.offset });
  } catch (error) { return next(error); }
});

ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: 'Order id must be a UUID.' });
    const riderId = req.auth!.role === 'RIDER' ? req.auth!.riderId : undefined;
    return res.json({ order: await getOrder(id.data, riderId) });
  } catch (error) { return next(error); }
});

ordersRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);
    const body = statusSchema.safeParse(req.body);
    if (!id.success || !body.success) return res.status(400).json({ error: 'Provide a valid order id and status.' });
    let order = await transitionOrder(id.data, body.data.status, req.auth!);
    if (body.data.status === 'accepted') order = await assignAcceptedOrder(id.data, req.auth!.userId) ?? order;
    return res.json({ order });
  } catch (error) { return next(error); }
});

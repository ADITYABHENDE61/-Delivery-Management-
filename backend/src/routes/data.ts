import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, allowRoles } from '../middleware/auth.js';

export const dataRouter = Router();
dataRouter.use(requireAuth);

dataRouter.get('/stores', allowRoles('ADMIN'), async (_req, res, next) => {
  try { const result = await pool.query('SELECT id,name,latitude,longitude FROM stores ORDER BY name'); return res.json({ stores: result.rows }); }
  catch (error) { return next(error); }
});

dataRouter.get('/riders', async (req, res, next) => {
  try {
    const riderId = req.auth!.role === 'RIDER' ? req.auth!.riderId : null;
    if (req.auth!.role === 'RIDER' && !riderId) return res.status(403).json({ error: 'This account is not linked to a rider profile.' });
    const result = await pool.query(
      `SELECT r.id,r.name,r.latitude,r.longitude,r.is_online,
        (SELECT count(*)::int FROM orders o WHERE o.rider_id=r.id AND o.status IN ('rider_assigned','picked_up')) AS active_orders
       FROM riders r ${riderId ? 'WHERE r.id=$1' : ''} ORDER BY r.name`, riderId ? [riderId] : [],
    );
    return res.json({ riders: result.rows });
  } catch (error) { return next(error); }
});

dataRouter.get('/reports/summary', allowRoles('ADMIN'), async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT count(*)::int AS total_orders,
        count(*) FILTER (WHERE status IN ('rider_assigned','picked_up'))::int AS active_orders,
        count(*) FILTER (WHERE status='cancelled')::int AS cancelled_orders,
        (SELECT count(*)::int FROM riders WHERE is_online=true) AS online_riders,
        (SELECT COALESCE(ROUND(EXTRACT(EPOCH FROM avg(delivered.created_at - accepted.created_at))/60)::int,0)
         FROM order_events delivered JOIN order_events accepted ON accepted.order_id=delivered.order_id
         WHERE delivered.to_status='delivered' AND accepted.to_status='accepted') AS avg_delivery_minutes
       FROM orders`,
    );
    const status = await pool.query('SELECT status,count(*)::int AS count FROM orders GROUP BY status ORDER BY status');
    const riders = await pool.query('SELECT r.name,count(o.id)::int AS delivered FROM riders r LEFT JOIN orders o ON o.rider_id=r.id AND o.status=\'delivered\' GROUP BY r.id ORDER BY delivered DESC LIMIT 8');
    return res.json({ summary: result.rows[0], by_status: status.rows, by_rider: riders.rows });
  } catch (error) { return next(error); }
});

import type { PoolClient } from 'pg';
import { pool } from '../db/pool.js';
import { canTransition, type OrderStatus } from './orderStatus.js';
import { publish } from '../realtime.js';

export async function createOrder(input: { storeId: string; customerLat: number; customerLng: number; amount: number }, actorId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const store = await client.query('SELECT id FROM stores WHERE id=$1', [input.storeId]);
    if (!store.rowCount) throw Object.assign(new Error('Store not found.'), { status: 400 });
    const inserted = await client.query(
      `INSERT INTO orders(store_id,customer_lat,customer_lng,amount) VALUES($1,$2,$3,$4)
       RETURNING id,store_id,rider_id,customer_lat,customer_lng,amount,status,created_at,updated_at`,
      [input.storeId, input.customerLat, input.customerLng, input.amount],
    );
    const order = inserted.rows[0];
    await client.query('INSERT INTO order_events(order_id,from_status,to_status,actor) VALUES($1,NULL,$2,$3)', [order.id, order.status, actorId]);
    await client.query('COMMIT');
    publish('order:created', order);
    publish('kpi:changed', { reason: 'order-created' });
    return order;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function transitionOrder(orderId: string, next: OrderStatus, actor: { userId: string; role: 'ADMIN' | 'RIDER'; riderId: string | null }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT id,status,rider_id FROM orders WHERE id=$1 FOR UPDATE', [orderId]);
    const current = found.rows[0];
    if (!current) throw Object.assign(new Error('Order not found.'), { status: 404 });
    if (actor.role === 'RIDER' && (!actor.riderId || current.rider_id !== actor.riderId)) throw Object.assign(new Error('You can only update your own orders.'), { status: 403 });
    const from = current.status as OrderStatus;
    if (!canTransition(from, next)) throw Object.assign(new Error(`Cannot move an order from ${from} to ${next}.`), { status: 400 });
    if (next === 'accepted' || next === 'cancelled') {
      if (actor.role !== 'ADMIN') throw Object.assign(new Error('Only admins can accept or cancel orders.'), { status: 403 });
    } else if (next === 'picked_up' || next === 'delivered') {
      if (actor.role !== 'RIDER') throw Object.assign(new Error('Only the assigned rider can update delivery progress.'), { status: 403 });
    } else {
      throw Object.assign(new Error('This status is managed by the assignment service.'), { status: 400 });
    }
    const updated = await client.query(
      'UPDATE orders SET status=$2,updated_at=now() WHERE id=$1 RETURNING id,store_id,rider_id,customer_lat,customer_lng,amount,status,created_at,updated_at',
      [orderId, next],
    );
    await client.query('INSERT INTO order_events(order_id,from_status,to_status,actor) VALUES($1,$2,$3,$4)', [orderId, from, next, actor.userId]);
    await client.query('COMMIT');
    publish('order:updated', updated.rows[0]);
    publish('kpi:changed', { reason: 'order-status-changed' });
    return updated.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listOrders(options: { status?: string; limit: number; offset: number; riderId?: string | null }) {
  const values: unknown[] = [];
  const filters: string[] = [];
  if (options.status) { values.push(options.status); filters.push(`o.status=$${values.length}`); }
  if (options.riderId !== undefined) { values.push(options.riderId); filters.push(`o.rider_id=$${values.length}`); }
  values.push(options.limit); const limitParam = values.length;
  values.push(options.offset); const offsetParam = values.length;
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT o.id,o.store_id,s.name AS store_name,o.rider_id,r.name AS rider_name,o.customer_lat,o.customer_lng,o.amount,o.status,o.created_at,o.updated_at
     FROM orders o JOIN stores s ON s.id=o.store_id LEFT JOIN riders r ON r.id=o.rider_id ${where}
     ORDER BY o.created_at DESC LIMIT $${limitParam} OFFSET $${offsetParam}`,
    values,
  );
  return result.rows;
}

export async function getOrder(orderId: string, riderId?: string | null) {
  const values: unknown[] = [orderId];
  const riderFilter = riderId === undefined ? '' : (values.push(riderId), `AND o.rider_id=$${values.length}`);
  const result = await pool.query(
    `SELECT o.id,o.store_id,s.name AS store_name,o.rider_id,r.name AS rider_name,o.customer_lat,o.customer_lng,o.amount,o.status,o.created_at,o.updated_at
     FROM orders o JOIN stores s ON s.id=o.store_id LEFT JOIN riders r ON r.id=o.rider_id WHERE o.id=$1 ${riderFilter}`,
    values,
  );
  if (!result.rowCount) throw Object.assign(new Error('Order not found.'), { status: 404 });
  const events = await pool.query('SELECT id,from_status,to_status,actor,created_at FROM order_events WHERE order_id=$1 ORDER BY created_at,id', [orderId]);
  return { ...result.rows[0], events: events.rows };
}

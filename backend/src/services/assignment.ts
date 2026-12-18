import { pool } from '../db/pool.js';
import { canTransition } from './orderStatus.js';
import { publish } from '../realtime.js';

export type CandidateRider = { id: string; latitude: number; longitude: number; activeOrders: number };

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function chooseNearestFreeRider(store: { latitude: number; longitude: number }, riders: CandidateRider[]): CandidateRider | null {
  return riders
    .filter((rider) => rider.activeOrders < 2)
    .map((rider) => ({ rider, distance: haversineKm(store.latitude, store.longitude, rider.latitude, rider.longitude) }))
    .sort((a, b) => a.distance - b.distance || a.rider.id.localeCompare(b.rider.id))[0]?.rider ?? null;
}

/** Assign one accepted order with rider-row locking. SKIP LOCKED makes concurrent
 * assignments choose different riders or leave work queued for the next retry. */
export async function assignAcceptedOrder(orderId: string, actor = 'system') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orderResult = await client.query(
      `SELECT o.id,o.status,o.rider_id,s.latitude AS store_lat,s.longitude AS store_lng
       FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=$1 FOR UPDATE OF o`, [orderId],
    );
    const order = orderResult.rows[0];
    if (!order || order.status !== 'accepted') { await client.query('COMMIT'); return null; }

    const attemptedRiders: string[] = [];
    let riderId: string | undefined;
    while (!riderId) {
      const candidate = await client.query(
        `SELECT r.id
         FROM riders r
         WHERE r.is_online=true AND NOT (r.id = ANY($3::uuid[]))
         ORDER BY (6371 * acos(LEAST(1, GREATEST(-1,
           cos(radians($1)) * cos(radians(r.latitude)) * cos(radians(r.longitude) - radians($2))
           + sin(radians($1)) * sin(radians(r.latitude))
         )))) ASC, r.id ASC
         LIMIT 1 FOR UPDATE OF r SKIP LOCKED`, [order.store_lat, order.store_lng, attemptedRiders],
      );
      if (!candidate.rowCount) break;

      const lockedRiderId = candidate.rows[0].id as string;
      attemptedRiders.push(lockedRiderId);
      // Count after acquiring the row lock so concurrent assignments see any
      // order committed by the previous lock holder before selecting this rider.
      const load = await client.query(
        `SELECT count(*)::int AS count FROM orders WHERE rider_id=$1 AND status IN ('rider_assigned','picked_up')`, [lockedRiderId],
      );
      if (Number(load.rows[0].count) < 2) riderId = lockedRiderId;
    }
    if (!riderId) { await client.query('COMMIT'); return null; }

    if (!canTransition('accepted', 'rider_assigned')) throw new Error('Assignment status transition is not allowed.');
    // Keep a final limit check under the same rider lock before assignment.
    const load = await client.query(
      `SELECT count(*)::int AS count FROM orders WHERE rider_id=$1 AND status IN ('rider_assigned','picked_up')`, [riderId],
    );
    if (Number(load.rows[0].count) >= 2) { await client.query('COMMIT'); return null; }

    const updated = await client.query(
      `UPDATE orders SET rider_id=$2,status='rider_assigned',updated_at=now()
       WHERE id=$1 AND status='accepted'
       RETURNING id,store_id,rider_id,customer_lat,customer_lng,amount,status,created_at,updated_at`, [orderId, riderId],
    );
    if (!updated.rowCount) { await client.query('COMMIT'); return null; }
    await client.query(
      `INSERT INTO order_events(order_id,from_status,to_status,actor)
       VALUES($1,'accepted','rider_assigned',$2)`, [orderId, actor],
    );
    await client.query('COMMIT');
    publish('assignment:created', updated.rows[0]);
    publish('order:updated', updated.rows[0]);
    publish('kpi:changed', { reason: 'order-assigned' });
    return updated.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function retryAcceptedOrders() {
  const pending = await pool.query("SELECT id FROM orders WHERE status='accepted' ORDER BY created_at ASC,id ASC");
  for (const { id } of pending.rows) {
    const assigned = await assignAcceptedOrder(id, 'assignment-worker');
    if (!assigned) break; // oldest order waits; a later tick retries it first
  }
}

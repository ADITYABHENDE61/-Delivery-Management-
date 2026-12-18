import { pool } from '../db/pool.js';
import { haversineKm } from './assignment.js';
import { canTransition, type OrderStatus } from './orderStatus.js';
import { publish } from '../realtime.js';

const settings = { speed: 1 as 1 | 2 | 5 | 10, paused: false };
export function getSimulationSettings() { return { ...settings }; }
export function updateSimulationSettings(input: { speed?: 1 | 2 | 5 | 10; paused?: boolean }) {
  if (input.speed !== undefined) settings.speed = input.speed;
  if (input.paused !== undefined) settings.paused = input.paused;
  return getSimulationSettings();
}

export async function autoCancelPlacedOrders(timeoutSeconds = Number(process.env.AUTO_CANCEL_SECONDS || 120)) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expired = await client.query(
      `SELECT id FROM orders WHERE status='placed' AND created_at < now() - ($1 * interval '1 second')
       ORDER BY created_at ASC FOR UPDATE SKIP LOCKED`, [timeoutSeconds],
    );
    for (const row of expired.rows) {
      await client.query("UPDATE orders SET status='cancelled',updated_at=now() WHERE id=$1 AND status='placed'", [row.id]);
      await client.query("INSERT INTO order_events(order_id,from_status,to_status,actor) VALUES($1,'placed','cancelled','system')", [row.id]);
    }
    await client.query('COMMIT');
    for (const row of expired.rows) {
      publish('order:auto-cancelled', { id: row.id, status: 'cancelled' });
      publish('order:updated', { id: row.id, status: 'cancelled' });
    }
    if (expired.rows.length) publish('kpi:changed', { reason: 'auto-cancel' });
    return expired.rows.length;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function moveRiderOnce(riderId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const riderResult = await client.query('SELECT id,latitude,longitude FROM riders WHERE id=$1 FOR UPDATE', [riderId]);
    const rider = riderResult.rows[0];
    if (!rider) { await client.query('COMMIT'); return; }
    const orderResult = await client.query(
      `SELECT o.id,o.status,o.customer_lat,o.customer_lng,s.latitude AS store_lat,s.longitude AS store_lng
       FROM orders o JOIN stores s ON s.id=o.store_id
       WHERE o.rider_id=$1 AND o.status IN ('rider_assigned','picked_up')
       ORDER BY o.created_at ASC,o.id ASC LIMIT 1 FOR UPDATE OF o`, [riderId],
    );
    const order = orderResult.rows[0];
    if (!order) { await client.query('COMMIT'); return; }

    const toStore = order.status === 'rider_assigned';
    const targetLat = Number(toStore ? order.store_lat : order.customer_lat);
    const targetLng = Number(toStore ? order.store_lng : order.customer_lng);
    const lat = Number(rider.latitude);
    const lng = Number(rider.longitude);
    const distanceKm = haversineKm(lat, lng, targetLat, targetLng);
    const maxStepKm = 0.035 * settings.speed;
    let newLat = targetLat;
    let newLng = targetLng;
    if (distanceKm > maxStepKm && distanceKm > 0) {
      const fraction = maxStepKm / distanceKm;
      newLat = lat + (targetLat - lat) * fraction;
      newLng = lng + (targetLng - lng) * fraction;
    }
    await client.query('UPDATE riders SET latitude=$2,longitude=$3 WHERE id=$1', [riderId, newLat, newLng]);
    const arrived = distanceKm <= maxStepKm;
    const nextStatus: OrderStatus | null = arrived ? (toStore ? 'picked_up' : 'delivered') : null;
    let statusChanged = false;
    if (nextStatus && canTransition(order.status as OrderStatus, nextStatus)) {
      await client.query('UPDATE orders SET status=$2,updated_at=now() WHERE id=$1', [order.id, nextStatus]);
      await client.query('INSERT INTO order_events(order_id,from_status,to_status,actor) VALUES($1,$2,$3,$4)', [order.id, order.status, nextStatus, `rider:${riderId}`]);
      statusChanged = true;
    }
    await client.query('COMMIT');
    publish('rider:position', { rider_id: riderId, latitude: newLat, longitude: newLng });
    if (statusChanged && nextStatus) {
      publish('order:updated', { id: order.id, status: nextStatus, rider_id: riderId });
      publish('kpi:changed', { reason: 'simulation-transition' });
    }
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function simulationTick() {
  if (settings.paused) return;
  const activeRiders = await pool.query("SELECT DISTINCT rider_id FROM orders WHERE rider_id IS NOT NULL AND status IN ('rider_assigned','picked_up')");
  for (const { rider_id } of activeRiders.rows) {
    await moveRiderOnce(rider_id).catch((error) => console.error(`Simulation failed for rider ${rider_id}:`, error));
  }
}

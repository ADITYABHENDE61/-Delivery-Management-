import { describe, expect, it } from 'vitest';
import { assignAcceptedOrder, chooseNearestFreeRider, haversineKm } from './assignment.js';
import { pool } from '../db/pool.js';

describe('nearest rider selection', () => {
  it('measures Pune distances in kilometers', () => {
    expect(haversineKm(18.5204, 73.8567, 18.5304, 73.8567)).toBeGreaterThan(1);
    expect(haversineKm(18.5204, 73.8567, 18.5304, 73.8567)).toBeLessThan(1.2);
  });
  it('chooses the closest rider with fewer than two active orders', () => {
    const selected = chooseNearestFreeRider({ latitude: 18.52, longitude: 73.85 }, [
      { id: 'near-full', latitude: 18.521, longitude: 73.85, activeOrders: 2 },
      { id: 'far-free', latitude: 18.55, longitude: 73.85, activeOrders: 0 },
      { id: 'near-free', latitude: 18.521, longitude: 73.85, activeOrders: 1 },
    ]);
    expect(selected?.id).toBe('near-free');
  });
  it('returns null when all riders have reached the two-order limit', () => {
    expect(chooseNearestFreeRider({ latitude: 18.52, longitude: 73.85 }, [
      { id: 'full', latitude: 18.521, longitude: 73.85, activeOrders: 2 },
    ])).toBeNull();
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('database assignment concurrency', () => {
  it('keeps a rider at or below two active orders when two assignments race', async () => {
    const storeResult = await pool.query(
      `INSERT INTO stores(name,latitude,longitude) VALUES('Concurrency test store',18.5204,73.8567) RETURNING id`,
    );
    const storeId = storeResult.rows[0].id as string;
    const onlineRiders = await pool.query('UPDATE riders SET is_online=false WHERE is_online=true RETURNING id');
    let riderId: string | undefined;
    try {
      const riderResult = await pool.query(
        `INSERT INTO riders(name,latitude,longitude,is_online) VALUES('Concurrency test rider',18.5204,73.8567,true) RETURNING id`,
      );
      riderId = riderResult.rows[0].id as string;
      const active = await pool.query(
        `INSERT INTO orders(store_id,rider_id,customer_lat,customer_lng,amount,status)
         VALUES($1,$2,18.52,73.85,100,'rider_assigned') RETURNING id`, [storeId, riderId],
      );
      const waiting = await pool.query(
        `INSERT INTO orders(store_id,customer_lat,customer_lng,amount,status)
         VALUES($1,18.52,73.85,100,'accepted'),($1,18.53,73.86,120,'accepted') RETURNING id`, [storeId],
      );
      const assignments = await Promise.all(waiting.rows.map((row) => assignAcceptedOrder(row.id, 'concurrency-test')));
      expect(assignments.filter(Boolean)).toHaveLength(1);
      const load = await pool.query(
        `SELECT count(*)::int AS count FROM orders WHERE rider_id=$1 AND status IN ('rider_assigned','picked_up')`, [riderId],
      );
      expect(Number(load.rows[0].count)).toBeLessThanOrEqual(2);
      expect(Number(load.rows[0].count)).toBe(2);
    } finally {
      await pool.query('DELETE FROM orders WHERE store_id=$1', [storeId]);
      if (riderId) await pool.query('DELETE FROM riders WHERE id=$1', [riderId]);
      await pool.query('DELETE FROM stores WHERE id=$1', [storeId]);
      if (onlineRiders.rowCount) await pool.query('UPDATE riders SET is_online=true WHERE id=ANY($1::uuid[])', [onlineRiders.rows.map((row) => row.id)]);
    }
  });
});

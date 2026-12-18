import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
const stores = [
  ['Koregaon Kitchen',18.5362,73.8958],['Deccan Fresh',18.5167,73.8412],['Baner Basket',18.559,73.7868],
  ['Kothrud Pantry',18.5074,73.8077],['Viman Nagar Market',18.5679,73.9143],['Hinjewadi Hub',18.5912,73.7389],
] as const;
const riders = [
  'Rahul','Aarav','Neha','Isha','Kabir','Anaya','Rohan','Meera','Arjun','Diya','Vivaan','Sana',
].map((name, i) => ({ id: uuid(200 + i), name, lat: 18.50 + (i % 4) * 0.025, lng: 73.78 + (i % 5) * 0.027 }));
const activeStatuses = ['rider_assigned','picked_up'] as const;
const historicalStatuses = ['placed','accepted','delivered','cancelled'] as const;
const storesById = stores.map((_, i) => uuid(100 + i));

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [i, [name, latitude, longitude]] of stores.entries()) {
      await client.query(
        `INSERT INTO stores(id,name,latitude,longitude) VALUES($1,$2,$3,$4)
         ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude`,
        [uuid(100 + i), name, latitude, longitude],
      );
    }
    for (const rider of riders) {
      await client.query(
        `INSERT INTO riders(id,name,latitude,longitude,is_online) VALUES($1,$2,$3,$4,true)
         ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,is_online=true`,
        [rider.id, rider.name, rider.lat, rider.lng],
      );
    }
    const adminHash = await bcrypt.hash('Admin@123', 12);
    const riderHash = await bcrypt.hash('Rider@123', 12);
    await client.query(
      `INSERT INTO users(id,email,password_hash,role,rider_id) VALUES($1,'admin@demo.com',$2,'ADMIN',NULL)
       ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,role='ADMIN',rider_id=NULL`, [uuid(1), adminHash],
    );
    await client.query(
      `INSERT INTO users(id,email,password_hash,role,rider_id) VALUES($1,'rider@demo.com',$2,'RIDER',$3)
       ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,role='RIDER',rider_id=EXCLUDED.rider_id`, [uuid(2), riderHash, riders[0].id],
    );

    for (let i = 0; i < 200; i++) {
      const id = uuid(1000 + i);
      const status = i < 24 ? activeStatuses[i % activeStatuses.length] : historicalStatuses[(i - 24) % historicalStatuses.length];
      const riderIndex = Math.floor(i / 2) % riders.length;
      const active = status === 'rider_assigned' || status === 'picked_up';
      const riderId = active ? riders[riderIndex].id : null;
      const createdMinutesAgo = status === 'placed' ? i % 2 : i % 90;
      const created = new Date(Date.now() - createdMinutesAgo * 60_000);
      const updated = new Date(created.getTime() + (status === 'placed' ? 0 : 2 * 60_000));
      const store = stores[i % stores.length];
      await client.query(
        `INSERT INTO orders(id,store_id,rider_id,customer_lat,customer_lng,amount,status,created_at,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT(id) DO UPDATE SET store_id=EXCLUDED.store_id,rider_id=EXCLUDED.rider_id,customer_lat=EXCLUDED.customer_lat,
         customer_lng=EXCLUDED.customer_lng,amount=EXCLUDED.amount,status=EXCLUDED.status,created_at=EXCLUDED.created_at,updated_at=EXCLUDED.updated_at`,
        [id, storesById[i % stores.length], riderId, Number(store[1]) + ((i % 7) - 3) * 0.004,
          Number(store[2]) + ((i % 9) - 4) * 0.004, (149 + (i * 37) % 1250).toFixed(2), status, created, updated],
      );
      await client.query('DELETE FROM order_events WHERE order_id=$1', [id]);
      const history = status === 'placed' ? ['placed']
        : status === 'accepted' ? ['placed','accepted']
        : status === 'rider_assigned' ? ['placed','accepted','rider_assigned']
        : status === 'picked_up' ? ['placed','accepted','rider_assigned','picked_up']
        : status === 'delivered' ? ['placed','accepted','rider_assigned','picked_up','delivered']
        : ['placed','cancelled'];
      let previous: string | null = null;
      for (const eventStatus of history) {
        await client.query(
          'INSERT INTO order_events(order_id,from_status,to_status,actor,created_at) VALUES($1,$2,$3,$4,$5)',
          [id, previous, eventStatus, eventStatus === 'cancelled' && previous === 'placed' ? 'system' : 'seed', new Date(created.getTime() + history.indexOf(eventStatus) * 60_000)],
        );
        previous = eventStatus;
      }
    }
    await client.query('COMMIT');
    console.log('Seed complete: 6 stores, 12 riders, 200 orders.');
    console.log('Admin: admin@demo.com / Admin@123');
    console.log('Rider: rider@demo.com / Rider@123');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); await pool.end(); }
}

void main();

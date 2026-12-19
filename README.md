# DispatchOS

DispatchOS is a delivery operations console for a Pune food and grocery network. It includes an Express/PostgreSQL API, an admin dispatch dashboard, a rider workspace, a delivery simulator, and realtime updates.

## Live demo

- Website: https://delivery-management-three-drab.vercel.app
- API health: https://dispatchos-api-v1wx.onrender.com/health
- Admin: `admin@demo.com` / `Admin@123`
- Rider: `rider@demo.com` / `Rider@123`

The hosted demo is seeded with 6 stores, 12 riders, and 200 orders. Render's free API may need time to wake after inactivity.

## Run locally

Requirements: Node.js 20+, npm, and Docker Desktop.

### Quick start with Docker

From the repository root:

```powershell
docker compose up --build -d
docker compose exec backend npm run seed
```

Open the website at `http://localhost:5173`. The API health check is `http://localhost:4000/health`.

### Run the services separately

1. Start PostgreSQL:

   ```powershell
   docker compose up -d db
   ```

2. In a terminal, prepare and start the API:

   ```powershell
   cd backend
   Copy-Item .env.example .env
   npm ci
   npm run migrate
   npm run seed
   npm run dev
   ```

3. In a second terminal, start the frontend:

   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm ci
   npm run dev
   ```

4. Open `http://localhost:5173`.

Demo accounts:

- Admin: `admin@demo.com` / `Admin@123`
- Rider: `rider@demo.com` / `Rider@123`

Use these demo passwords only for the seeded demo environment. Set a long random `JWT_SECRET` for any hosted environment. Never commit `.env` files.

## How orders move

```text
New order â†’ accepted â†’ nearest available rider â†’ pickup â†’ delivered
    â””â”€â”€ If it stays unaccepted for 120 seconds â†’ cancelled
```

- `backend/src/services/orderStatus.ts` defines allowed order transitions.
- Order changes and `order_events` history are committed in the same database transaction.
- Rider assignment locks a rider row, rechecks active load while holding the lock, and enforces a maximum of two active deliveries per rider. Accepted orders without a rider are retried every three seconds.
- The simulation advances rider locations every second and records pickup and delivery events. Admins can pause it or set 1x, 2x, 5x, or 10x speed.
- The auto-cancel worker checks every five seconds. `AUTO_CANCEL_SECONDS` defaults to 120.
- Socket.IO sends authenticated live updates. The frontend also polls every four seconds if a live connection is unavailable.
- Riders can read and update only their own assigned deliveries.

## Pages

- **Admin overview:** live KPIs, searchable/status-filtered order board, accept/cancel actions, rider map, rider details, activity feed, order creation, and simulation controls.
- **Rider workspace:** assigned delivery queue, pickup/delivery actions, and route map.
- **Reports:** order status distribution, cancellation rate, delivery time, and deliveries per rider.
- **Command palette:** press `Ctrl+K` or `Cmd+K` to jump to a page or start an order.

Map tiles use CARTO/OpenStreetMap and need an internet connection; no map API key is required.

## Checks

```powershell
cd backend
npm test
npm run build

cd ..\frontend
npm run build
```

The database concurrency test runs when `TEST_DATABASE_URL` points to a disposable test database; otherwise Vitest skips that integration test. The GitHub Actions workflow runs the unit suite and builds both applications.

## GitHub phase history

The project has been pushed to `main` as separate phase commits. The checkpoints are:

| Phase | Checkpoint |
|---|---|
| 1 | PostgreSQL foundation, schema, JWT authentication, and role middleware |
| 2 | Order API, validation, transition rules, and event history |
| 3 | Transactional nearest-rider assignment, two-order limit, retry worker, and concurrency test |
| 4 | Rider movement simulation, pickup/delivery transitions, and auto-cancel |
| 5 | Repeatable demo seed data and demo accounts |
| 6 | Authenticated Socket.IO events and supporting data endpoints |
| 7 | Frontend login, theme, layout, routes, and auth guard |
| 8 | Admin dashboard, map, rider view, and reports |
| 9 | Accurate report metrics, order filtering, and UI polish |
| 10 | Docker, Render/Vercel configuration, deployment guide, and CI |

Review commit history with:

```powershell
git log --oneline
```

Phases cover the database/auth foundation; order transitions; transactional assignment; rider simulation and cancellation; seed data; realtime events; frontend login/layout; the operations dashboard; reports and UI polish; and deployment/CI configuration.

When you make later changes, stage only the files for that phase, then create and push a phase-specific commit:

```powershell
git add <files for this phase>
git commit -m "feat(phase-N): describe the change"
git push origin main
```

Avoid `git add .` while a later phase is still in progress. Never add `.env` or provider credentials.

## Deploy

The repository includes a Render Blueprint at `render.yaml`, a Vercel SPA rewrite file at `frontend/vercel.json`, and GitHub Actions checks at `.github/workflows/ci.yml`.

### API and PostgreSQL on Render

1. In Render, create a Blueprint from this GitHub repository and select the `main` branch. Review the Blueprint plan: it creates a Node web service and PostgreSQL database.
2. Let Render generate `JWT_SECRET`. `DATABASE_URL` is linked to the database in the Blueprint. The API health route is `/health`. If Render asks for `FRONTEND_ORIGIN` during creation, use `http://localhost:5173` temporarily; replace it after Vercel creates the real site URL.
3. After Vercel creates the frontend URL, set the Render API service's `FRONTEND_ORIGIN` to that exact origin, such as `https://your-app.vercel.app` (no trailing slash). Save and redeploy.
4. The service runs `npm run migrate` before each start. The deployed demo database has already been seeded. To seed a new hosted demo database, run this once from a local PowerShell terminal using the database's **external** URL from Render:

   ```powershell
   cd backend
   $env:DATABASE_URL = "PASTE_RENDER_EXTERNAL_DATABASE_URL"
   npm run seed
   Remove-Item Env:DATABASE_URL
   ```

   This modifies the hosted database by adding/resetting the deterministic demo rows. Run it once for a new demo database.

### Frontend on Vercel

1. Import the same GitHub repository into Vercel and set **Root Directory** to `frontend`.
2. Use the Vite defaults: build command `npm run build`, output directory `dist`.
3. Add `VITE_API_URL` for Production, Preview, and Development as appropriate. For the hosted frontend, set it to the Render API URL, for example `https://dispatchos-api.onrender.com` (no trailing slash), then redeploy.
4. Copy the Vercel production origin into Render's `FRONTEND_ORIGIN` setting and redeploy the API.
5. Open the API `/health` URL to wake it, then verify both demo logins, create/accept an order, check the two-order rider cap, confirm pickup/delivery movement, and watch an unaccepted order auto-cancel.

The Blueprint uses Render's free database and free web-service plans for a demo. Render's free web services can sleep after 15 idle minutes and take about a minute to wake. Free Render Postgres databases expire after 30 days; upgrade or migrate the database before then if the deployment must remain available. See [Render's free-plan limits](https://render.com/docs/free).

## Architecture

```text
React + Vite â”€ REST / Socket.IO â”€ Express API â”€ PostgreSQL
  admin and rider pages           JWT roles      orders and event log
  Leaflet maps                    validation     riders and stores
  4-second polling fallback        workers        persisted positions
```

# DispatchOS - Phases 1 and 2

This checkpoint contains the API foundation and order/status behavior. Future checkpoints will add assignment, simulation, seed data, real-time updates, and the frontend.

## Requirements

- Node.js 20 or newer
- npm
- Docker Desktop (for PostgreSQL)

## Start the database

From the project folder:

```powershell
docker compose up -d db
```

## Configure and run the API

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run migrate
npm run dev
```

Set `JWT_SECRET` in `backend/.env` to a long random value before using login. The local database defaults in `.env.example` match `docker-compose.yml`.

The API listens on `http://localhost:4000`. `GET /health` is public. All `/api` endpoints require `Authorization: Bearer <token>`; `POST /auth/login` is public. Login accepts an email/password for a user already present in the database. Demo accounts arrive with the seed phase.

## Available order endpoints

- `POST /api/orders` - admin creates an order with `store_id`, `customer_lat`, `customer_lng`, and `amount`.
- `GET /api/orders?status=placed&limit=50&offset=0` - list orders; rider accounts only see their assigned orders.
- `GET /api/orders/:id` - read an order and its event timeline; rider accounts are scoped to their own orders.
- `PATCH /api/orders/:id/status` - admin accepts/cancels; the assigned rider advances pickup/delivery.

The order status machine is centralized in `backend/src/services/orderStatus.ts`. Database writes and event history are committed together.

## Tests

```powershell
cd backend
npm install
npm test
npm run build
```

The tests cover the pure status transition rules. Full API/database tests will be added in later phases.

## Push later phases one at a time

This repository is already connected to GitHub. For each next checkpoint, stage only the files belonging to that phase, make a phase-specific commit, and push it:

```powershell
git add <files for this phase>
git commit -m "feat(phase-N): describe the checkpoint"
git push origin main
```

Avoid `git add .` while later phases are still in progress; it can publish unfinished work. Never add `.env` files. Keep real secrets in local environment files or the hosting provider's environment settings.

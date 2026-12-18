# DispatchOS - Phase 1: Foundation

This checkpoint contains the PostgreSQL schema and migration, Docker Compose database, and the Express/TypeScript API foundation with JWT login and role middleware.

## Start

```powershell
docker compose up -d db
cd backend
Copy-Item .env.example .env
npm install
npm run migrate
npm run dev
```

Use a long random `JWT_SECRET` in `backend/.env`. `GET /` and `GET /health` confirm the API is running. `POST /auth/login` accepts database users; `/api/me` requires a bearer token. Demo users arrive with the seed phase.

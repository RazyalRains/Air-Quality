# AirWise

Full-stack air-quality risk telemetry built around the PM2.5-free prediction service in [`ai/`](ai/app.py).

## Stack

- **AI service (`ai/`)**: Python 3.12 + Flask + Gunicorn serving `/health`, `/risk`, `/recommend-window`, and `/similar` (Random Forest, RobustScaler + K-Means, Cosine KNN over 335,059 reference observations). Internal-only on the Docker network.
- **Backend (`backend/`)**: Express 5 + TypeScript + Prisma 7 + PostgreSQL (`POST /api/assessments`, `GET /api/assessments`, `GET /api/assessments/stats`, `GET /api/assessments/:id`, `DELETE /api/assessments/:id`, `GET /api/health`).
- **Frontend (`frontend/`)**: Next.js 15 App Router (standalone output) + Tailwind CSS v4 with a runtime `/api/[...path]` BFF proxy to Express.

## Database Environment

- `DATABASE_URL`: Direct PostgreSQL connection string used by `prisma migrate deploy` (and runtime fallback).
- `DATABASE_URL_POOLED`: Pooled PostgreSQL connection string (e.g. Neon `-pooler`) used at runtime by `@prisma/adapter-pg`.

## Run with Docker

```bash
cp .env.example .env
# Fill DATABASE_URL and DATABASE_URL_POOLED (or use `--profile local-db` for local Postgres)
docker compose up --build -d
```

- Web UI: `http://localhost:3000`
- Backend health: `http://localhost:4000/api/health`

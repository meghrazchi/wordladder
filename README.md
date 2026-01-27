# Wort Ladder Stack

Full-stack starter with a Vite + React frontend and a NestJS (Fastify) backend backed by Postgres via Prisma. Progressive Web App support, testing, linting, git hooks, and Docker Compose included.

## Requirements
- Node.js 18+
- npm
- Docker + Docker Compose (for containers)

## Environment
Copy `.env.example` to `.env` and adjust:
```
VITE_API_URL=http://localhost:4000
PORT=4000
API_KEY=local-dev-key
DATABASE_URL=postgresql://postgres:postgres@db:5432/wort_ladder?schema=public
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=wort_ladder
```

## Frontend (Vite + React + MUI + Tailwind)
```
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run lint
npm run test
```
State: Zustand; data: TanStack Query; PWA: `vite-plugin-pwa` (service worker auto-updates). API base URL comes from `VITE_API_URL`.

## Backend (NestJS + Fastify + Prisma)
```
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate   # requires DATABASE_URL to point at Postgres
npm run start:dev        # Fastify on http://localhost:4000
npm run test             # unit tests
npm run test:e2e         # e2e tests (uses Fastify)
```
Features: DTO validation, Swagger at `/docs`, global API-key guard (`x-api-key`, skipped on `/health`), caching, logging interceptor, Prisma + Postgres with sample `Session` model and routes under `/api/sessions`.

## Docker Compose
```
docker-compose up --build
```
Services:
- frontend: nginx serving Vite build on `localhost:5173` (build arg `VITE_API_URL` defaults to `http://backend:4000`).
- backend: NestJS on `localhost:4000` with Fastify; runs `prisma migrate deploy` before starting.
- db: Postgres 16 with persisted volume `db-data`.

## Git Hooks
Hooks are stored in `frontend/.husky` (core.hooksPath is set). Pre-commit runs lint-staged across frontend and backend. If hooks stop working: `git config core.hooksPath frontend/.husky`.

## API Map
- `GET /health` — health and cache/db status (public)
- `GET /docs` — Swagger UI
- `POST /api/sessions` / `GET /api/sessions` — sample domain module (requires `x-api-key` if set)

## Notes
- Swagger/Prisma assume Postgres; update `DATABASE_URL` for other targets.
- `npm audit` may flag optional vulnerabilities; review before applying `npm audit fix`.

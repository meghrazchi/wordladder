# Word Ladder Stack

Full-stack app with Vite + React (frontend) and NestJS + Fastify + Prisma (backend) on Postgres. Includes PWA support, testing, linting, git hooks, Docker Compose, and GitLab CI/CD for build/test/deploy.

## Study Page
![Study Page with the active card, review actions, semantic search, milestones, and learner stats](docs/screenshots/study-page.png)

This is the Study Page. It presents one active card at a time with lemma details, pronunciation, notes, and an example sentence, then offers three review outcomes: `Retry later`, `Easy pass (don't repeat)`, and `Pass & schedule review`. The right panel includes semantic search, review queue status, milestones, and quick usage guidance, and the lower stat cards summarize current learning progress (queue, streak, weekly goal, reviews, activity points, and AI tokens). Offline-ready and API heartbeat indicators are shown in-page.

## Requirements
- Node.js 24.13.0+
- npm
- Docker + Docker Compose (for containers)

## Environment
Copy `.env.example` to `.env` for local dev. Key vars:
```
VITE_API_URL=http://localhost:4000
VITE_GOOGLE_CLIENT_ID=your-google-web-client-id.apps.googleusercontent.com
DATABASE_URL=postgresql://postgres:postgres@db:5432/wort_ladder?schema=public
API_KEY=local-dev-key
GOOGLE_CLIENT_ID=your-google-web-client-id.apps.googleusercontent.com
RATE_LIMIT_ENABLED=true
RATE_LIMIT_GLOBAL_LIMIT=300
RATE_LIMIT_GLOBAL_WINDOW_MS=60000
SMTP_HOST=...
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM="Word Ladder <no-reply@wort-ladder.meghrazchi.com>"
APP_ORIGIN=http://localhost:5173
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.2
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
# Optional override:
# OPENAI_API_URL=https://api.openai.com/v1/chat/completions
# OPENAI_EMBEDDING_API_URL=https://api.openai.com/v1/embeddings
```
In production, set these as protected GitLab variables:
- Required: `VITE_API_URL` (e.g., https://api-word-ladder.meghrazchi.com), `APP_ORIGIN` (e.g., https://web-word-ladder.meghrazchi.com), `APP_BASE_URL` (public frontend URL for environment metadata), `DATABASE_URL`, `POSTGRES_*`, `API_KEY`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `OPENAI_API_KEY`, deploy SSH vars (`DEPLOY_SSH_HOST`, `DEPLOY_SSH_USER`, `DEPLOY_SSH_KEY_BASE64`, `DEPLOY_PATH`, optional `DEPLOY_SSH_PORT`).
- Optional auth: `GOOGLE_CLIENT_ID` for backend token verification and `VITE_GOOGLE_CLIENT_ID` for the frontend Google sign-in button. In most setups they should be the same Google OAuth Web client ID.
- Optional AI: `OPENAI_MODEL` (defaults to `gpt-5.2`), `OPENAI_API_URL` (defaults to OpenAI chat completions URL).
- Optional rate limiting: `RATE_LIMIT_ENABLED`, `RATE_LIMIT_GLOBAL_LIMIT`, and `RATE_LIMIT_GLOBAL_WINDOW_MS` tune the backend global limiter. Sensitive auth and admin routes also have stricter route-specific caps in code.
- Optional: `FRONTEND_PORT` (default 8080), `VITE_PWA_DISABLED` (default true), `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `GUEST_DAILY_WORDS`, `VOCAB_GUEST_DAILY_LIMIT`.

Production deploy safety:
- GitLab deploy job now fails fast when `OPENAI_API_KEY` is empty.

## Frontend (Vite + React + MUI + Tailwind)
```
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run lint
npm run test
```
State: Zustand; data: TanStack Query; PWA via `vite-plugin-pwa`. API base comes from `VITE_API_URL`.

## Backend (NestJS + Fastify + Prisma)
```
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate   # DATABASE_URL must point at Postgres
npm run start:dev        # http://localhost:4000
npm run test             # unit tests
npm run test:e2e         # e2e tests
```
Features: DTO validation, Swagger at `/docs`, API-key guard (`x-api-key`, skipped on `/health`), caching, logging interceptor, vocabulary/session modules, and SMTP mailer (falls back to log if not configured).

Rate limiting:
- Global backend limiter defaults to `300` requests per `60s` per IP or bearer token fingerprint.
- Auth endpoints and admin write paths use stricter route-specific limits.
- Health checks and Swagger docs are excluded.

## Docker Compose (local)
```
docker-compose up --build
```
Services:
- frontend (nginx) on `localhost:5173` (build arg `VITE_API_URL` defaults to `http://backend:4000`)
- backend on `localhost:4000` (runs `prisma migrate deploy` at start)
- db: Postgres 16 with `pgvector` (`pgvector/pgvector:pg16`) and volume `db-data`

## CI/CD (GitLab)
- Stages: test → build → deploy
- Tests: backend `npm test --runInBand`, frontend `npm test`
- Build: multi-arch images pushed to GitLab registry
- Deploy: SSH to target host, renders `deploy/docker-compose.gitlab.yml`, writes `.env`, `docker compose pull && up -d`

## Git Hooks
Hooks live in `frontend/.husky`; lint-staged runs on frontend/back end. If hooks break: `git config core.hooksPath frontend/.husky`.

## API Map
- `GET /health` — health/cache/db status (public)
- `GET /docs` — Swagger UI
- `POST /api/sessions` / `GET /api/sessions` — session module
- `POST /api/auth/register`, `/login`, `/google`, `/verify`, `/forgot-password`, `/reset-password`, `/refresh`
- `GET /api/vocabulary/daily`, `/stats`, `POST /api/vocabulary/review`
- `GET /api/vocabulary/semantic-search`
- `POST /api/ai-conversation/sessions/start`
- `POST /api/ai-conversation/sessions/:sessionId/message`
- `GET /api/ai-conversation/sessions`
- `GET /api/ai-conversation/sessions/:sessionId`
- `POST /api/ai-conversation/sessions/:sessionId/close`
- `POST /api/ai-writing-review/review`
- `GET /api/ai-writing-review/history`
- `GET /api/ai-writing-review/:reviewId`

## AI Conversation Practice
- Available for authenticated users only (not guest IDs).
- Uses AI wallet tokens; each assistant reply costs 2 tokens.
- Requires backend `OPENAI_API_KEY`.
- Model selection:
  - Default: `OPENAI_MODEL=gpt-5.2`
  - Compatibility fallback is handled in backend when needed.

## AI Writing Reviewer
- Available for authenticated users only (not guest IDs).
- Detects writing language from submitted text.
- Returns corrected text plus inline issue hints (start/end offsets, replacement, explanation).
- Explanations are generated in the selected UI language (`lang` input).
- Uses AI wallet tokens; each review costs 3 tokens and awards activity points.
- Every review is logged in `AiWritingReview` for later history/audit.

## Semantic Vocabulary Search
- Uses PostgreSQL `pgvector` (`Vocabulary.embedding`).
- Endpoint: `GET /api/vocabulary/semantic-search`.
- Returns hybrid-ranked results (semantic vector similarity + keyword fallback).
- Embeddings are synced on vocabulary create/update in admin API.
- Admin backfill endpoint: `POST /api/admin/vocabulary/embeddings/backfill` with optional `{ "limit": 200 }`.

### Migration recovery (`P3018`, vector extension not available)
If you hit:
`ERROR: extension "vector" is not available`

1. Ensure DB runs with pgvector image (`pgvector/pgvector:pg16`).
2. Mark failed migration as rolled back:
```bash
cd backend
npx prisma migrate resolve --rolled-back 20260415112000_add_vocabulary_embeddings
```
3. Re-apply migrations:
```bash
npx prisma migrate deploy
```

## Vocabulary import
One-off: `docker compose run --rm -e DATABASE_URL=... backend sh -c "npm run db:import:vocab"` (uses `scripts/import-vocab-sql.ts`).

## Notes
- Ensure CORS and APP_ORIGIN/VITE_API_URL are set per environment.
- Keep secrets in GitLab protected/masked variables, not in git.

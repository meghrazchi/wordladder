# Backend (NestJS + Fastify + Prisma)

Backend API for Wort Ladder.

## Requirements
- Node.js 24.13.0+
- npm
- PostgreSQL

## Setup
```bash
npm install
npm run prisma:generate
npm run prisma:migrate
npm run start:dev
```

API runs on `http://localhost:4000` by default.

## Key Environment Variables
- `DATABASE_URL`
- `API_KEY`
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `APP_ORIGIN`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- `OPENAI_API_KEY` (required for AI Conversation)
- `OPENAI_MODEL` (optional, default `gpt-5.2`)
- `OPENAI_API_URL` (optional override, chat-completions endpoint)

## AI Conversation Practice
- Endpoints:
  - `POST /api/ai-conversation/sessions/start`
  - `POST /api/ai-conversation/sessions/:sessionId/message`
  - `GET /api/ai-conversation/sessions`
  - `GET /api/ai-conversation/sessions/:sessionId`
  - `POST /api/ai-conversation/sessions/:sessionId/close`
- Auth rule: authenticated users only.
- Token rule: each assistant reply costs 2 AI tokens from rewards wallet.

## Useful Commands
```bash
# Build
npm run build

# Unit tests
npm run test -- --runInBand --watchman=false

# Prisma deploy migration (production/container startup)
npm run prisma:deploy
```

## Docker
Container startup command applies migrations automatically:
```bash
npx prisma migrate deploy && node dist/src/main.js
```

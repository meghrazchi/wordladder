# syntax=docker/dockerfile:1

FROM node:24.13.0-alpine AS builder
WORKDIR /app
ENV HUSKY=0
RUN apk add --no-cache openssl
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
ARG DATABASE_URL=postgresql://postgres:postgres@db:5432/wort_ladder?schema=public
ENV DATABASE_URL=${DATABASE_URL}
RUN npm run prisma:generate
COPY . .
RUN npm run build

FROM node:24.13.0-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HUSKY=0
# Sendmail binary for nodemailer sendmail transport
RUN apk add --no-cache openssl msmtp && ln -sf /usr/bin/msmtp /usr/sbin/sendmail
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]

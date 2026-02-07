# syntax=docker/dockerfile:1

FROM node:18-alpine AS deps
WORKDIR /app
ENV HUSKY=0
COPY package*.json ./
RUN npm ci

FROM node:18-alpine AS build
WORKDIR /app
ENV HUSKY=0
ARG VITE_API_BASE=http://localhost:4000/api
ARG VITE_API_KEY=
ENV VITE_API_BASE=${VITE_API_BASE}
ENV VITE_API_KEY=${VITE_API_KEY}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runner
WORKDIR /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist ./
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

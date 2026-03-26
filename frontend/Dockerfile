# syntax=docker/dockerfile:1

FROM node:24.13.0-alpine AS deps
WORKDIR /app
ENV HUSKY=0
COPY package*.json ./
RUN npm ci

FROM node:24.13.0-alpine AS build
WORKDIR /app
ENV HUSKY=0
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=${VITE_API_URL}
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ARG VITE_PWA_DISABLED=true
ENV VITE_PWA_DISABLED=${VITE_PWA_DISABLED}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runner
WORKDIR /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist ./
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

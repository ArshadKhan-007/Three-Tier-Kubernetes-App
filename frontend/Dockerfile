# =========================
# Stage 1 -> Build React App
# =========================
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# =========================
# Stage 2 -> Serve via Nginx
# =========================
FROM nginx/nginx-unprivileged:1.30.9-alpine-slim

# Keep the existing service and health-check port (80) without running as root.
USER root
RUN apk upgrade --no-cache \
    && apk add --no-cache libcap-setcap \
    && setcap cap_net_bind_service=+ep /usr/sbin/nginx
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
ENV BACKEND_HOST=backend-service
ENV BACKEND_PORT=8000
USER 101
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

# ---- Builder stage ----
FROM node:20-alpine AS builder
WORKDIR /app

# Install deps (leverages layer cache via both lockfiles)
COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm install

# Build the shared package first (API depends on it)
COPY packages/shared packages/shared
RUN npm run build -w @university-erp/shared

# Generate Prisma client + build API
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate
RUN npm run build -w @university-erp/api

# ---- Runtime stage ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/apps/api/prisma apps/api/prisma

WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/main.js"]
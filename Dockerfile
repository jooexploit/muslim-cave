# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Base Runtime Environment
# ==============================================================================
FROM node:20-bookworm-slim AS base
WORKDIR /app
ENV DEBIAN_FRONTEND=noninteractive
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

# Install tini for PID 1 signal forwarding and zombie reaping, plus ca-certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    tini \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Enable and pin pnpm
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate

# ==============================================================================
# Stage 2: Monorepo Dependencies Installation (Cache Optimized)
# ==============================================================================
FROM base AS deps
WORKDIR /app

# Copy root workspace configurations and lockfiles
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/types/package.json ./packages/types/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

# Install workspace dependencies with BuildKit pnpm store cache mount
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ==============================================================================
# Stage 3: Monorepo Builder & Dependency Pruning
# ==============================================================================
FROM deps AS builder
WORKDIR /app

# Copy full application source code
COPY . .

# Generate Prisma Client for PostgreSQL schema
RUN pnpm --filter @muslim-cave/api prisma:generate

# Build shared packages and services
RUN pnpm --filter @muslim-cave/types build
RUN pnpm --filter @muslim-cave/api build

# Build Next.js Web Application in Standalone Mode
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @muslim-cave/web build

# Prune production-only dependencies for API and Worker services
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @muslim-cave/api --prod deploy /app/pruned/api

# Ensure Prisma engines and generated client exist in pruned deployment
# Follow pnpm's client links to copy the generated client and engine beside the deployed package.
RUN cp -R /app/apps/api/node_modules/@prisma/client/../../.prisma/client/. \
    /app/pruned/api/node_modules/@prisma/client/../../.prisma/client/

# ==============================================================================
# Stage 4: Database Migration Runner (Ephemeral Container)
# ==============================================================================
FROM base AS migrator
WORKDIR /app

# Copy Prisma schema, migrations, and CLI tools from builder
COPY --from=builder /app/apps/api/prisma ./prisma
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# Run as non-root node user
USER node

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["apps/api/node_modules/.bin/prisma", "migrate", "deploy", "--schema=prisma/schema.prisma"]

# ==============================================================================
# Stage 5: Production API Runner (Lean NestJS Modular Monolith)
# ==============================================================================
FROM base AS api
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV ENABLE_MUSIC_FREE_WORKER=false
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

# Create media directories and assign permissions to non-root user
RUN mkdir -p /storage/audio /storage/images \
    && chown -R node:node /storage /app

# Copy pruned production runtime from builder
COPY --from=builder --chown=node:node /app/pruned/api ./
COPY --from=builder --chown=node:node /app/apps/api/dist ./dist

USER node

EXPOSE 4000

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:4000/api/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/src/main.js"]

# ==============================================================================
# Stage 6: Production Worker Runner (Dedicated AI Separation & Audio Worker)
# ==============================================================================
FROM base AS worker
WORKDIR /app

ENV NODE_ENV=production
ENV ENABLE_MUSIC_FREE_WORKER=true
ENV SEPARATION_PYTHON_PATH="/opt/ai-venv/bin/python"
ENV SEPARATION_MODEL_CACHE_DIR="/storage/models"
ENV STORAGE_LOCAL_DIR="/storage/audio"

# Install Python 3, venv, ffmpeg, ffprobe for audio analysis and vocal extraction
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Create virtual environment and install pinned audio-separator and CPU-only PyTorch
RUN python3 -m venv /opt/ai-venv \
    && /opt/ai-venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/ai-venv/bin/pip install --no-cache-dir \
       --index-url https://download.pytorch.org/whl/cpu \
       "torch>=2.0.0" \
    && /opt/ai-venv/bin/pip install --no-cache-dir \
       "onnxruntime>=1.18.0,<2.0.0" \
       "audio-separator==0.48.0"

# Setup non-root permissions for python venv and storage
RUN mkdir -p /storage/audio /storage/models \
    && chown -R node:node /opt/ai-venv /storage /app

# Copy pruned production runtime and compiled worker from builder
COPY --from=builder --chown=node:node /app/pruned/api ./
COPY --from=builder --chown=node:node /app/apps/api/dist ./dist

USER node

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/src/worker.js"]

# ==============================================================================
# Stage 7: Production Next.js Web Runner (Standalone Mode)
# ==============================================================================
FROM node:20-bookworm-slim AS web
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV NEXT_TELEMETRY_DISABLED=1

# Install tini for clean signal handling
RUN apt-get update && apt-get install -y --no-install-recommends \
    tini \
    && rm -rf /var/lib/apt/lists/*

# Create dedicated non-root nextjs system user
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 nextjs

# Copy standalone build output, public static assets, and pre-rendered pages
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "apps/web/server.js"]

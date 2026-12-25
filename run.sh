#!/usr/bin/env bash
# Muslim Cave — one-command launcher.
#
# Usage:
#   ./run.sh          (or: bash run.sh)
#
# What it does:
#   1. Checks Docker + the Compose plugin are available.
#   2. Creates .env from .env.example if missing, generating strong random
#      secrets for password/secret fields. An existing .env is never touched.
#   3. Builds and starts the whole stack (docker compose up --build -d).
#   4. Waits for Nginx to answer, then prints the local URLs.
set -euo pipefail

cd "$(dirname "$0")"

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

# --- 1. Prerequisites -------------------------------------------------------
command -v docker >/dev/null 2>&1 || fail "Docker is not installed. Install Docker Engine/Desktop first: https://docs.docker.com/get-docker/"
docker compose version >/dev/null 2>&1 || fail "Docker Compose plugin not found. Install it: https://docs.docker.com/compose/install/"
docker info >/dev/null 2>&1 || fail "Docker daemon is not reachable. Start Docker (or add your user to the docker group) and re-run ./run.sh"

# --- 2. Environment file ----------------------------------------------------
gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'
    printf '\n'
  fi
}

set_env_value() {
  # set_env_value KEY VALUE  — replace KEY=... line in .env (value never printed)
  local key="$1" value="$2" tmp
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    $0 ~ "^" k "=" { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' .env > "$tmp"
  mv "$tmp" .env
}

if [ ! -f .env ]; then
  say "No .env found — creating one from .env.example with generated secrets"
  cp .env.example .env
  for key in POSTGRES_PASSWORD REDIS_PASSWORD MINIO_ROOT_PASSWORD \
             JWT_SECRET ADMIN_API_KEY ADMIN_PASSWORD; do
    set_env_value "$key" "$(gen_secret)"
  done
  chmod 600 .env
  say ".env created (secrets generated locally, not printed). Edit it if you need Telegram/admin settings."
else
  say "Using existing .env (left untouched)"
fi

# Host port Nginx is published on (default matches .env.example).
HTTP_PORT="$(grep -E '^HTTP_PORT=' .env | tail -n 1 | cut -d= -f2 || true)"
HTTP_PORT="${HTTP_PORT:-8080}"

# --- 3. Build & start -------------------------------------------------------
say "Building and starting Muslim Cave (first build downloads images and the"
say "Music-Free worker dependencies, so it can take a while)..."
docker compose up --build -d

# --- 4. Wait for the site ---------------------------------------------------
say "Waiting for the site on http://localhost:${HTTP_PORT} ..."
ready=""
for _ in $(seq 1 45); do
  if command -v curl >/dev/null 2>&1; then
    if curl -fsS "http://127.0.0.1:${HTTP_PORT}/nginx-health" >/dev/null 2>&1; then ready=1; break; fi
  elif command -v wget >/dev/null 2>&1; then
    if wget -qO- "http://127.0.0.1:${HTTP_PORT}/nginx-health" >/dev/null 2>&1; then ready=1; break; fi
  else
    break
  fi
  sleep 2
done

docker compose ps

if [ -n "$ready" ]; then
  say "Muslim Cave is up:"
else
  say "Containers started, but Nginx did not answer yet. Check: docker compose logs -f"
fi
printf '  Site:       http://localhost:%s\n' "$HTTP_PORT"
printf '  API health: http://localhost:%s/api/health\n' "$HTTP_PORT"
printf '  Admin:      http://localhost:%s/admin\n' "$HTTP_PORT"
printf '\n  Logs:  docker compose logs -f\n'
printf '  Stop:  docker compose down\n'
printf '  Data (Postgres/Redis/audio/models) lives in Docker volumes and survives restarts.\n'

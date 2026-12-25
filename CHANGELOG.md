# Changelog

All notable changes to Muslim Cave are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Repository documentation: `README.md`, detailed `RUNNING.md` run guide,
  `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`.
- One-command launcher `run.sh` (creates `.env` with generated secrets,
  builds and starts the Docker Compose stack) and a `Makefile`.
- `.env.example`, `.gitignore`, `.editorconfig`, `.nvmrc`.
- GitHub issue/PR templates, Dependabot config, and CI workflow
  (typecheck, test, build).

### Changed

- `docker-compose.yml` now refuses to start when core secrets are missing
  instead of falling back to weak default passwords/secrets.
- Database seed now generates fresh admin recovery codes on every run
  instead of using hardcoded ones.

## [0.1.0] - Initial import

- Initial import of the Muslim Cave codebase: NestJS API + Prisma
  (`apps/api`), Next.js PWA (`apps/web`), shared types (`packages/types`),
  Nginx config (`deploy/`), multi-stage `Dockerfile`, and
  `docker-compose.yml` (Postgres, Redis, migrator, API, Music-Free worker,
  web, Nginx; optional MinIO profile).

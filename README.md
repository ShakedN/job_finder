# JobRadar

> Junior developer roles in Israel, collected from company career pages, scored against your criteria, tracked through your application pipeline, and delivered as a daily Telegram digest.

🚧 **Status:** under active development. Current milestone: **M2, jobs module.**

## Stack

| Layer   | Tech                                                                    |
| ------- | ----------------------------------------------------------------------- |
| API     | NestJS 11 (TypeScript strict), MongoDB + Mongoose, Swagger              |
| Web     | React 19 + Vite, React Router, TanStack Query, Tailwind CSS             |
| Sources | AI-first career-page extraction (Claude) + Greenhouse / Comeet ATS APIs |
| Tests   | Jest, supertest, mongodb-memory-server                                  |
| Infra   | npm workspaces, Docker Compose, GitHub Actions, ESLint + Prettier       |

## Quick start (Docker)

```bash
cp .env.example .env
# set JWT_SECRET in .env, e.g. to the output of: openssl rand -base64 48
docker compose up --build
```

- Web app: http://localhost:8080. It shows an **"API healthy"** badge once everything is up.
- API docs (Swagger): http://localhost:8080/api/docs
- Health check: http://localhost:8080/api/health

### Try the API

```bash
# register (returns a JWT), then call a protected route with it
TOKEN=$(curl -s -X POST localhost:8080/api/auth/register -H 'content-type: application/json' \
  -d '{"email":"dev@example.com","password":"correct-horse-battery"}' | jq -r .accessToken)
curl -s localhost:8080/api/me -H "authorization: Bearer $TOKEN"
```

Every route requires a Bearer token except `/api/health`, `/api/auth/*` and the Swagger docs. In Swagger, click **Authorize** and paste the token.

Load demo jobs (fictional companies) and browse them:

```bash
docker compose exec api node dist/scripts/seed-jobs.js   # new 25 · merged duplicates 3
docker compose exec api node dist/scripts/seed-jobs.js   # run again: new 0 (deduplicated)
curl -s "localhost:8080/api/jobs?q=junior&location=tel%20aviv&limit=5" -H "authorization: Bearer $TOKEN"
```

`GET /api/jobs` supports `q` (keyword), `company`, `location`, `remote`, `sourceId`, `status` (`open`/`closed`/`all`), `seenAfter`, `sort` (`newest`/`oldest`/`relevance`), `page` and `limit`.

To make a user an admin (roles can't be changed over HTTP):

```bash
docker compose exec api node dist/scripts/set-role.js dev@example.com admin
```

## Local development

Requires Node 22 (see `.nvmrc`) and a MongoDB instance. The easiest way to get one is `docker compose up mongo -d` plus a published port, or a local install.

```bash
npm install
cp .env.example .env
npm run build:shared               # build shared types (re-run after changing them)
npm run dev:api                     # Nest API on :3000 (watch mode)
npm run dev:web                     # Vite on :5173, proxies /api → :3000
```

## Scripts

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `npm run lint`      | ESLint (type-aware) across all workspaces         |
| `npm run format`    | Prettier write (`format:check` in CI)             |
| `npm run typecheck` | `tsc --noEmit` for every workspace                |
| `npm test`          | Unit tests                                        |
| `npm run test:e2e`  | API end-to-end tests against an in-memory MongoDB |
| `npm run build`     | Build shared → api + web                          |

## Repository layout

```
apps/api         NestJS API (global prefix /api)
apps/web         React dashboard
packages/shared  Types and enums shared by both apps (@jobradar/shared)
```

## Roadmap

M0 scaffold → M1 auth → M2 jobs → M3 AI source framework + ingestion → M4 ATS providers, discovery + cron → M5 scoring → M6 application tracker → M7–M8 dashboard → M9 Telegram alerts → M10 polish & v1.0.0

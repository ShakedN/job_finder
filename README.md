# JobRadar

> Junior developer roles in Israel, collected from company career pages, scored against your criteria, tracked through your application pipeline, and delivered as a daily Telegram digest.

🚧 **Status:** under active development. Current milestone: **M0, scaffold.**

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
cp .env.example .env    # optional for now — compose has sensible defaults
docker compose up --build
```

- Web app: http://localhost:8080. It shows an **"API healthy"** badge once everything is up.
- API docs (Swagger): http://localhost:8080/api/docs
- Health check: http://localhost:8080/api/health

## Local development

Requires Node 22 (see `.nvmrc`) and a MongoDB instance. The easiest way to get one is `docker compose up mongo -d` plus a published port, or a local install.

```bash
npm install
cp .env.example .env
npm run build -w @jobradar/shared   # build shared types once (re-run after changing them)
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

# JobRadar

> A job-search agent for junior developers in Israel. Upload your CV, and JobRadar searches the web and company career pages several times a day, scores every role against your profile, sends the best matches to Telegram, and tracks your applications.

🚧 **Status:** under active development. M3 (AI career-page ingestion) is done; next is **M4, CV → profile.**

## Stack

| Layer   | Tech                                                                             |
| ------- | -------------------------------------------------------------------------------- |
| API     | NestJS 11 (TypeScript strict), MongoDB + Mongoose, Swagger                       |
| Web     | React 19 + Vite, React Router, TanStack Query, Tailwind CSS                      |
| Sources | AI-first career-page extraction (Claude, Cheerio) + Greenhouse / Comeet ATS APIs |
| Tests   | Jest, supertest, mongodb-memory-server                                           |
| Infra   | npm workspaces, Docker Compose, GitHub Actions, ESLint + Prettier                |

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

### Collect real jobs (AI career-page reader)

JobRadar reads real Israeli career pages (Mobileye, NICE, monday.com, HiBob, JFrog; see
`apps/api/src/sources/career-pages.config.ts`):

1. Each page is fetched politely: a `JobRadarBot` User-Agent, robots.txt respected, and one request per site every 2s.
2. The page is reduced to text plus numbered links.
3. An AI (Claude, or Gemini with `LLM_PROVIDER=gemini`) lists its jobs. It only picks link numbers and never writes URLs, so every job links to a real page.
4. Unchanged pages reuse the previous extraction at no AI cost.

This needs `ANTHROPIC_API_KEY` in `.env` (or `LLM_PROVIDER=gemini` plus `GEMINI_API_KEY`; Gemini has a free tier). Without a key everything else still works, and AI sources show a clear error in the run log.

```bash
docker compose exec api node dist/scripts/ingest.js            # all sources (or: ... ingest.js ai:hibob)
docker compose exec api node dist/scripts/ingest.js            # run again: new 0 · AI: cached
```

Admins can do the same over HTTP: `POST /api/ingest` (runs in the background) → `GET /api/ingest/runs` (run log with counts, token usage and errors) and `GET /api/sources`.

To add a company, add one line to `career-pages.config.ts`. It must be a page that lists its jobs as plain HTML links, not one that needs JavaScript to render them.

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

M0 scaffold → M1 auth → M2 jobs → M3 AI career-page ingestion → M4 CV → profile → M5 scoring + feed → M6 web search discovery + cron → M7 Telegram alerts → M8–M9 dashboard + application tracker → M10 polish & v1.0.0

# JobRadar — project brief for Claude Code

Repo: https://github.com/ShakedN/job_finder (product name: **JobRadar**)

## What we're building

JobRadar is a multi-user, portfolio-grade, full-stack **job-search agent** for junior developers in Israel (product direction changed 2026-12-14). It:

- turns each user's uploaded CV into an editable profile,
- searches the web several times a day for matching roles, and also reads a list of company career pages,
- scores every role against each user's profile, with reasons,
- sends new matches to Telegram,
- tracks the user's applications.

The goal is a launch-ready product that can be shared on LinkedIn. Code quality matters as much as the features.

## Stack

- **Backend:** NestJS 11 (TypeScript 6.0, strict mode; Nest 12 is ESM-only and breaks Jest on Node 22), MongoDB via Mongoose, `@nestjs/schedule` for cron, Swagger at `/api/docs`
- **Frontend:** React + TypeScript (Vite), React Router, TanStack Query, Tailwind, dnd-kit (status board), Recharts (stats)
- **Scraping:** AI-first. Native `fetch` for pages and ATS JSON APIs, Cheerio to clean/pre-process HTML, Claude (`@anthropic-ai/sdk`, added in M3) to extract jobs from arbitrary career pages. No Playwright/Puppeteer.
- **Web search (M6):** a search API behind a `SearchProvider` interface; Tavily first (free tier), Brave as an alternative. Google's Custom Search JSON API is closed to new customers.
- **Tests:** Jest for unit tests, supertest + `mongodb-memory-server` for e2e
- **Infra:** Docker Compose (mongo, api, web), GitHub Actions CI (lint, typecheck, test), ESLint + Prettier
- **Package manager:** npm workspaces

## Decisions already made (don't revisit without asking)

1. **Multi-user from day one.** `jobs` is a shared pool. `criteria`, `applications`, alert settings and alert history are per user.
2. **Sources (AI-first, decided 2026-12-06):** the main ingestion path is a generic `AiCareerPageProvider` configured with a list of career-page URLs. It fetches each page (polite rate, respects robots.txt), reduces it to text with Cheerio, and has Claude extract jobs into a fixed schema. Greenhouse and Comeet ATS JSON APIs are kept as deterministic providers where a company uses them. Guardrails: LLM output is validated with class-validator, a job's URL must appear among the page's real links or the job is dropped, pages are re-extracted only when their content hash changes, and token usage is logged per run. **AI discovery** proposes new companies/career URLs, which are added only after admin approval. Model and `ANTHROPIC_API_KEY` come from env. Gemini (`@google/genai`) is allowed as an interim provider behind the same `JobExtractor` interface, selected with `LLM_PROVIDER=gemini` (approved 2026-12-09); Claude remains the target. Propose the specific Israeli companies before implementing them. M3 companies (approved 2026-12-08): Mobileye, NICE, monday.com, HiBob, JFrog, in `apps/api/src/sources/career-pages.config.ts`. The AI returns link ids (never URLs). Big pages are extracted in chunks. Descriptions are not extracted yet (detail-page enrichment is a follow-up).
   **Web search discovery (decided 2026-12-14, built in M6):**
   - The AI turns user profiles into search queries. Queries are normalized and shared across similar profiles.
   - A search API returns links. Search results are only **links to visit**; job data always comes from the company's page or ATS JSON API.
   - ATS hits (Greenhouse, Comeet, Lever) use their public JSON APIs. Other pages go through the AI extractor.
   - LinkedIn, Indeed, AllJobs, Glassdoor, Drushim, JobMaster and login-walled sites are never fetched: a domain blocklist is applied to search results.
   - Cost controls: daily caps on searches and AI pages, a URL cache, and a query cache per profile version.
   - Boards found by search are proposed as recurring sources and need admin approval.
3. **Alerts:** Telegram first. Users link their account by sending `/start` to the bot, which stores their chat ID. Email may be added later through the same interface.
4. **Auth:** register/login with email + password (**argon2id**, chosen over bcrypt in M1: memory-hard, no 72-byte truncation), JWT access token, global guard with `@Public()` opt-out, `user | admin` roles via `@Roles()`. Login/register are rate-limited with `@nestjs/throttler`.
5. **CV → profile (decided 2026-12-14, built in M4):**
   - Users upload a PDF CV, and the LLM reads it directly (no PDF library) into a validated, editable profile: skills, years, target roles, locations, include/exclude keywords.
   - The profile replaces the brief's "criteria". We store the profile, not the PDF, and users can delete it.
   - With `LLM_PROVIDER=gemini` (free tier), the upload requires explicit consent.

## Architecture

```
React dashboard ──REST + JWT──▶ NestJS API ──▶ MongoDB
                                 ├─ auth, users
                                 ├─ jobs            (shared pool, query/filter)
                                 ├─ sources         (SourceProvider[] via multi-provider token)
                                 ├─ ingestion       (fetch → normalize → dedupe upsert → run log)
                                 ├─ profile         (per user: CV → editable profile/criteria)
                                 ├─ discovery       (profile → search queries → search API → links → extract)
                                 ├─ scoring         (pure service → { score, reasons[] })
                                 ├─ applications    (per user, status history)
                                 ├─ alerts          (AlertChannel[]: Telegram; daily digest)
                                 ├─ stats
                                 └─ scheduler       (cron: discovery + ingestion several times a day, alerts)
```

### Key design rules

- **Pluggable sources:** each source implements
  `interface SourceProvider { id: string; name: string; fetchJobs(): Promise<RawJob[]> }`
  and is registered through a Nest multi-provider token. Adding a company should mean adding one class or one config entry, with no changes to the ingestion code.
- **Dedupe:**
  - Normalize URLs: lowercase the host, strip `utm_*`/tracking params, the hash and the trailing slash.
  - Put a unique index on `normalizedUrl` and ingest with `upsert`.
  - Set `firstSeenAt` on insert and `lastSeenAt` on every run. Set `closedAt` when a job disappears from its source.
- **Ingestion runs:** each run is logged in `ingestionRuns` with source, start/end time, fetched/new/updated/closed counts and errors. One failing source must not stop the others.
- **Scoring:** `ScoringService` is pure and fully unit-tested. Inputs:
  - years of experience extracted from the description (regex, e.g. "2+ years", "3-5 years"),
  - location match,
  - keyword hits (include/exclude),
  - seniority words in the title (a penalty for Senior/Lead/Staff/Principal; a bonus for Junior/Entry/Graduate).

  It returns `{ score: 0-100, reasons: string[] }`. The UI shows the reasons.

- **Applications:** statuses are `saved | applied | interview | offer | rejected`. Each application has notes and a dated status history `{ status, at, note }`. There is one application per (user, job).
- **Validation:** `class-validator` DTOs everywhere, with a global `ValidationPipe` (whitelist, forbidNonWhitelisted, transform). Env config is validated at boot.
- **Errors:** a global exception filter with a consistent error shape. Never leak stack traces.
- **Secrets:** only in `.env`, never committed. Keep `.env.example` up to date.
- **Shared types:** enums and DTO types used by both apps live in `packages/shared`.

## Folder structure

```
job_finder/
├─ apps/
│  ├─ api/
│  │  ├─ src/
│  │  │  ├─ auth/ users/ jobs/ criteria/ scoring/
│  │  │  ├─ sources/        (source.interface.ts, providers/*.provider.ts)
│  │  │  ├─ ingestion/      (ingestion.service.ts, url-normalizer.ts)
│  │  │  ├─ applications/ alerts/ (channels/) stats/ scheduler/
│  │  │  ├─ common/         (filters, guards, pipes, decorators)
│  │  │  └─ config/
│  │  └─ test/              (e2e specs + fixtures: saved career-page JSON/HTML)
│  └─ web/src/              (api/ features/{auth,jobs,board,stats,settings}/ components/ routes/)
├─ packages/shared/
├─ docker-compose.yml  .env.example  .github/workflows/ci.yml
├─ docs/                    (screenshots, demo.gif)
└─ README.md
```

## Milestones

Every milestone is small, ends with a working demo, and is committed and pushed separately.

| #   | Milestone                                                                                                       | Demo                                                                |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| M0  | Scaffold: npm workspaces, Nest + Vite skeletons, shared package, Docker Compose, lint/format, CI, `/api/health` | `docker compose up` → the web page shows "API healthy"              |
| M1  | Auth + users: register/login, JWT guard, `/me`                                                                  | Protected routes return 401 without a token and 200 with one        |
| M2  | Jobs module: schema + indexes, URL normalizer + dedupe, list/filter/paginate endpoints, seed script             | Seeded jobs can be filtered in Swagger                              |
| M3  | Source framework + AI career-page provider + `POST /ingest` (admin) + run log                                   | Real jobs appear, and a second run adds 0 duplicates                |
| M4  | CV → profile: upload a PDF CV, AI builds an editable profile (skills, years, roles, locations, keywords)        | Upload a CV in Swagger → the profile appears and can be edited      |
| M5  | Scoring + per-user feed with reasons; job detail pages fetched for descriptions (after a title pre-filter)      | The feed is sorted by score with a "why it matched" for each job    |
| M6  | Web search discovery: profile → shared queries → search API → ATS JSON / AI extractor; cron; budgets            | A discovery run adds jobs from companies that are not in the config |
| M7  | Telegram alerts: bot linking via `/start`, new matches above a threshold after each run, no repeat alerts       | Triggering a run sends a Telegram message                           |
| M8  | Dashboard I: login/register, CV upload, profile editing, scored feed, save/apply (+ application API)            | The full flow works in the browser                                  |
| M9  | Dashboard II: application status history, drag-and-drop board, stats page                                       | Kanban + charts                                                     |
| M10 | Polish: coverage pass, README (setup, architecture, screenshots, demo GIF), `v1.0.0` tag                        | A fresh clone runs with one command                                 |

## How to work

- **Plan first.** At the start of each milestone, use plan mode. Show the plan (files to create or change, the approach, the tests) and wait for my approval before writing code.
- **Ask before big decisions:** new dependencies beyond the stack above, schema changes to existing collections, changing a decision listed above, or anything hard to reverse. Small implementation choices are yours; mention them in the summary.
- **Tests come with the code,** not after it. Scrapers are tested against saved fixtures, so tests never hit live sites; the LLM client is mocked, so tests never call the live API. Scoring and the URL normalizer get thorough unit tests. Each API module gets at least one e2e happy path and one validation/auth failure.
- **Definition of done for a milestone:**
  - lint, typecheck and all tests pass,
  - `docker compose up` works from a clean state,
  - the demo step works,
  - the README is updated if setup changed.
- **Commits:** Conventional Commits (`feat(ingestion): dedupe jobs by normalized URL`). Commit at the end of each milestone (smaller commits within one are fine), tag it (`m3-first-source`) and push to `main`.
- **End each milestone** with a short summary: what was built, how to run the demo, decisions made and anything left open. Then stop and wait for me before starting the next milestone.
- **Scraping etiquette:** use a descriptive User-Agent, a polite request rate, and respect robots.txt. Don't scrape pages that require login.

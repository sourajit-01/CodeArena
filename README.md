<p align="center">
  <img src="docs/codearena-mark.svg" alt="" width="56" height="56">
</p>

<h1 align="center">CodeArena</h1>

<p align="center"><strong>Competitive programming practice platform and online judge</strong></p>

<p align="center">
  <a href="https://codearena-play.vercel.app/"><img alt="Open the live CodeArena site" src="https://img.shields.io/badge/Live%20Site-Vercel-6366F1?style=for-the-badge&amp;logo=vercel&amp;logoColor=white"></a>
  <img alt="Next.js frontend" src="https://img.shields.io/badge/Frontend-Next.js-18181B?style=for-the-badge&amp;logo=nextdotjs&amp;logoColor=white">
  <img alt="Spring Boot API" src="https://img.shields.io/badge/API-Spring%20Boot-388E3C?style=for-the-badge&amp;logo=springboot&amp;logoColor=white">
  <img alt="PostgreSQL database" src="https://img.shields.io/badge/Database-PostgreSQL-336791?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-B45309?style=for-the-badge"></a>
</p>

---

## 📌 Overview

CodeArena brings algorithm practice, timed contests, and an online judge into one workspace. Browse **100 original problems** from Easy to Hard, run a sample in the editor, and submit a solution to be graded against the full test suite.

**[Open CodeArena Play](https://codearena-play.vercel.app/)** to browse the catalog or create an account to submit code. The [Rulebook](https://codearena-play.vercel.app/rulebook) explains how judging and contest scoring work.

## ✨ Key features

- **Problem catalog** — 100 original problems with topic and difficulty filters, examples, hints, and editorials. The development catalog includes 300 validated fixtures.
- **Code editor** — write and run C, C++, Java, or Python in Monaco, with starter templates and a dark layout that adapts to mobile.
- **Online judge** — run a sample or your own input before submitting. See expected and actual output on visible cases, a verdict, and the number of cases passed.
- **Practice tools** — start with Signal Pair or Signal Sprint, save drafts, organize study lists with private notes, and compare submissions.
- **Contests and progress** — register for scheduled contests, follow standings, and review practice activity and solved topics.
- **Rulebook** — open animated verdict explanations and look up language and contest rules. The page respects reduced-motion preferences.
- **ArenaAI** — an optional Gemini-powered mentor for hints and debugging guidance when configured.

## 🛠️ Technology stack

| Layer | Technologies |
| --- | --- |
| Interface | Next.js, React, TypeScript, Tailwind CSS, Monaco |
| API and accounts | Java 21, Spring Boot, Spring Security, HTTP-only session cookies |
| Data | PostgreSQL, Flyway, Neon PostgreSQL on the hosted site |
| Code execution | Vercel Sandbox on the hosted site, Judge0 worker with RabbitMQ in Docker Compose |
| Optional services | Redis for ranking caches and live updates, FastAPI and Gemini for ArenaAI |
| Deployment and tests | Vercel, Docker Compose, Playwright, Vitest, JUnit |

## 🏗️ Architecture

```mermaid
flowchart LR
    Learner["Browser"] --> Web["Next.js workspace"]
    Web --> API["Spring Boot API"]
    API --> DB[("PostgreSQL")]
    API --> Runner["Vercel Sandbox judge"]
    API -.-> Mentor["FastAPI mentor · optional"]

    classDef web fill:#ede9fe,stroke:#7c3aed,color:#2e1065;
    classDef services fill:#e0e7ff,stroke:#4f46e5,color:#1e1b4b;
    classDef data fill:#dbeafe,stroke:#2563eb,color:#172554;
    class Learner,Web web;
    class API,Runner,Mentor services;
    class DB data;
```

The browser uses the same origin for the site and API calls. PostgreSQL stores accounts, problems, drafts, submissions, and contest records. The hosted judge executes submitted code in isolated environments with network access disabled. The API compares output with the expected answer and returns hidden-test results as aggregate counts.

## 🚀 Run the project locally

### Frontend demo

Use Node.js 24 and npm. The public catalog, Rulebook, browser demo, and local drafts work with the frontend by itself.

```sh
git clone https://github.com/sourajit-01/CodeArena.git
cd CodeArena/apps/web
npm ci
npm run dev
```

Open [CodeArena locally](http://localhost:3000/). To use a separate API, set `ARENA_API_ORIGIN` before starting the web app. It defaults to `http://127.0.0.1:8080` in local development.

### Full stack with Docker Compose

From the repository root, copy the example configuration to `.env`. Set `ARENA_DB_PASSWORD`, `ARENA_RABBIT_PASSWORD`, and `ARENA_JWT_SECRET`. Use a URL-safe broker password and a signing secret of at least 32 bytes.

```sh
cp .env.example .env
docker compose up --build
```

Open [CodeArena locally](http://localhost:3000/) and register a development account. To enable judging with Compose, configure the `ARENA_JUDGE_*` variables for an authenticated HTTPS Judge0 service and start the `judge` profile. For ArenaAI, configure the `ai` profile and Gemini credentials. The [operations guide](docs/operations.md) covers test commands, API routes, and development configuration.

## 🧪 Development and tests

```sh
python scripts/build_catalog.py
mvn -B -ntp -f services/backend/pom.xml verify
cd apps/web
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The backend integration suite uses PostgreSQL through Testcontainers and requires Docker. The catalog script validates the authored test fixtures and regenerates the public and backend catalogs.

## ☁️ Deployment

**Live site** · [codearena-play.vercel.app](https://codearena-play.vercel.app/)

The Vercel site serves the Next.js app from `apps/web` and forwards `/api/v1` requests to the separately deployed Spring Boot API. The API uses `services/backend/Dockerfile.vercel`, Neon PostgreSQL, and an authenticated Vercel Sandbox judge. The live site supports registration, sign-in, and judging for all four languages. ArenaAI requires separate configuration.

| Setting | Purpose |
| --- | --- |
| `ARENA_API_ORIGIN` | Reachable HTTPS API origin for the frontend |
| `PORT`, `ARENA_FORWARD_HEADERS` | Set the API container port to `8080` and use the `native` forwarded-header strategy on Vercel |
| `ARENA_ORIGIN`, `ARENA_SECURE_COOKIES`, `ARENA_JWT_SECRET` | Public site origin, HTTPS cookies, and API session signing |
| `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | PostgreSQL connection settings for the API. It prefers `PGHOST_UNPOOLED` when available. |
| `ARENA_JUDGE_ENABLED`, `ARENA_JUDGE_URL`, `ARENA_JUDGE_KEY` | Enable judging and provide the full HTTPS URL for the web project's `/api/internal/judge` route and its shared server-side key |
| `ARENA_JUDGE_SNAPSHOT` | Toolchain snapshot in the frontend project with C, C++, Java, and Python installed |

The web project also needs the shared `ARENA_JUDGE_KEY` as a server-side secret. The hosted runner uses the Vercel project's OIDC identity. Keep database and signing credentials on the API project.

## 📂 Project structure

| Path | Responsibility |
| --- | --- |
| `apps/web` | Next.js site, editor, practice tools, and hosted judge route |
| `services/backend` | Spring Boot API, migrations, accounts, submissions, and scoring |
| `services/ai-service` | Optional FastAPI mentor |
| `content` and `scripts` | Original problems, fixture verification, and smoke tests |
| `infrastructure` | Nginx, monitoring, and load-test configuration |

See the [workspace preview](docs/screenshots/workspace.png), [implementation status](PROJECT_STATUS.md), and [architecture notes](docs/architecture.md).

## 📄 License

CodeArena is released under the [MIT License](LICENSE). The landing illustration was created for this project using image generation.

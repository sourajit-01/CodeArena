# CodeArena implementation status

CodeArena runs locally with Docker Compose and is deployed publicly at [CodeArena Play](https://codearena-play.vercel.app/). The live deployment uses a Spring Boot API, Neon PostgreSQL, and Vercel Sandbox for code judging. Registration, login, sample runs, and final verdicts have been exercised against the public deployment.

| Phase | Delivered | Open work |
| --- | --- | --- |
| 1 · Foundation | Next.js, Spring Boot, PostgreSQL/Flyway, email/password accounts, verification and reset by SMTP, rotating sessions, RBAC, public profile basics, account deletion | Google/GitHub OAuth, avatar uploads, self-serve username changes |
| 2 · Problems | 100 original problems, 300 checked fixtures, difficulty filters, starter sample, study lists and private notes, draft resume, mobile workspace tabs, C/C++/Java/Python | Acceptance sorting, broader SQL coverage, full problem-authoring UI |
| 3 · Judge | Vercel Sandbox execution in production, Compose Judge0 client and RabbitMQ worker, submission history, expected and actual output for visible cases, retry leases, and submission comparison | Portable sandbox suite and worker and broker crash-load tests |
| 4 · Contests | Self-paced Signal Sprint, unrated scheduling, registrations, server-enforced entry and deadlines, ICPC scoring, freeze, public and periodic standings, Redis global cache | Private/invite/virtual contests, formal ratings and history, WebSocket ranking push and country/friends groups |
| 5 · Learning | Topic analytics, practice recommendations, curated paths, timed self-review interviews, optional FastAPI/Gemini mentor with four hint modes | Live Gemini acceptance testing, pgvector/RAG, automated interview assessment, per-topic prerequisite and reminder tools |
| 6 · Community | Posts, comments, votes, reports, basic moderation API, shareable profiles with optional topic and contest statistics, server-awarded milestones, streaks, notifications | Followers, threaded replies, Markdown sanitization and rendering, broader mastery badges, XP and missions |
| 7 · Operations | Live Vercel deployment, Dockerfiles, Compose, CI, Nginx, Prometheus/Grafana config, migrations, and operations docs | OpenTelemetry, production CSP, secret rotation drills, and full distributed integration verification |

Judge execution starts disabled in Docker Compose until a dedicated Judge0 service is configured. The public site uses the Vercel Sandbox runner. ArenaAI requires Gemini configuration. Contest rankings use server records, and the public catalog is available without an account.

## Verified locally

- The 100 reference implementations passed all 300 authored fixtures.
- Frontend lint, strict TypeScript, Vitest, and the production Next.js build passed.
- Five browser tests passed, including the starter sample, dark-only appearance, editor languages, mobile panes, full catalog, practice round, persisted study notes, draft resume, profile sharing, and account deletion. The repository includes updated screenshots.
- Eight Java tests passed against the upgraded local database where applicable. They cover judge rules, streak calculations, study-list ownership, hidden-case privacy, submission comparison data, and contest scoring. Flyway applied the study-list and privacy migration to the existing local database.
- FastAPI output-validation tests passed. The two catalog benchmark runs recorded 77.66 ms and 98.00 ms p95. The Docker Testcontainers wrapper, live Judge0 runs, RabbitMQ/Redis integration and live Gemini calls remain unverified.

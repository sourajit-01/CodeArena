# Setup, API and operations

## Runtime and dependencies

The web app uses Next.js 16, React 19 and Node.js 24. Spring Boot 3.5 runs on Java 21 and Maven 3.9. Python 3.12 is the container baseline for FastAPI. The stack uses PostgreSQL, Redis and RabbitMQ containers. [Next.js support policy](https://nextjs.org/support-policy) · [Spring Boot 3.5 system requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html)

Flyway runs the migrations and the application imports the original catalog at startup. A second startup preserves existing problem slugs and their fixtures. Use one Compose project and a persistent database volume for local development.

To bootstrap a local administrator, register (and verify if required), then use PostgreSQL as a privileged operator to assign the account the `ADMINISTRATOR` role. Only do this for accounts you control. Use MFA on the production infrastructure account that can make this change.

```sql
update users set role='ADMINISTRATOR' where username='your_registered_username';
```

## API reference

OpenAPI is served at `/v3/api-docs` and the Swagger UI is served at `/swagger-ui/index.html` on the private backend. JSON writes from browser clients include `X-CodeArena: web`. Set `ARENA_ORIGIN` to the exact origin that will serve the UI. Authenticated endpoints use same-origin cookies.

| Endpoint group | Examples |
| --- | --- |
| Accounts | `POST /api/v1/auth/register`, `POST /api/v1/auth/refresh`, `GET /api/v1/users/me` |
| Practice | `GET /api/v1/problems?difficulty=Easy&page=0&size=20`, `GET /api/v1/problems/daily` |
| Personal study | `GET /api/v1/problems/bookmarks`, `PUT /api/v1/problems/{slug}/drafts`, `GET /api/v1/analytics` |
| Submission | `POST /api/v1/submissions`, `GET /api/v1/submissions/{id}`, `WS /api/v1/live` |
| Contest | `GET /api/v1/contests`, `POST /api/v1/contests/{slug}/register`, `GET /api/v1/contests/{slug}/standings` |
| Other | `GET /api/v1/leaderboards`, `POST /api/v1/ai/hints`, `GET /api/v1/discussions`, `GET /api/v1/admin/summary` |

## Testing

```sh
python scripts/build_catalog.py
cd apps/web
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
cd ../..
mvn -B -ntp -f services/backend/pom.xml verify
cd services/ai-service
python -m pip install -r requirements.txt
python -m unittest discover -s tests
```

The PostgreSQL Testcontainers tests require Docker. To run the same database assertions against a disposable instance you already started, set `ARENA_TEST_JDBC_URL`, `ARENA_TEST_DB_USER` and `ARENA_TEST_DB_PASSWORD`, then run Maven with `-Dtest=LocalDatabaseTest`. The tests apply Flyway migrations and roll back their scoring fixtures.

`python scripts/smoke_http.py` exercises a disposable running stack with verification and judge execution disabled. The smoke checks create and delete their own disposable account. `ARENA_BASE_URL` overrides their base URL.

Set `ARENA_E2E_BACKEND=true` with a disposable API and database to include the browser registration, bookmarking and account deletion test. The web build should point to that instance through `ARENA_API_ORIGIN`. The backend must accept the web origin and allow development signup.

## Deployment, restore and measurement

For AWS or Google Cloud, package the web, API and mentor as ordinary web services behind HTTPS. Use a managed PostgreSQL instance with point-in-time recovery. Run RabbitMQ and Redis within private subnets. Configure secure cookies, SMTP verification, exact public origin, managed secrets, database TLS, network restrictions and edge rate limits. Deploy the worker separately from the public API and isolated Judge0 runners.

The local Compose edge binds to 127.0.0.1. For production, add trusted forwarded headers at the edge, configure HTTPS, maintain access logs that omit sensitive data, and keep Swagger/Actuator internal. Local Compose defaults are for single-host development.

Schedule encrypted PostgreSQL backups. Regularly restore to an isolated instance, run migrations, and confirm that a queued or expired job can be redispatched. PostgreSQL retains pending job state if RabbitMQ is restored empty. Redis ranking caches rebuild from PostgreSQL. Back up configurations, secret references and moderation policies separately. Stop traffic and workers before point-in-time restore to avoid divergent writes.

`docker compose --profile monitoring up --build` enables Prometheus and Grafana. Supply a Grafana administrator password before the first launch. The dashboard shows request rate and mean response time from Spring Actuator. Use the k6 script to measure catalog p95 from the edge after warm-up. Retain the test conditions and report measured figures.

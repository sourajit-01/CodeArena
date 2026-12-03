# System architecture

```mermaid
flowchart LR
    Browser --> Edge[Nginx]
    Edge --> Web[Next.js]
    Edge --> API[Spring REST + WebSocket]
    API --> PG[(PostgreSQL)]
    API --> Cache[(Redis)]
    API --> AQ[RabbitMQ]
    AQ --> Worker[Dedicated worker process]
    Worker --> PG
    Worker --> Cache
    Worker --> Judge[Private Judge0 API and isolated runner nodes]
    API --> Mentor[FastAPI]
    Mentor --> Gemini[Gemini]
```

PostgreSQL owns account, submission, consent, contest and achievement state. The Spring API uses explicit JDBC transactions for queue row locks, rate counters and scoring. The worker is a separate process using the same backend artifact and runs with its own profile. It asks an authenticated Judge0 deployment to execute code and limits each request. The web and worker process never start a submitted program.

## Database relationships

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ ACCOUNT_TOKENS : requests
    USERS ||--o{ SUBMISSIONS : sends
    USERS ||--o{ CODE_DRAFTS : saves
    USERS ||--o{ BOOKMARKS : saves
    USERS ||--o{ CONTEST_REGISTRATIONS : enters
    USERS ||--o{ AI_USAGE : requests
    USERS ||--o{ USER_ACHIEVEMENTS : earns
    USERS ||--o{ NOTIFICATIONS : receives
    PROBLEMS ||--o{ BOOKMARKS : targets
    PROBLEMS ||--o{ CODE_DRAFTS : owns
    PROBLEMS ||--o{ PROBLEM_TAGS : has
    TAGS ||--o{ PROBLEM_TAGS : labels
    PROBLEMS ||--o{ TEST_CASES : defines
    PROBLEMS ||--o{ HINTS : defines
    PROBLEMS ||--o| EDITORIALS : has
    PROBLEMS ||--o{ REFERENCE_SOLUTIONS : has
    PROBLEMS ||--o{ SUBMISSIONS : receives
    CONTESTS ||--o{ CONTEST_PROBLEMS : schedules
    PROBLEMS ||--o{ CONTEST_PROBLEMS : appears
    CONTESTS ||--o{ CONTEST_REGISTRATIONS : accepts
    CONTESTS |o--o{ SUBMISSIONS : scores
    SUBMISSIONS ||--|| EXECUTION_JOBS : schedules
    SUBMISSIONS ||--o{ SUBMISSION_RESULTS : yields
    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : awards
    USERS ||--o{ DISCUSSIONS : starts
    DISCUSSIONS ||--o{ COMMENTS : has
    DISCUSSIONS ||--o{ VOTES : receives
    DISCUSSIONS ||--o{ REPORTS : receives
```

Migrations live in `services/backend/src/main/resources/db/migration`. Unique constraints protect refresh-token hashes, submission request IDs scoped to the account, votes, bookmarks and achievement awards. The database computes server-side UTC submission times. Hidden cases and reference solutions have their own tables and are omitted from public DTOs. Submission lookups require an account owner on the same query that retrieves code.

## Code execution

```mermaid
sequenceDiagram
    participant U as Workspace
    participant A as API
    participant P as PostgreSQL
    participant R as RabbitMQ
    participant W as Worker
    participant J as Judge0
    U->>A: Submit with idempotency ID
    A->>P: Commit submission and execution job
    A-->>U: 202 Queued and ID
    A->>R: Publish ID with RabbitMQ confirm
    R->>W: Deliver ID
    W->>P: Claim job with expiring lease
    loop Each test case
      W->>J: Create sandboxed execution with no network
      W->>J: Poll execution token
      J-->>W: Status, output, time and memory
    end
    W->>P: Atomically finish job and persist verdict
    W-->>A: Redis notification
    A-->>U: WebSocket signals owned submission changed
    U->>A: Read authorized status
```

The queue removes compilation and execution latency from the HTTP request. A PostgreSQL job row doubles as a durable outbox and remains eligible for dispatch until a worker claims it or applies a terminal verdict. Repeated deliveries race on one expiring claim. A crash or ambiguous publish can lead to repeated work on the isolated runner. The claim token prevents a late result from being applied to the database after another worker takes ownership. Recoverable infrastructure failures back off. Deterministic verdicts finish immediately. Malformed broker messages go to a dead-letter queue.

## Contest scoring

Only registered users can submit to a contest, and the server verifies the contest window and problem membership. The window includes the starting instant and excludes the ending instant. The first accepted submission per problem counts once. Its score contribution is the whole minutes from the contest start plus the configured penalty for each prior wrong answer, timeout, memory/output limit, or runtime error on that problem. Compilation and infrastructure failures incur no penalty. Custom runs do not count.

Standings sort by solved count descending, penalty ascending, then username ascending. Between freeze time and contest end, the standings exclude submissions accepted by the API at or after the freeze time. The standings include eligible submissions again after the end. The delivered contest creation flow schedules unrated rounds using published practice problems.

Global, weekly and monthly rankings count distinct accepted problems. PostgreSQL recomputes standings and a short-lived Redis Sorted Set caches the top 100 global-period rankings. Redis orders ties by username. Worker completion events update submission views via Redis pub/sub and WebSockets. Rankings refresh periodically.

## Architecture decisions

| Decision | Consequence |
| --- | --- |
| Spring modular API with a separate worker profile | One artifact and shared database contracts. The user-facing process has no Judge0 credential. |
| Database-backed outbox and lease | Database state survives ambiguous broker acknowledgments. External executions can be repeated during crash recovery. |
| Explicit JDBC | The locking, ranking and reconciliation SQL remains visible and reviewable. |
| Redis cache with SQL fallback | Redis accelerates popular reads. Cache entries can lag the system of record for up to 12 seconds. |
| Source-free queue messages and opt-in ArenaAI prompts | Source and hidden tests stay out of the broker. The mentor receives only text a user explicitly sends. |
| Four runner integrations | C, C++, Java and Python use one worker contract with provider-specific language IDs. Validate those IDs and resource limits against the [Judge0 languages API](https://ce.judge0.com/#languages) for the configured runner. |

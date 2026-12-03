# Benchmarks

The reproducible catalog benchmark is `python scripts/bench_catalog.py`. The k6 workload lives at `infrastructure/load/catalog.js`. Both exercise the same public PostgreSQL-backed endpoint. Use a disposable environment and record whether the request went through the reverse proxy or contacted Spring directly.

## Local run on 2 December 2026

The client, API and database ran on one Windows host with an AMD Ryzen AI 7 350 processor and 31 GiB of reported memory. The command used Python 3.14 with 8 threads against Spring Boot 3.5.16 on Java 21, backed by PostgreSQL 18.6. It sent 12 warm-up requests followed by 80 measured requests to `GET /api/v1/problems?size=12`. Each measurement included the response body. The client connected directly to Spring over HTTP loopback. The catalog used the 51 seeded problems. Redis, RabbitMQ, Judge0, and the reverse proxy were outside this workload.

| Metric | First run | Repeat run |
| --- | ---: | ---: |
| Successful responses | 80 / 80 | 80 / 80 |
| Throughput | 282.90 requests/s | 292.42 requests/s |
| p50 | 17.76 ms | 17.05 ms |
| p95 | 98.00 ms | 77.66 ms |
| p99 | 107.72 ms | 97.32 ms |

The design goals from the brief remain targets. This release requires separate workload measurements for judge acknowledgement, queue recovery, and ranking propagation.

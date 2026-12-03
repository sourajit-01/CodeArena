# Security and judge threat model

## Assets and trust boundaries

Protect account credentials, session tokens, private source, hidden fixtures, judge authorization and standings. Treat source, custom input, user profile text, discussion material, AI prompts and remote responses as untrusted. The web application and RabbitMQ submit work through authenticated private boundaries. Judge0 constitutes a separate trust domain from the application and requires its own security assessment.

| Threat | Implemented control | Residual work |
| --- | --- | --- |
| Untrusted code reaches the application host | Code runs through HTTPS Judge0 only. Submission processing is off by default. No Docker socket passes to execution. | Review, patch, isolate and test the actual Judge0 runtime before enabling traffic. |
| Code accesses the network or exhausts resources | Judge0 receives no-network, CPU, wall-clock, memory, process and file caps. The worker bounds output, response size, queue size and retries. | Validate actual policy enforcement on each configured language and on the network boundary. |
| Learner obtains hidden fixtures | The public catalog contains visible examples only. Hidden stdout is discarded, with a summary verdict and aggregate resource metrics returned. | Evaluate timing and aggregate pass-count inference. Apply tighter contest feedback policies if required. |
| User forges rankings or gets another user’s source | Server timestamps and owner-scoped lookups, durable claims, duplicate protections, verdict-derived scoring. | Review role provisioning and expand concurrent and crash tests. |
| Credential theft and cross-origin requests | BCrypt, ten-minute JWTs with session revocation, single-use rotating refresh secrets stored as SHA-256 digests, HttpOnly cookies, mutation header and origin checks. | Enable secure cookies over HTTPS. Review login brute-force and recovery delivery under production traffic. |
| Browser executes untrusted content | UI renders user text as escaped React text. The edge rejects oversized bodies. | Develop and validate nonce-based CSP with Next.js and Monaco. |
| Abuse through ArenaAI | Daily and hourly user budgets, explicit hint level, structured output validation, signed-in requests, internal key, contest check. | Content filters and instruction hierarchies reduce prompt injection risk. Review model and provider behavior before launch. |

## Enabling a real judge

Designate a patched, authenticated Judge0 CE deployment. Give runner nodes a dedicated network and block east-west and outbound traffic at infrastructure level. Configure no-network defaults and reject overrides on the judge. Allow the worker to reach the Judge0 API and allow only the API to reach the runner control plane. Provision execution nodes without platform credentials or production data routes. Restrict compilation input to the configured Judge0 language IDs.

Pin runner/container and runtime images, verify them against the deployed advisories, validate per-language restrictions and confirm ephemeral filesystem cleanup. Run sandbox tests solely in the approved isolated environment. Coordinate production enablement with the person responsible for reviewing sandbox security. Use the official method for authentication, custom network controls and execution limits. [Judge0 CE API documentation](https://ce.judge0.com/)

The distributed development source includes all fixtures for the original sample catalog so their expected outputs are reproducible. Keep production and rated contest fixtures in a private store and out of public source archives.

`ARENA_JUDGE_ENABLED=false` is the default. When it is enabled, start an authenticated worker with the `judge` profile. The worker requires an HTTPS endpoint and prohibits redirects. Sandbox isolation comes from the reviewed judge host and its workload isolation. Application-level flags request resource settings and are one layer of enforcement.

## Secrets and logging

Use a secret store for signing, database, broker, SMTP, judge, and Gemini credentials. Pass only the required secrets to each deployment role. Source, test stdin, hidden expected output, raw AI prompts and tokens should be excluded from all request logs, traces and error-reporting destinations. Use minimal telemetry labels. Keep Actuator and Swagger behind internal routing.

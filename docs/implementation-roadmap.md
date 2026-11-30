# LIBRARY_POS implementation roadmap

This checklist is the source of truth for staged implementation. A phase proceeds only after its stated validation passes or a documented external blocker is accepted.

- [x] Phase 0 — audit existing frontend, select modular-monolith architecture, document constraints and risks.
- [x] Phase 1 — create isolated Django/DRF foundation with `uv`, environment configuration, checks, health endpoint, and baseline tests.
- [ ] Phase 2 — implementation complete; pending Docker-backed PostgreSQL startup, migration, and connection validation in an environment with Docker.
- [~] Phase 3 — API conventions, versioning, filtering, error handling, OpenAPI documentation, and expanded test structure.
- [x] Phase 4 — Redis cache strategy and validation.
- [x] Phase 5 — Celery worker and task foundation.
- [~] Phase 6 — review then implement library domain schema and migrations.
- [ ] Phase 7 — secure authentication, authorization, and rate limiting.
- [ ] Phase 8 — transaction-safe library operations.
- [ ] Phase 9 — deliberate frontend API integration and migration support.
- [ ] Phase 10 — scheduled/background domain jobs.
- [ ] Phase 11 — full model, API, service, cache, task, and concurrency test suite.
- [ ] Phase 12 — evidence-based performance work.
- [ ] Phase 13 — production deployment architecture.
- [ ] Phase 14 — monitoring and maintenance operations.

## Phase 1–2 acceptance criteria

- `uv sync` resolves and installs the locked Python environment.
- `python backend/manage.py check` passes with local environment settings.
- PostgreSQL starts through Compose and becomes healthy.
- `python backend/manage.py migrate` completes against PostgreSQL.
- `GET /api/health/` returns HTTP 200 with the database reachable and HTTP 503 otherwise.
- Health endpoint unit tests pass.

Dependency installation, Django system checks, migration detection, and health-endpoint unit tests are validated in this environment. Docker availability is the remaining external dependency for PostgreSQL startup, live migration execution, and a live HTTP health-endpoint check.

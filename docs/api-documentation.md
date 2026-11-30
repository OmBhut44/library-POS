# API documentation — foundation

The API namespace is rooted at `/api/`. Versioning and the OpenAPI schema will be introduced in Phase 3, before domain APIs are published.

## Health readiness endpoint

`GET /api/health/` is unauthenticated so deployment tooling can verify application readiness.

| Database state | HTTP status | Response |
| --- | --- | --- |
| Connection available | 200 | `{"status":"ok"}` |
| Connection unavailable | 503 | `{"status":"unavailable"}` |

The response intentionally does not expose hostnames, versions, credentials, migrations, or other infrastructure details.

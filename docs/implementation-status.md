# Implementation status

Implementation validated locally on 2026-11-30. Production deployment and SMTP credentials remain environment-specific responsibilities.

The first library migration is applied. It contains branches, catalog metadata, books, physical copies, loans, reservations, fines, fine payments, role profiles, and audit logs. The current automated suite has five passing tests: health behavior plus borrow/double-issue prevention/return/fine/reservation behavior.

JWT authentication (email or username login), refresh-token rotation and blacklisting, role permissions, API routes, dashboard aggregation, filtering, bounded pagination, and OpenAPI endpoints are implemented. The existing frontend now authenticates with these APIs and refreshes dashboard library metrics from backend data without a UI redesign.

Dedicated API/security coverage now verifies login and token revocation, authentication, role restrictions, member data isolation, filtering, search, pagination, cache hits, and invalid action inputs. Celery Beat runs return reminders, overdue notices, and ready-reservation expiry; notification audit events prevent duplicate daily emails. `celery_beat` is included in Compose.

Verified locally: clean Django checks, no migration drift, 13 automated tests, Docker PostgreSQL/Redis/API health, OpenAPI schema, and Celery worker/Beat registration. Production SMTP delivery has not been exercised. The static POS modules for seats, billing, printing, and local reports remain localStorage-backed because their records have no corresponding backend models; they are explicitly not represented as server-persisted features.

# LIBRARY_POS architecture

## Current-state audit

The existing application is a static, single-page HTML application. `index.html` provides the UI; `css/style.css` provides custom styling on top of Bootstrap loaded from CDNs; and the `js/` modules implement dashboard, seats, members, billing, lockers, passes, expenses, reports, printing, reconciliation, settings, integrations, and authentication behavior.

`js/data.js` is the current data layer. It persists members, invoices, waiting list entries, settings, lockers, passes, print jobs, expenses, cash audits, integration configuration, and logs in browser `localStorage`; it also implements JSON backup/restore. `js/auth.js` contains a client-side demo login. There is no backend, package manifest, server configuration, database, or API client. Images are local under `assets/img/` and third-party browser libraries are loaded from CDNs.

All existing frontend files are preserved in this phase. No frontend data has been migrated, and its demo login must not be treated as authentication.

## Target architecture

LIBRARY_POS will be a modular Django monolith in `backend/`, with Django REST Framework providing versionable HTTP APIs. PostgreSQL is the only authoritative persistent data store. Future domain applications will be separated by responsibility (for example, identities, catalog, circulation, and operations) while remaining in one deployable application.

```
Existing static frontend  ->  /api/ (Django + DRF)  ->  PostgreSQL
                                 |
                          future Redis / Celery
```

The frontend remains independently usable while an explicit API client and migration plan are introduced in Phase 9. That avoids silently replacing browser data or breaking the current interface.

## Foundation decisions

- Python dependencies are managed by `uv` through root `pyproject.toml` and `uv.lock`.
- Configuration is environment-based. `.env` is local-only and ignored; `.env.example` documents every required variable.
- PostgreSQL 16 runs in Docker Compose with a named data volume, an internal service hostname (`db`), a health check, and a loopback-only development port binding.
- Django owns migrations. No business-domain models are introduced yet, so the initial migrations are Django's built-in migrations.
- `GET /api/health/` checks only database availability and responds with `{"status":"ok"}` or `{"status":"unavailable"}`. It deliberately does not disclose database versions, credentials, hostnames, or cache status.
- CORS uses an explicit environment allow-list; it does not allow all origins.

## Preserved files and integration boundary

The following are intentionally untouched in Phases 0–2: `index.html`, `css/style.css`, every existing `js/*.js` module, `assets/`, and `README.md`. The new backend has no runtime dependency on them. A future integration will add a small API utility after API contracts and migration choices are agreed.

## Risks and assumptions

- Current localStorage records have no schema or server identity. A reviewed export/import and mapping strategy is required before any production migration.
- Browser-side demo credentials and stored operational/financial data are not secure. They remain only for legacy demonstration until Phase 7 replaces authentication.
- Docker is required to run PostgreSQL locally. It was unavailable in the implementation environment, so runtime container validation remains pending.
- The current project is a study-seat/billing POS; the requested library catalog/circulation domain will be designed in Phase 6 rather than inferred from existing browser records.
- Production needs externally managed secrets, TLS/reverse proxy decisions, backups, and an allowed-origin list specific to the deployed frontend.

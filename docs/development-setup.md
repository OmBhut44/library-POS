# Development setup

## Prerequisites

- Python 3.12 or newer
- [uv](https://docs.astral.sh/uv/)
- Docker Desktop with the Compose plugin (required for PostgreSQL)

## Configure and start

1. Copy `.env.example` to `.env` if it is not already present, then replace the development-only secret and database password.
2. Install the locked Python dependencies:

   ```sh
   uv sync
   ```

3. Start PostgreSQL:

   ```sh
   docker compose up -d db
   docker compose ps
   docker compose logs -f db
   ```

4. Run migrations and checks from the repository root:

   ```sh
   uv run python backend/manage.py check
   uv run python backend/manage.py migrate
   ```

5. Start the API:

   ```sh
   uv run python backend/manage.py runserver
   ```

6. Verify readiness from another terminal:

   ```sh
   curl -i http://127.0.0.1:8000/api/health/
   ```

Expected successful body: `{"status":"ok"}`.

## Tests

Run the automated API, security, circulation, health, and Celery task tests with PostgreSQL available:

```sh
uv run python backend/manage.py test apps.core.tests apps.library.tests
```

The test suite will use a PostgreSQL test database derived from the configured connection; do not point `.env` at a shared or production database.

## Background jobs

Compose starts both `celery_worker` and `celery_beat`. Beat schedules return reminders at 08:00, overdue notices at 08:15, and expiry of uncollected ready reservations at 08:30 in the configured timezone. Use console email locally; configure an SMTP backend and credentials only through deployment environment variables.

## PostgreSQL operations

Stop containers without removing data:

```sh
docker compose stop
```

Remove containers while retaining the named `postgres_data` volume:

```sh
docker compose down
```

Back up a local database:

```sh
docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > library_pos.dump
```

Restore only into a confirmed local target database (the operation overwrites database contents):

```sh
docker compose exec -T db dropdb -U "$POSTGRES_USER" "$POSTGRES_DB"
docker compose exec -T db createdb -U "$POSTGRES_USER" "$POSTGRES_DB"
docker compose exec -T db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < library_pos.dump
```

For production, use managed-backup retention, encrypted storage, restricted database access, and restore drills.

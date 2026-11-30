# Deployment foundation

The current Compose file is a local-development foundation, not a production deployment recipe. PostgreSQL and Django are bound to `127.0.0.1` so they are not directly exposed to the network by Compose.

For production, deploy immutable application images; inject secrets through the platform secret manager; set `DJANGO_DEBUG=false`; supply restrictive `DJANGO_ALLOWED_HOSTS` and `DJANGO_CORS_ALLOWED_ORIGINS`; terminate TLS at a reverse proxy or platform ingress; run migrations as a controlled release step; and use managed PostgreSQL with verified backups. Do not copy the local `.env` file to production.

Redis, Celery, Nginx, static asset serving, monitoring integrations, and production worker sizing are intentionally deferred until their relevant phases.

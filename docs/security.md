# Security foundation

- `.env` is ignored by Git; `.env.example` contains only placeholders.
- Django requires `DJANGO_SECRET_KEY`; production must inject a unique secret through a secret manager.
- CORS is explicit through `DJANGO_CORS_ALLOWED_ORIGINS`; wildcard origins are not enabled.
- The Compose PostgreSQL port binds to `127.0.0.1`, not all network interfaces.
- Built-in Django password validators are enabled for the future authentication phase.
- The legacy frontend's client-side credentials and localStorage are not secure authentication or protected storage. They will be replaced in Phase 7, without changing them prematurely in this foundation phase.

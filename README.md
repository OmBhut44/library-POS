# Ultimate Solutions Library POS

A browser-based library POS with a Django REST API, PostgreSQL persistence, Redis caching, and Celery automation.

## Features

- Dashboard and seat management
- Member records, passes, lockers, and waiting list
- Billing, invoices, expenses, and cash reconciliation
- Reports, print counter, and data import/export
- Local browser storage with backup and restore support

## Run locally

The UI remains plain HTML, CSS, and JavaScript; its login and library dashboard use the Django API.

1. Copy `.env.example` to `.env` and set development credentials.
2. Run `uv sync`, then `docker compose up -d db redis celery_worker celery_beat`.
3. Run `uv run python backend/manage.py migrate` and `uv run python backend/manage.py runserver`.
4. Serve this directory on port 5500 (for example `python -m http.server 5500`) and open it in a browser.

The app loads Bootstrap, icons, and several utilities from CDNs, so an internet connection is needed for those assets.

Create an administrator with Django (`createsuperuser`) or the `/api/v1/users/` endpoint authenticated as an existing library admin. The UI accepts either the account email or username. It stores access tokens only for the browser session; the optional refresh token is revoked on logout.

## Data

Legacy seat, billing, and print workflow data remains browser-local while those domains are not represented by the current backend model. Catalog, users, circulation, reservations, fines, authentication, and dashboard counts use the API. Configure a deployment-specific `window.LIBRARY_POS_API_BASE_URL` before `js/api.js` if the API is hosted elsewhere.

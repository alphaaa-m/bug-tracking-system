# Bug Tracking and Automated Python Code Analysis System

A web-based system for reporting, assigning, tracking, and resolving software bugs, combined with automated static analysis of uploaded Python source files using **Pylint**, **Pyflakes**, and **Bandit**.

- **Frontend:** React.js (Vite)
- **Backend:** Django + Django REST Framework
- **Database:** PostgreSQL

> **Current status: Phase 1 — Project Foundation.**
> This repository currently contains the project foundation: a working Django REST API, PostgreSQL connectivity, a React application with routing and a reusable API client, and a live backend/database connection status display on the home page. Authentication, roles, projects, bugs, code scanning, dashboards, and notifications are intentionally **not** implemented yet; they belong to later phases described in `phases.md` and `Project_Requirement_Document.md`.

---

## Table of Contents

- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [1. PostgreSQL Database Setup](#1-postgresql-database-setup)
- [2. Backend Setup (Django + DRF)](#2-backend-setup-django--drf)
- [3. Frontend Setup (React + Vite)](#3-frontend-setup-react--vite)
- [4. Running the Applications](#4-running-the-applications)
- [5. Health-Check API](#5-health-check-api)
- [6. Environment Variables](#6-environment-variables)
- [7. Running Tests](#7-running-tests)
- [8. Troubleshooting](#8-troubleshooting)
- [Phase 1 Scope](#phase-1-scope)

---

## Project Structure

```text
bug-tracking-system/
├── backend/
│   ├── config/                 # Django project configuration
│   │   ├── settings.py         # Environment-driven settings
│   │   ├── urls.py             # Root URL routing (/api/v1/)
│   │   ├── wsgi.py
│   │   └── asgi.py
│   ├── apps/
│   │   └── core/               # Core app: health check, error handling
│   │       ├── services.py     # Database health-check service
│   │       ├── views.py        # GET /api/v1/health/
│   │       ├── urls.py
│   │       ├── exceptions.py   # Consistent JSON error envelopes
│   │       └── tests/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example            # Template (committed)
│   └── .env                    # Local secrets (NOT committed)
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.js       # Reusable API client (configurable base URL)
│   │   │   └── health.js       # Health-check API call
│   │   ├── components/
│   │   │   ├── Layout.jsx      # Shared application layout
│   │   │   └── ConnectionStatus.jsx
│   │   ├── hooks/
│   │   │   └── useHealthCheck.js
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── App.jsx             # Route definitions
│   │   ├── main.jsx
│   │   └── index.css
│   ├── vite.config.js
│   ├── package.json
│   ├── .env.example            # Template (committed)
│   └── .env                    # Local settings (NOT committed)
├── phases.md
├── Project_Requirement_Document.md
├── .gitignore
└── README.md
```

---

## Prerequisites

Install the following before setting up the project:

| Tool | Recommended version | Purpose |
|---|---|---|
| Python | 3.12 or newer (tested on 3.13) | Django backend |
| Node.js | 20.19+ or newer (tested on 26) | React frontend |
| npm | 10+ (tested on 11) | Frontend package manager |
| PostgreSQL | 14+ (tested on 18) | Application database |
| Git | Any recent version | Version control |

Verify installation:

```powershell
python --version
node --version
npm --version
psql --version
```

> On Windows, `psql` may not be on `PATH`. Use the full path, for example
> `C:\Program Files\PostgreSQL\18\bin\psql.exe`, or add `C:\Program Files\PostgreSQL\18\bin` to `PATH`.

---

## 1. PostgreSQL Database Setup

The backend uses PostgreSQL through the `psycopg` driver. Start the PostgreSQL service and create a dedicated role and database.

### 1.1 Start PostgreSQL

- **Windows (Service):** ensure the PostgreSQL service (e.g. `postgresql-x64-18`) is running.
  ```powershell
  Get-Service postgresql*
  ```
- **macOS (Homebrew):** `brew services start postgresql`
- **Linux:** `sudo systemctl start postgresql`

### 1.2 Create the role and database

Connect as the PostgreSQL superuser:

```powershell
psql -U postgres -h 127.0.0.1 -p 5432
```

Run the following SQL (replace the password with your own strong password):

```sql
CREATE ROLE bugtracker LOGIN PASSWORD 'choose-a-strong-password' CREATEDB;
CREATE DATABASE bug_tracking_db OWNER bugtracker ENCODING 'UTF8';
```

- `CREATEDB` allows Django's test runner to create and destroy the test database (`test_bug_tracking_db`).
- If the role or database already exists, skip the corresponding statement.
- Use the same database name, user, password, host, and port in `backend/.env`.

> **Note:** The real password used locally must never be committed. Keep it only in `backend/.env`.

---

## 2. Backend Setup (Django + DRF)

### 2.1 Create and activate a virtual environment

From the `backend/` directory:

**Windows (PowerShell):**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks script execution, run once:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

**macOS / Linux:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

### 2.2 Install dependencies

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Backend dependencies:

| Package | Purpose |
|---|---|
| `Django` | Web framework |
| `djangorestframework` | REST API layer |
| `django-cors-headers` | CORS for the React dev server |
| `psycopg[binary]` | PostgreSQL database driver |
| `python-dotenv` | Loads `backend/.env` |

### 2.3 Configure environment variables

Copy the template and edit the values:

```powershell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Set a real `DJANGO_SECRET_KEY` (generate one with the command shown inside `.env.example`) and the PostgreSQL credentials created in step 1.

### 2.4 Apply database migrations

```powershell
python manage.py migrate
```

### 2.5 Run the development server

```powershell
python manage.py runserver 127.0.0.1:8000
```

The API is served at `http://localhost:8000/api/v1/`.

---

## 3. Frontend Setup (React + Vite)

From the `frontend/` directory (in a second terminal):

```powershell
cd frontend
Copy-Item .env.example .env
npm install
```

`frontend/.env` must contain the backend API base URL **including** the `/api/v1` prefix:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Run the Vite development server:

```powershell
npm run dev
```

Open <http://localhost:5173> in a browser. The home page calls the Django health-check endpoint and shows the real backend/database connection status.

The frontend is configured for port `5173` (`strictPort: true`). If that port is occupied, stop the conflicting process or update `vite.config.js` and `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` together.

---

## 4. Running the Applications

Open two terminals from the repository root:

**Terminal 1 — Backend (Django):**

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py runserver 127.0.0.1:8000
```

**Terminal 2 — Frontend (React):**

```powershell
cd frontend
npm run dev
```

| Application | URL |
|---|---|
| React frontend | <http://localhost:5173> |
| Django API root (`/api/v1/`) | <http://localhost:8000/api/v1/> |
| Health-check endpoint | <http://localhost:8000/api/v1/health/> |
| Django admin (framework default) | <http://localhost:8000/admin/> |

---

## 5. Health-Check API

### Endpoint

```http
GET /api/v1/health/
```

- Public (no authentication required) so monitoring tools and the React client can check availability.
- Runs `SELECT 1` against PostgreSQL on every request to verify live database connectivity.
- Responds only with JSON.

### Successful response — `200 OK`

```json
{
  "status": "ok",
  "service": "bug-tracking-system-api",
  "api_version": "v1",
  "timestamp": "2026-12-18T10:15:00.123456+00:00",
  "message": "Backend and database are healthy.",
  "database": {
    "status": "ok",
    "engine": "postgresql"
  }
}
```

### Database unavailable — `503 Service Unavailable`

```json
{
  "status": "error",
  "service": "bug-tracking-system-api",
  "api_version": "v1",
  "timestamp": "2026-12-18T10:15:00.123456+00:00",
  "message": "Backend is running but the database is unavailable.",
  "database": {
    "status": "error",
    "engine": "postgresql",
    "detail": "Database connection failed."
  }
}
```

The React home page distinguishes these states:

| UI state | Meaning |
|---|---|
| Checking connection… | Health request in flight |
| Connected | Backend and PostgreSQL both healthy (`200`, `status: "ok"`) |
| Database unavailable | Backend reachable but database check failed (`503`) |
| Backend unreachable | Network error, timeout, misconfiguration, or unexpected response |

A **Retry connection** button re-runs the check. Server-side database errors are logged; connection details are not exposed to the browser.

### Consistent error responses

Non-2xx errors from the API use a single JSON envelope:

```json
{
  "error": {
    "code": "not_found",
    "message": "The requested resource was not found."
  }
}
```

Validation errors include `details`:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed.",
    "details": {
      "field_name": ["This field is required."]
    }
  }
}
```

Handled error types include 400 validation errors, 401/403 authentication/permission errors, 404 not found, 409/other DRF API exceptions, 500 unexpected errors, and 503 database errors. Unmatched routes return the same JSON envelope when `DEBUG=False`.

### Quick verification

```powershell
# Backend health check
curl.exe http://localhost:8000/api/v1/health/

# Verify CORS for the configured React development origin
curl.exe -i -H "Origin: http://localhost:5173" http://localhost:8000/api/v1/health/
# The response must include:
# Access-Control-Allow-Origin: http://localhost:5173
```

---

## 6. Environment Variables

Secrets and environment-specific settings are loaded from `.env` files that are excluded from Git (`.gitignore`). Only `.env.example` templates are committed.

### Backend — `backend/.env`

| Variable | Description | Example / default |
|---|---|---|
| `DJANGO_SECRET_KEY` | Django secret key (**required**, no default) | long random string |
| `DJANGO_DEBUG` | Debug mode | `True` (dev) / `False` (production) |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hosts | `localhost,127.0.0.1` |
| `DJANGO_TIME_ZONE` | Time zone | `UTC` |
| `DJANGO_LOG_LEVEL` | Logging level | `INFO` |
| `DB_NAME` | PostgreSQL database | `bug_tracking_db` |
| `DB_USER` | PostgreSQL user | `bugtracker` |
| `DB_PASSWORD` | PostgreSQL password | *(set in local `.env`)* |
| `DB_HOST` | PostgreSQL host | `127.0.0.1` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_CONN_MAX_AGE` | Persistent connection age (seconds) | `60` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `CORS_ALLOW_CREDENTIALS` | Send cookies with cross-origin requests | `True` |
| `CSRF_TRUSTED_ORIGINS` | Comma-separated trusted origins for CSRF | same as CORS origins |

The application refuses to start if `DJANGO_SECRET_KEY` is missing.

### Frontend — `frontend/.env`

| Variable | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Base URL of the Django API, including `/api/v1` (no trailing slash required) | `http://localhost:8000/api/v1` |

If `VITE_API_BASE_URL` is missing, the home page shows a clear configuration error instead of a hardcoded fallback.

> After changing either `.env`, restart the corresponding dev server.

---

## 7. Running Tests

### Backend tests

The backend tests require a reachable PostgreSQL database and a role with `CREATEDB` (so Django can create `test_bug_tracking_db`).

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py test
```

Coverage includes:

- Health endpoint returns `200` with the expected JSON structure and ISO timestamp.
- Endpoint is publicly accessible.
- Live PostgreSQL connectivity (`SELECT 1`, `postgresql` backend).
- Health endpoint returns `503` when the database is unavailable.
- Health service catches database errors and unexpected query results.
- CORS allows the configured React origin, rejects unknown origins, and answers preflight requests.
- Consistent JSON error envelopes for 404, 500, validation errors, and DRF API exceptions.

### Frontend tests

```powershell
cd frontend
npm test
```

Tests use **Vitest**, **jsdom**, and **React Testing Library**. Coverage includes:

- API client base URL configuration, path normalization, JSON serialization, error-envelope mapping, non-JSON errors, network failures, timeouts, and missing configuration.
- Home page integration through the real API client and health hook with mocked `fetch`:
  - Loading state while the request is pending.
  - Success state showing actual backend/database details from the response.
  - Graceful error state when the backend is unreachable, plus recovery via retry.
  - Degraded state when the backend responds `503` with a database failure payload.
  - Error state for missing API configuration.
- Shared layout, navigation, and 404 routing.

### Production build check

```powershell
cd frontend
npm run build
```

---

## 8. Troubleshooting

| Symptom | Likely cause | Resolution |
|---|---|---|
| `RuntimeError: DJANGO_SECRET_KEY is not set` | `backend/.env` missing or key empty | Copy `backend/.env.example` to `backend/.env` and set `DJANGO_SECRET_KEY` |
| `connection to server at "127.0.0.1", port 5432 failed: Connection refused` | PostgreSQL service not running or wrong port | Start the PostgreSQL service, verify `DB_HOST`/`DB_PORT` |
| `password authentication failed for user "bugtracker"` | Wrong `DB_USER`/`DB_PASSWORD`, or role not created | Check `backend/.env`, or recreate the role in PostgreSQL |
| `database "bug_tracking_db" does not exist` | Database not created | Run the SQL in [Section 1.2](#12-create-the-role-and-database) |
| `permission denied to create database` during tests | Role lacks `CREATEDB` | `ALTER ROLE bugtracker CREATEDB;` as a superuser |
| Health check returns `503` | Django cannot reach PostgreSQL | Check PostgreSQL status and `backend/.env` credentials; the UI shows "Database unavailable" |
| UI shows **Backend unreachable** | Django not running, wrong `VITE_API_BASE_URL`, or CORS blocked | Start Django on port 8000; verify `frontend/.env` is `http://localhost:8000/api/v1`; check the browser network tab |
| Browser console: CORS policy blocks request | Frontend origin not in `CORS_ALLOWED_ORIGINS` | Use `http://localhost:5173` or add your origin to `CORS_ALLOWED_ORIGINS` and restart Django |
| Port `5173` already in use | Another process is using the port (Vite uses `strictPort`) | Stop the conflicting process or update `vite.config.js` and backend CORS settings |
| Port `8000` already in use | Another Django instance is running | Stop it, or run on another port and update `VITE_API_BASE_URL` and `CORS_ALLOWED_ORIGINS` |
| `psql` is not recognized | PostgreSQL `bin` directory not on `PATH` | Use the full path (e.g. `C:\Program Files\PostgreSQL\18\bin\psql.exe`) |
| Frontend shows "frontend API URL is not configured" | `frontend/.env` missing or `VITE_API_BASE_URL` blank | Copy `.env.example` to `.env`, set the URL, restart `npm run dev` |
| `npm install` or `pip install` fails | No internet access or incompatible versions | Confirm network access; use Python 3.12+ and Node 20+ |

---

## Phase 1 Scope

**Implemented:**

- Django project with environment-driven settings, DRF, PostgreSQL, CORS, and structured JSON error handling.
- `GET /api/v1/health/` endpoint that verifies database connectivity.
- React application with Vite, client-side routing, shared layout, reusable API client, and welcome/home page showing real backend and database connection status with loading, success, degraded, error, and retry handling.
- Backend and frontend automated tests.
- Setup and troubleshooting documentation.

**Intentionally not implemented yet (later phases):**

- Custom user model, five user roles, login/logout, authentication endpoints, permissions, and user management.
- Projects, project memberships, and modules.
- Bug reporting, attachments, search, assignment, lifecycle/workflow, comments, and audit history.
- Automated Python code scanning (Pylint, Pyflakes, Bandit).
- Dashboards, reports, and notifications.

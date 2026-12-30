# Bug Tracking and Automated Python Code Analysis System

A web-based system for reporting, assigning, tracking, and resolving software bugs, combined with automated static analysis of uploaded Python source files using **Pylint**, **Pyflakes**, and **Bandit**.

- **Frontend:** React.js (Vite)
- **Backend:** Django + Django REST Framework
- **Database:** PostgreSQL

> **Current status: Phase 4 — Core Bug Reporting and Search.**
> Phase 1 (project foundation, health-check API, backend/database status display), Phase 2 (custom user model with five roles, session login/logout, role-based permissions, Administrator user management, protected routes, role navigation and placeholder dashboards), and Phase 3 (projects, project memberships, and modules with membership-based visibility and Administrator-only management) are preserved. Phase 4 adds manual bug reporting, secure attachments, permitted bug editing, keyword search/filter/sort/pagination, advisory duplicate suggestions, and React pages for listing, reporting, viewing, editing permitted fields, and downloading/previewing attachments. Assignment/reassignment, status lifecycle transitions, fix submission/verification, close/reopen/duplicate/rejected decisions, comments, notifications, activity history, code scanning, automatic bug generation, dashboards/charts/reports, and system settings remain intentionally **not** implemented; they belong to later phases described in `phases.md` and `Project_Requirement_Document.md`.

---

## Table of Contents

- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [1. PostgreSQL Database Setup](#1-postgresql-database-setup)
- [2. Backend Setup (Django + DRF)](#2-backend-setup-django--drf)
- [3. Frontend Setup (React + Vite)](#3-frontend-setup-react--vite)
- [4. Running the Applications](#4-running-the-applications)
- [5. Health-Check API](#5-health-check-api)
- [6. Authentication, Roles, and User Management API](#6-authentication-roles-and-user-management-api)
- [7. Project and Module Management API](#7-project-and-module-management-api)
- [8. Bug Reporting, Search, and Attachment API](#8-bug-reporting-search-and-attachment-api)
- [9. Environment Variables](#9-environment-variables)
- [10. Running Tests](#10-running-tests)
- [11. Troubleshooting](#11-troubleshooting)
- [Phase 4 Scope](#phase-4-scope)
- [Phase 3 Scope](#phase-3-scope)
- [Phase 2 Scope](#phase-2-scope)

---

## Project Structure

```text
bug-tracking-system/
├── backend/
│   ├── config/                     # Django project configuration
│   │   ├── settings.py             # Environment-driven settings, session/CSRF/CORS
│   │   ├── urls.py                 # Root URL routing (/api/v1/)
│   │   ├── wsgi.py
│   │   └── asgi.py
│   ├── apps/
│   │   ├── core/                   # Core app: health check, error handling
│   │   │   ├── services.py         # Database health-check service
│   │   │   ├── views.py            # GET /api/v1/health/
│   │   │   ├── urls.py
│   │   │   ├── exceptions.py       # Consistent JSON error envelopes + CSRF failure
│   │   │   └── tests/
│   │   ├── accounts/               # Phase 2: users, roles, auth, user management
│   │   │   ├── models.py           # User, Role, UserManager, UserAuditLog
│   │   │   ├── permissions.py      # Reusable role permission classes + roles_required
│   │   │   ├── serializers.py      # Safe user output, validation, password hashing
│   │   │   ├── services.py         # Session invalidation, audit logging helpers
│   │   │   ├── views.py            # CSRF, login, logout, me, admin user endpoints
│   │   │   ├── urls.py
│   │   │   ├── admin.py
│   │   │   ├── migrations/
│   │   │   │   └── 0001_initial.py
│   │   │   └── tests/
│   │   │       ├── utils.py
│   │   │       ├── test_models.py
│   │   │       ├── test_permissions.py
│   │   │       ├── test_auth_api.py
│   │   │       ├── test_security.py
│   │   │       └── test_user_management.py
│   │   ├── projects/               # Phase 3: projects, memberships, modules
│   │       ├── models.py           # Project, ProjectMembership, Module, ProjectRole
│   │       ├── permissions.py      # Project visibility and management checks
│   │       ├── serializers.py      # Project/member/module validation and output
│   │       ├── views.py            # Project, member, and module endpoints
│   │       ├── urls.py
│   │       ├── admin.py
│   │       ├── migrations/
│   │       │   └── 0001_initial.py
│   │       └── tests/
│   │           ├── utils.py
│   │           ├── test_models.py
│   │           ├── test_projects_api.py
│   │           ├── test_members_api.py
│   │           ├── test_modules_api.py
│   │           └── test_project_permissions.py
│   │   └── bugs/                   # Phase 4: bugs, attachments, search, duplicates
│   │       ├── models.py           # Bug, Attachment, status/severity/priority/source enums
│   │       ├── permissions.py      # Visibility, report/edit/upload permission helpers
│   │       ├── serializers.py      # Read/create/update/duplicate/attachment serializers
│   │       ├── services.py         # Attachment validation, limits, and safe storage helpers
│   │       ├── duplicates.py       # Deterministic advisory similarity scoring
│   │       ├── views.py            # Bug, attachment, filter-options, duplicate endpoints
│   │       ├── urls.py
│   │       ├── admin.py
│   │       ├── migrations/
│   │       │   └── 0001_initial.py
│   │       └── tests/
│   │           ├── utils.py
│   │           ├── test_models.py
│   │           ├── test_bugs_api.py
│   │           ├── test_search.py
│   │           ├── test_attachments.py
│   │           └── test_duplicates.py
│   ├── media/                      # Local attachment storage (runtime, not committed)
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example                # Template (committed)
│   └── .env                        # Local secrets (NOT committed)
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.js           # Reusable API client, credentials, CSRF header
│   │   │   ├── health.js           # Health-check API call
│   │   │   ├── auth.js             # CSRF, login, logout, current-user calls
│   │   │   ├── users.js            # Administrator user-management calls
│   │   │   ├── projects.js         # Project, member, and module API calls
│   │   │   ├── bugs.js             # Phase 4 bug, attachment, duplicate, options calls
│   │   │   └── errors.js           # API error -> form/field message helpers
│   │   ├── auth/
│   │   │   ├── AuthContext.jsx     # Session state provider (no localStorage tokens)
│   │   │   ├── ProtectedRoute.jsx  # Session check + route role guard
│   │   │   └── roles.js            # Five role definitions, dashboards, nav
│   │   ├── config/
│   │   │   └── projectInfo.js      # Course name/instructor/group from env vars
│   │   ├── components/
│   │   │   ├── Layout.jsx          # Shared layout, role nav, logout
│   │   │   ├── ConnectionStatus.jsx
│   │   │   ├── WelcomeModal.jsx    # Accessible Features/About dialogs
│   │   │   ├── ConfirmDialog.jsx   # Accessible confirmation dialog
│   │   │   ├── ProjectMembersPanel.jsx
│   │   │   ├── ProjectModulesPanel.jsx
│   │   │   ├── BugBadges.jsx        # Severity, priority, and status badges
│   │   │   └── BugAttachmentsPanel.jsx # Upload, download, and image preview UI
│   │   ├── hooks/
│   │   │   └── useHealthCheck.js
│   │   ├── pages/
│   │   │   ├── HomePage.jsx        # Welcome page + course info + modals
│   │   │   ├── LoginPage.jsx       # Username or email + password login form
│   │   │   ├── DashboardPage.jsx   # Role-specific placeholder dashboard
│   │   │   ├── UserManagementPage.jsx  # Administrator-only user management
│   │   │   ├── ProjectsPage.jsx    # Visible project list
│   │   │   ├── ProjectFormPage.jsx # Administrator create/edit project form
│   │   │   ├── ProjectDetailsPage.jsx  # Project info, members, modules
│   │   │   ├── BugListPage.jsx     # Bug search, filters, sort, pagination
│   │   │   ├── BugFormPage.jsx     # Report form, duplicate check, attachments
│   │   │   ├── BugDetailsPage.jsx  # Bug overview/details, permitted edit, attachments
│   │   │   └── NotFoundPage.jsx
│   │   ├── utils/
│   │   │   └── format.js           # Deterministic date, datetime, file-size formatting
│   │   ├── test/
│   │   │   ├── setup.js
│   │   │   └── apiMocks.js
│   │   ├── App.jsx                 # Route definitions, AuthProvider
│   │   ├── main.jsx
│   │   └── index.css
│   ├── vite.config.js
│   ├── package.json
│   ├── .env.example                # Template (committed)
│   └── .env                        # Local settings (NOT committed)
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

Set a real `DJANGO_SECRET_KEY` (generate one with the command shown inside `.env.example`) and the PostgreSQL credentials created in step 1. The template also documents session/CSRF cookie settings; leave the `*_SECURE` flags `False` for local HTTP development and set them `True` behind HTTPS in production.

### 2.4 Apply database migrations

```powershell
python manage.py migrate
```

> **Upgrading a Phase 1 development database:** Phase 1 used Django's default framework tables before the custom `accounts.User` model existed. The local development database used during Phase 2 contained only empty Phase 1 framework tables (no application users or data), so it was reset and migrated fresh. On a fresh database, `python manage.py migrate` creates all tables, including `accounts_user` and `accounts_userauditlog`. If you have a Phase 1 development database with no data you want to keep, reset it (drop/recreate `bug_tracking_db`) and run `migrate` again. Do **not** reset a database that contains real data without taking a backup and planning a data migration first. Never delete `apps/accounts/migrations/0001_initial.py` or edit it after it has been applied.
>
> **Upgrading a Phase 2 database:** the Phase 3 migration `projects.0001_initial` is additive (it creates `projects_project`, `projects_projectmembership`, and `projects_module`) and does not modify or delete Phase 1/2 data. Run `python manage.py migrate` to apply it; do not reset the database.
>
> **Upgrading a Phase 3 database:** the Phase 4 migration `bugs.0001_initial` is additive (it creates `bugs_bug` and `bugs_attachment`) and does not modify, drop, or recreate existing Phase 1–3 tables or records. Run `python manage.py migrate` to apply it; do not reset the database. Uploaded files are stored under `backend/media/bug_attachments/` by Django's configured file storage; the directory is created at runtime.

### 2.5 Create the first Administrator account

No users are seeded automatically. Create the initial Administrator (this also sets `role=administrator`, `is_staff=True`, and `is_superuser=True`):

```powershell
python manage.py createsuperuser
```

You will be prompted for a **username**, **email address**, and password. Additional accounts can then be created, edited, activated, or deactivated from the React **User Management** page (`/admin/users`) by an Administrator.

### 2.6 Run the development server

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

Optional welcome-page course details (unset values display `Not configured`):

```env
VITE_COURSE_NAME=Software Engineering
VITE_INSTRUCTOR_NAME=Dr. Ada Lovelace
VITE_GROUP_MEMBERS=Alice, Bob, Carol
```

`VITE_GROUP_MEMBERS` is a comma-separated list; whitespace around names is trimmed and blank entries are ignored.

Run the Vite development server:

```powershell
npm run dev
```

Open <http://localhost:5173> in a browser. The home page calls the Django health-check endpoint and shows the real backend/database connection status. The **Login** page authenticates against Django and redirects each user to their role-specific dashboard; every signed-in role gets a **Projects** link, and Administrators also get a **User Management** link.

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
| Login page | <http://localhost:5173/login> |
| Administrator user management | <http://localhost:5173/admin/users> |
| Projects list | <http://localhost:5173/projects> |
| Project details | <http://localhost:5173/projects/&lt;id&gt;> |
| Administrator project create/edit | <http://localhost:5173/projects/new>, <http://localhost:5173/projects/&lt;id&gt;/edit> |
| Bugs list / search | <http://localhost:5173/bugs> |
| Report a bug | <http://localhost:5173/bugs/new> |
| Bug details | <http://localhost:5173/bugs/&lt;id&gt;> |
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

Handled error types include 400 validation errors, 401/403 authentication/permission errors, 404 not found, 409/other DRF API exceptions, 500 unexpected errors, and 503 database errors. Unmatched routes return the same JSON envelope when `DEBUG=False`. CSRF failures return JSON too (`403`, code `csrf_failed` for the `csrf_protect`-decorated login view, or `permission_denied` when DRF `SessionAuthentication` rejects an unsafe request).

---

## 6. Authentication, Roles, and User Management API

All endpoints below are under `/api/v1/`. Authentication uses **Django sessions with cookies**, not bearer tokens:

- `sessionid` — **HttpOnly** session cookie managed by Django; JavaScript can never read it. The frontend sends it automatically with `credentials: "include"`.
- `csrftoken` — readable CSRF cookie; the frontend echoes its value in the `X-CSRFToken` header on unsafe requests (`POST`, `PATCH`, `PUT`, `DELETE`). `GET /api/v1/auth/csrf/` issues/refreshes it.
- No token or user object is stored in `localStorage` or `sessionStorage`.

### Supported roles and Phase 2 access

| Role value | Display label | Phase 2 dashboard route | Phase 2 permissions |
|---|---|---|---|
| `tester` | Tester | `/dashboard/tester` | Own dashboard placeholder; no user management |
| `developer` | Developer | `/dashboard/developer` | Own dashboard placeholder; no user management |
| `team_lead` | Team Lead | `/dashboard/team-lead` | Own dashboard placeholder; no user management |
| `manager` | Manager | `/dashboard/manager` | Own dashboard placeholder; no user management |
| `administrator` | Administrator | `/dashboard/administrator` | Own dashboard + full user management (`/admin/users`) |

Each authenticated user object includes a `capabilities` map describing the intended role permissions from the requirement document. Those flags are informational metadata for later phases; every API endpoint enforces its own permissions independently on the backend. Phase 4 adds real bug-reporting permissions (see Section 8); assignment, verification, scanning, reports, and other later-phase modules remain placeholders.

### Endpoint summary

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/auth/csrf/` | Public | Issue CSRF cookie and return `{ "csrfToken": "..." }` |
| `POST` | `/api/v1/auth/login/` | Public (CSRF protected) | Log in with username **or** email + password |
| `POST` | `/api/v1/auth/logout/` | Authenticated + CSRF | End the current session |
| `GET` | `/api/v1/auth/me/` | Authenticated & active | Return the current user |
| `GET` | `/api/v1/users/` | Administrator | List/filter users (`search`, `role`, `is_active`) |
| `POST` | `/api/v1/users/` | Administrator | Create a user |
| `GET` | `/api/v1/users/<id>/` | Administrator | Retrieve one user |
| `PATCH` | `/api/v1/users/<id>/` | Administrator | Edit username/email/name/role and optionally password |
| `POST` | `/api/v1/users/<id>/activate/` | Administrator | Activate a user account |
| `POST` | `/api/v1/users/<id>/deactivate/` | Administrator | Deactivate a user and invalidate their sessions |

### Auth endpoints

#### `GET /api/v1/auth/csrf/`

Public. Ensures the `csrftoken` cookie is set and returns the token in the body.

```json
{ "csrfToken": "..." }
```

The frontend calls this before login (and before logout when no cookie exists).

#### `POST /api/v1/auth/login/`

Public, CSRF protected. Identifier matching is case-insensitive against either `username` or `email`.

Request:

```json
{
  "identifier": "alice",
  "password": "StrongPass123!"
}
```

Success — `200 OK` (also sets the `sessionid` cookie):

```json
{
  "message": "Login successful.",
  "user": {
    "id": 1,
    "username": "alice",
    "email": "alice@example.com",
    "first_name": "Alice",
    "last_name": "Example",
    "role": "tester",
    "role_display": "Tester",
    "is_active": true,
    "capabilities": { "...": true },
    "created_at": "2026-12-18T10:15:00+00:00",
    "updated_at": "2026-12-18T10:15:00+00:00"
  }
}
```

Errors:

| Status | Error code | When |
|---|---|---|
| `400` | `validation_error` | Missing/blank identifier or password (field errors in `details`) |
| `401` | `invalid_credentials` | Unknown username/email or wrong password — message: `"Invalid username/email or password."` |
| `403` | `account_deactivated` | Correct password supplied for a deactivated account — message: `"This account has been deactivated. Contact an administrator."` |
| `403` | `csrf_failed` / `permission_denied` | Missing or invalid CSRF cookie/header |

Deactivated accounts are only told their account is deactivated after the password is verified, so the endpoint does not reveal account status to someone who does not know the password.

#### `POST /api/v1/auth/logout/`

Requires an authenticated active session and a valid `X-CSRFToken` header. Ends the session via Django's `logout()`, clears the session, and returns:

```json
{ "message": "Logout successful." }
```

The React layout navigates to the welcome page as the session is cleared.

#### `GET /api/v1/auth/me/`

Requires an authenticated active user; returns `{ "user": { ... } }` using the same safe user shape as login. Never includes a password hash or session data. An anonymous session receives `403` with code `not_authenticated` (DRF `SessionAuthentication` does not send a `WWW-Authenticate` header). The frontend treats `401`/`403` session checks as anonymous.

### Administrator user-management endpoints

All `/api/v1/users/...` endpoints require an authenticated user with `role = "administrator"` and `is_active = true`. Anonymous requests get `403 not_authenticated`; authenticated non-Administrators get `403 permission_denied`. Unsafe methods also require CSRF validation. Validation failures return the standard `400 validation_error` envelope with field-specific `details`.

User fields accepted on create:

```json
{
  "username": "bob",
  "email": "bob@example.com",
  "first_name": "Bob",
  "last_name": "Builder",
  "password": "StrongPass123!",
  "role": "developer"
}
```

- `role` must be one of `tester`, `developer`, `team_lead`, `manager`, `administrator`.
- `username` and `email` are unique **case-insensitively**. Duplicate values return `400` with `username` or `email` errors in `details`.
- Passwords pass Django's configured password validators (similarity, minimum length, common password, numeric-only) and are hashed with Django's password hasher. Plaintext passwords are never returned or logged.
- `POST /api/v1/users/` returns `201 Created` with `{ "message": "User created successfully.", "user": { ... } }`.
- `GET /api/v1/users/` supports optional query parameters:
  - `search` — matches username, email, first name, or last name (case-insensitive contains).
  - `role` — exact role filter; invalid values return `400`.
  - `is_active` — `true`/`1` or `false`/`0`; other values return `400`.
  - Response shape: `{ "count": 3, "results": [ ... ] }` ordered by `id`.
- `GET /api/v1/users/<id>/` returns `{ "user": { ... } }` or `404 not_found`.
- `PATCH /api/v1/users/<id>/` supports partial updates to `username`, `email`, `first_name`, `last_name`, `role`, and an optional `password` (leave password out to keep the current one; explicitly sending a new password re-validates and hashes it). It returns `{ "message": "User updated successfully.", "user": { ... } }`.
- `POST /api/v1/users/<id>/activate/` and `/deactivate/` toggle `is_active` and return `{ "message": "User activated/deactivated successfully.", "user": { ... } }` (idempotent if already in that state).

Administrator safeguards:

- Administrators **cannot deactivate their own account** (`400`, error details `detail`).
- Administrators **cannot remove their own Administrator role** (`400`, error details `role`).
- Defensive guards also prevent deactivating or demoting the last active Administrator.
- Deactivating another user deletes all of that user's active database sessions, so they are logged out immediately.
- Role changes take effect on the user's next request because DRF session authentication reloads the user from the database.
- Every administrative create/update/role-change/activation/deactivation is recorded in `accounts.UserAuditLog` with the acting Administrator, target user, action, description, and changed fields (passwords are masked as `***`). No audit-log UI exists yet.

### Quick verification with curl

```powershell
# Health check
curl.exe http://localhost:8000/api/v1/health/

# Fetch a CSRF token and save cookies
curl.exe -c cookies.txt http://localhost:8000/api/v1/auth/csrf/

# Log in using the cookie jar and CSRF token (replace values)
curl.exe -b cookies.txt -c cookies.txt -H "Content-Type: application/json" `
  -H "X-CSRFToken: <csrfToken>" -H "Origin: http://localhost:5173" `
  -d '{\"identifier\":\"admin\",\"password\":\"your-password\"}' `
  http://localhost:8000/api/v1/auth/login/

# Current user
curl.exe -b cookies.txt http://localhost:8000/api/v1/auth/me/
```

---

## 7. Project and Module Management API

Phase 3 adds projects, project memberships, and modules. All endpoints below are under `/api/v1/`, require an authenticated active user (anonymous or deactivated users receive `403`), use the same JSON error envelope as the rest of the API, and require CSRF validation on unsafe methods.

### Models and constraints

- **`Project`** (`apps.projects.Project`): `name` (required), `description` (optional), `project_key` (required, unique **case-insensitively**), `start_date` (required), optional `end_date`, `created_by` (nullable `SET_NULL` user reference), `created_at`, `updated_at`. Database constraints enforce case-insensitive key uniqueness and `end_date >= start_date` when an end date is set. Project deletion is intentionally not supported (`DELETE /api/v1/projects/<id>/` returns `405`).
- **`ProjectMembership`** (`apps.projects.ProjectMembership`): links an existing user account to a project with `project_role` (`member`, `tester`, `developer`, `team_lead`, `manager`), `added_by`, and `created_at`. `(project, user)` is unique. Removing a membership never deletes the user account. `administrator` is **not** an assignable project role; the API rejects it with a `400` validation error (`"Administrator privileges cannot be assigned through project membership."`).
- **`Module`** (`apps.projects.Module`): belongs to a project; `name` (required, unique **case-insensitively** within the project), `description` (optional), `created_by`, `created_at`, `updated_at`. Deleting a module does not delete the project.

### Permission matrix

| Capability | Administrator | Tester / Developer / Team Lead / Manager |
|---|---|---|
| List projects | All projects | Only projects where the user has a `ProjectMembership` |
| View project details, members, modules | All projects | Only projects where the user has a `ProjectMembership` |
| Create / edit project | Yes | No (`403`) |
| Add / remove project members | Yes | No (`403`) |
| Create / edit / delete modules | Yes | No (`403`) |

Access to another role's or private project is denied without leaking project data: non-members receive `404 not_found` for project, member, and module lookups because visibility is filtered before object lookup. A non-Administrator who is a member and attempts a write receives `403 permission_denied`. Project visibility for non-Administrators is determined by membership, which represents Team Lead assignment and Manager authorization.

### Endpoint summary

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/projects/` | Authenticated (filtered) | List visible projects |
| `POST` | `/api/v1/projects/` | Administrator | Create a project |
| `GET` | `/api/v1/projects/<id>/` | Visible to current user | Retrieve project details |
| `PATCH` | `/api/v1/projects/<id>/` | Administrator | Partially update a project |
| `GET` | `/api/v1/projects/<id>/members/` | Visible to current user | List project members |
| `POST` | `/api/v1/projects/<id>/members/` | Administrator | Add an existing active user |
| `DELETE` | `/api/v1/projects/<id>/members/<user_id>/` | Administrator | Remove a member (account preserved) |
| `GET` | `/api/v1/projects/<id>/modules/` | Visible to current user | List project modules |
| `POST` | `/api/v1/projects/<id>/modules/` | Administrator | Create a module |
| `GET` | `/api/v1/projects/<id>/modules/<module_id>/` | Visible to current user | Retrieve a module |
| `PATCH` | `/api/v1/projects/<id>/modules/<module_id>/` | Administrator | Partially update a module |
| `DELETE` | `/api/v1/projects/<id>/modules/<module_id>/` | Administrator | Delete a module |

Response shapes follow Phase 2: lists return `{ "count": n, "results": [...] }`; project/module detail returns `{ "project": {...} }` / `{ "module": {...} }`; writes return `{ "message": "...", "project" | "member" | "module": {...} }`; deletes return `{ "message": "..." }`.

### Project payloads and validation

Create (`POST /api/v1/projects/`) or partial update (`PATCH /api/v1/projects/<id>/`):

```json
{
  "name": "Bug Tracker",
  "project_key": "BUG-TRACKER",
  "description": "Track defects across teams.",
  "start_date": "2026-01-15",
  "end_date": "2026-06-30"
}
```

- `name` and `project_key` must be non-blank after trimming. `start_date` is required on create; `end_date` may be omitted or `null`.
- `project_key` uniqueness is case-insensitive (for example `bug-tracker` conflicts with `BUG-TRACKER`).
- `end_date` cannot be earlier than `start_date` when both are provided.
- Validation errors use `400 validation_error` with field-specific `details` (for example `project_key`, `end_date`).

Project detail shape:

```json
{
  "project": {
    "id": 1,
    "name": "Bug Tracker",
    "description": "Track defects across teams.",
    "project_key": "BUG-TRACKER",
    "start_date": "2026-01-15",
    "end_date": "2026-06-30",
    "created_by": 1,
    "created_by_username": "admin",
    "members_count": 2,
    "modules_count": 1,
    "created_at": "2026-01-15T10:15:00+00:00",
    "updated_at": "2026-01-15T10:15:00+00:00"
  }
}
```

### Member payloads and validation

Add a member (`POST /api/v1/projects/<id>/members/`):

```json
{
  "user": 2,
  "project_role": "developer"
}
```

- `user` must reference an existing, **active** user account. Deactivated or nonexistent users are rejected with `400` and field errors in `details`.
- `project_role` defaults to `member` and must be one of `member`, `tester`, `developer`, `team_lead`, `manager`. `administrator` is rejected.
- Duplicate membership returns `400` with `user: ["This user is already a member of this project."]`.
- Member read shape includes the safe user representation, `user_id`, `project_role`, `project_role_display`, `added_by`, `added_by_username`, and `created_at`.

### Module payloads and validation

Create or partially update a module (`POST /api/v1/projects/<id>/modules/` or `PATCH /api/v1/projects/<id>/modules/<module_id>/`):

```json
{
  "name": "Authentication",
  "description": "Login, logout, and session handling."
}
```

- `name` is required and unique case-insensitively within the same project; duplicates return `400` with a `name` error. The same module name may be reused in a different project.
- A module lookup is scoped to its project, so requesting a module id through another project's URL returns `404`.

### React project pages

- `/projects` — lists projects returned by the backend (all for Administrators, membership-filtered for everyone else) with loading, empty, and retryable error states. Create/Edit controls appear only for Administrators.
- `/projects/new` and `/projects/:projectId/edit` — Administrator-only routes. The form validates required fields and date ordering on the client and maps backend validation errors to the matching fields. Successful saves navigate to the project details page with a confirmation message.
- `/projects/:projectId` — shows project overview (description, key, dates, creator), project members (name, email, system role, project responsibility, added by), and modules. Administrators can add active non-member users, remove members after confirmation (the account is not deleted), and create, edit, or delete modules after confirmation. Non-Administrators see a read-only view without making the Administrator user-list request.
- All API authorization is enforced independently by Django; route guards and hidden controls only improve the user experience.

### Quick verification with curl

```powershell
# With an authenticated Administrator cookie jar (see Section 6)
curl.exe -b cookies.txt http://localhost:8000/api/v1/projects/

# Create a project (include the CSRF cookie value in X-CSRFToken)
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -H "X-CSRFToken: <csrfToken>" -H "Origin: http://localhost:5173" `
  -d '{\"name\":\"Bug Tracker\",\"project_key\":\"BUG-TRACKER\",\"description\":\"Track defects.\",\"start_date\":\"2026-01-15\"}' `
  http://localhost:8000/api/v1/projects/
```

---

## 8. Bug Reporting, Search, and Attachment API

Phase 4 adds the `bugs` app for manual bug reporting, permitted editing, secure attachments, search/filter/sort/pagination, and advisory duplicate suggestions. All endpoints below are under `/api/v1/`, require an authenticated active user (anonymous or deactivated users receive `403`), use the standard JSON error envelope, and require CSRF validation on unsafe methods. Attachment uploads use `multipart/form-data`; all other request bodies are JSON.

### Models and constraints

- **`Bug`** (`apps.bugs.Bug`): `id` (numeric primary key used in URLs), public `bug_id` (`BUG-000001`, `BUG-000002`, …) generated atomically from the database primary key inside a transaction, `title` (max 255), `description`, `steps_to_reproduce`, `expected_result`, `actual_result`, `environment`, `severity` (`critical`, `high`, `medium`, `low`), `priority` (`urgent`, `high`, `medium`, `low`), `status` (full future-ready enum: `new`, `assigned`, `in_progress`, `fixed`, `verified`, `closed`, `reopened`, `duplicate`, `rejected`; manual reports always start as `new`), `source_type` (`manual` for reports created through the API; enum also reserves `static_analysis` and `automated_import`), `project`, `module`, `reporter`, optional `assignee`, `created_at`, `updated_at`. Database check constraints restrict severity/priority/status/source values, a model validation ensures the module belongs to the bug's project, `module` and `reporter` are protected from deletion while referenced, and `assignee` is nullable (`SET_NULL`). Indexes cover project, module, status, severity, priority, reporter, assignee, created time, and title.
- **`Attachment`** (`apps.bugs.Attachment`): `bug`, optional `uploaded_by`, original display filename, server-generated `stored_filename`, `file` stored via Django's configured default file storage under `bug_attachments/<bug_id>/`, `content_type`, `file_size`, `created_at`. Attachments are deleted with their bug; there is no public media URL exposed by the API.
- **Migration:** additive `bugs.0001_initial`; it does not alter or delete existing Phase 1–3 tables or data.

### Permission rules

Bug visibility follows project visibility: **Administrators** can access all bugs; every other role can access only bugs whose project they are a member of. Visibility filtering is applied before object lookup and before search/filter/count/pagination, so unauthorized or nonexistent bugs return `404 not_found` without leaking whether the bug exists. Mutating a visible bug without permission returns `403 permission_denied`.

| Capability | Administrator | Team Lead | Tester | Developer | Manager |
|---|---|---|---|---|---|
| List / view bugs | All | Visible projects | Visible projects | Visible projects | Visible projects |
| Create a manual bug | Yes | Yes (visible project) | Yes (visible project) | Yes (visible project) | No (`403`) |
| Edit a bug (`PATCH`) | Any bug | Any bug in a visible project | Own reported bugs | Own reported bugs, or bugs assigned to them | Never (`403`) |
| Upload attachments | Any bug | Visible-project bugs | Visible-project bugs | Visible-project bugs | No (`403`) |
| List / download attachments | Any bug | Visible-project bugs | Visible-project bugs | Visible-project bugs | Visible-project bugs |
| Check duplicate suggestions | Yes | Yes (visible project) | Yes (visible project) | Yes (visible project) | No (`403`) |

Creation requires an authorized role and membership in the selected project (Administrators bypass membership); the selected module must belong to the selected project. Protected fields are never writable from the client: `bug_id`, `reporter`, `status`, `source_type`, `project`, `assignee`, `created_at`, and `updated_at` are ignored on create/update; `status` is always forced to `new` and `source_type` to `manual` on create. The `permissions` object on every bug response reports `{ "can_edit": bool, "can_upload_attachments": bool }` for the current user so the UI can hide unavailable controls (Django still enforces every request independently).

### Attachment security and configuration

- Configurable settings (see Section 9): allowed extensions (default `png,jpg,jpeg,pdf,txt`), maximum size per file (default 5 MB = `5242880` bytes), and maximum files per bug (default 10).
- Validation happens before anything is stored: required non-empty file, extension allow-list, client MIME type must match the extension, and the actual file bytes are signature/format checked for the declared extension (PNG/JPEG magic bytes, PDF header, UTF-8-safe text). Executables, unknown extensions, mismatched content, empty files, oversized files, and excess file counts are rejected with `400 validation_error` and field errors under `files`; a batch is validated completely before any record is written, and database records are created in a transaction.
- Original filenames are sanitized for display only; client paths and path-traversal segments are discarded. Stored filenames are random server-generated UUID hex names with the validated extension, and files are written through Django's configured storage (never directly by client-controlled path). Uploaded files are never executed or imported.
- Attachment metadata returns only `id`, `bug`, `original_filename`, `content_type`, `file_size`, `uploaded_by`, `uploaded_by_username`, `download_url` (the authenticated API download path), and `created_at` — never storage paths or `/media/` URLs.
- Downloads stream the file through the API with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`, after checking bug visibility. The React client downloads via `fetch` with session cookies into a Blob and only offers inline image previews for `image/*` attachments in the browser.
- Limits are exposed to the UI by `GET /api/v1/bugs/filter-options/` as `attachment_limits: { allowed_extensions, max_size_bytes, max_files_per_bug }`.

### Endpoint summary

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/bugs/` | Authenticated (filtered) | List/search/filter/sort/paginate visible bugs |
| `POST` | `/api/v1/bugs/` | Administrator, Team Lead, Tester, Developer | Create a manual bug report (`201`, status `new`) |
| `GET` | `/api/v1/bugs/<id>/` | Visible bug | Retrieve bug details and current-user permissions |
| `PATCH` | `/api/v1/bugs/<id>/` | Permitted editor | Partially update permitted bug fields |
| `POST` | `/api/v1/bugs/check-duplicates/` | Authorized reporting roles + visible project | Get advisory duplicate suggestions |
| `GET` | `/api/v1/bugs/filter-options/` | Authenticated | Visible projects/modules, assignees, choice lists, attachment limits |
| `GET` | `/api/v1/bugs/<id>/attachments/` | Visible bug | List attachment metadata |
| `POST` | `/api/v1/bugs/<id>/attachments/` | Permitted uploader | Upload one or more files as multipart `files` (`201`) |
| `GET` | `/api/v1/bugs/<id>/attachments/<attachment_id>/download/` | Visible bug | Download an attachment through the API |

### Create / update payloads

Create (`POST /api/v1/bugs/`):

```json
{
  "project": 1,
  "module": 5,
  "title": "Login fails on empty password",
  "description": "Submitting an empty password crashes the login form.",
  "steps_to_reproduce": "1. Open login page.\n2. Submit an empty password.",
  "expected_result": "A validation message is shown.",
  "actual_result": "The page crashes.",
  "environment": "Chrome 120 on Windows 11",
  "severity": "high",
  "priority": "urgent"
}
```

All nine fields are required, non-blank after trimming, and `severity`/`priority` must be valid choices; `title` is at most 255 characters. `module` must belong to `project`. Invalid input returns `400 validation_error` with field-specific `details`. Success returns `201` with `{ "message": "Bug created successfully.", "bug": { ... } }`.

Partial update (`PATCH /api/v1/bugs/<id>/`) accepts any subset of writable fields: `title`, `description`, `steps_to_reproduce`, `expected_result`, `actual_result`, `environment`, `severity`, `priority`, and `module` (must belong to the bug's existing project). Non-blank validation still applies to supplied text fields. Success returns `{ "message": "Bug updated successfully.", "bug": { ... } }`. `DELETE` is not provided (Phase 5+ workflow handles bug closure/rejection).

Bug response shape (list rows omit nothing; list responses include `attachments_count`, `project_name`, `project_key`, `module_name`, `reporter_username`, `assignee_username`, enum display labels, and `permissions`):

```json
{
  "bug": {
    "id": 7,
    "bug_id": "BUG-000007",
    "title": "Login fails on empty password",
    "description": "Submitting an empty password crashes the login form.",
    "steps_to_reproduce": "1. Open login page.\n2. Submit an empty password.",
    "expected_result": "A validation message is shown.",
    "actual_result": "The page crashes.",
    "environment": "Chrome 120 on Windows 11",
    "severity": "high",
    "severity_display": "High",
    "priority": "urgent",
    "priority_display": "Urgent",
    "status": "new",
    "status_display": "New",
    "project": 1,
    "project_name": "Bug Tracker",
    "project_key": "BUG-TRACKER",
    "module": 5,
    "module_name": "Auth",
    "reporter": 2,
    "reporter_username": "tess",
    "assignee": null,
    "assignee_username": null,
    "source_type": "manual",
    "source_type_display": "Manual",
    "attachments_count": 0,
    "permissions": { "can_edit": true, "can_upload_attachments": true },
    "created_at": "2026-02-10T09:30:00Z",
    "updated_at": "2026-02-10T09:30:00Z"
  }
}
```

### Search, filters, sorting, and pagination

`GET /api/v1/bugs/` accepts these optional query parameters (unknown/invalid values return `400 validation_error` with the offending field):

| Parameter | Behavior |
|---|---|
| `search` (alias `q`) | Case-insensitive contains across `bug_id`, `title`, `description`, `steps_to_reproduce`, `expected_result`, `actual_result`, and `environment` (within visible bugs only) |
| `status` | Exact status value (`new`, `assigned`, `in_progress`, `fixed`, `verified`, `closed`, `reopened`, `duplicate`, `rejected`) |
| `severity` | `critical`, `high`, `medium`, `low` |
| `priority` | `urgent`, `high`, `medium`, `low` |
| `source_type` | `manual`, `static_analysis`, `automated_import` |
| `assignee` | User id, or `unassigned` / `none` / `null` for bugs with no assignee |
| `reporter` | User id |
| `project` | Project id (must still be visible) |
| `module` | Module id |
| `created_from` (alias `date_from`) | Date `YYYY-MM-DD`, inclusive on `created_at` date |
| `created_to` (alias `date_to`) | Date `YYYY-MM-DD`, inclusive; must not be earlier than `created_from` |
| `sort` (alias `ordering`) | `created_at`, `updated_at`, `priority`, `severity`, `status`, `title`, or `bug_id`, optionally prefixed with `-` for descending; default `-created_at`. Priority/severity/status sort by semantic rank (highest/most urgent first without `-`, reversed with `-`). Stable tie-breakers are applied. |
| `page` | Positive integer, default `1`; out-of-range pages return `404 not_found` |
| `page_size` | Integer `1`–`100`, default `20` |

Filters combine with AND. Authorization is applied before search/filter/count/pagination. Response shape:

```json
{
  "count": 21,
  "page": 1,
  "page_size": 20,
  "total_pages": 2,
  "next": 2,
  "previous": null,
  "results": [ { "id": 7, "bug_id": "BUG-000007", "...": "..." } ]
}
```

### Advisory duplicate suggestions

`POST /api/v1/bugs/check-duplicates/` accepts `{ "project": 1, "module": 5 | null, "title": "...", "description": "...", "steps_to_reproduce": "..." }` (`project` and `title` required; `description`/`steps_to_reproduce` optional). Requires a reporting role (`administrator`, `team_lead`, `tester`, `developer`) and a visible project; Manager receives `403`. It is deterministic and uses only Python's standard library: normalized token overlap (Jaccard) plus `difflib.SequenceMatcher` over title, description, and steps, with module-match bonus. Weighted score: title 0.45, description 0.25, steps 0.20, module 0.10; suggestions scoring at least 0.40 are returned (top 5) sorted by score descending then `bug_id`. Only candidates in the submitted project are compared.

Response:

```json
{
  "count": 1,
  "suggestions": [
    {
      "id": 3,
      "bug_id": "BUG-000003",
      "title": "Empty password crashes login",
      "status": "new",
      "status_display": "New",
      "severity": "high",
      "severity_display": "High",
      "priority": "urgent",
      "priority_display": "Urgent",
      "module": 5,
      "module_name": "Auth",
      "similarity_score": 0.82,
      "breakdown": {
        "title": 0.86,
        "description": 0.74,
        "steps": 0.77,
        "module_match": true
      }
    }
  ],
  "results": [ "..." ],
  "advisory": true,
  "message": "Possible duplicates are suggestions only. You can still submit this report."
}
```

The endpoint never creates a bug and never blocks submission; `suggestions` and `results` contain the same list for client compatibility. Submitting `POST /api/v1/bugs/` after a duplicate check is always allowed if the report itself is valid.

### Attachment endpoints

- **Upload:** `POST /api/v1/bugs/<id>/attachments/` as `multipart/form-data` with one or more files under the `files` field (the backend also accepts `file`, `attachments`, or any uploaded file field). Returns `201` with `{ "message": "Attachments uploaded successfully.", "attachments": [ ... ] }`. Each item follows `{ "id", "bug", "original_filename", "content_type", "file_size", "uploaded_by", "uploaded_by_username", "download_url", "created_at" }`.
- **List:** `GET /api/v1/bugs/<id>/attachments/` returns `{ "count": n, "results": [ ... ] }` ordered by upload time/id.
- **Download:** `GET /api/v1/bugs/<id>/attachments/<attachment_id>/download/` returns the raw file with safe headers. Missing storage files return `404`. The attachment must belong to the bug in the URL.

### React bug pages

- Navigation: all signed-in roles get **Bugs** (`/bugs`); Tester, Developer, Team Lead, and Administrator also get **Report Bug** (`/bugs/new`). Manager has no Report Bug link and is blocked from `/bugs/new` by the route guard. Existing placeholder links remain disabled.
- `/bugs` — search bar plus combined filters (status, severity, priority, assignee including Unassigned, project, module filtered by selected project, created-from/to dates), sort selector, page-size selector, and server-metadata pagination (Previous/Next). Loading, filter-option error, list error with Retry, and distinct empty states (no bugs vs no matching filters with Clear filters) are shown. Report Bug links are hidden for Managers.
- `/bugs/new` — reporting form with project/module selection (module filtered to project and ownership validated), all required fields, client-side required validation, server field-error mapping, optional attachments with client-side extension/size/count hints from backend limits, and a **Check for duplicates** action that displays advisory suggestions (bug ID/title links, status/severity/priority badges, similarity percentage, warning that suggestions do not block submission). Submitting creates the bug and uploads selected files; if upload fails after creation, the bug is kept and the details page shows a warning flash with the reason. Success navigates to the bug details page with a flash message.
- `/bugs/:bugId` — loads bug, attachments, and options in parallel with loading/unavailable error + Retry states. Displays overview (Bug ID, project, module, severity/priority/status badges, source, reporter, assignee, timestamps, attachment count) and full detail text. When the API reports `permissions.can_edit`, an inline **Edit bug** form edits only permitted fields (module within the bug's project, title, description, steps, expected/actual results, severity, priority, environment); protected fields (bug ID, project, reporter, assignee, status, source type) are read-only. Attachment panel supports upload (when `can_upload_attachments`), metadata display, authenticated download, and in-browser image preview/hide; errors and success are announced with accessible alerts.
- All React pages reuse the existing API client, session cookies (`credentials: "include"`), CSRF header on unsafe requests, error helpers, and layout; Django enforces all authorization independently.

### Quick verification with curl

```powershell
# With an authenticated cookie jar (see Section 6)
curl.exe -b cookies.txt "http://localhost:8000/api/v1/bugs/?search=login&severity=high&sort=-created_at&page=1"
curl.exe -b cookies.txt http://localhost:8000/api/v1/bugs/filter-options/

# Create a bug (include the CSRF token cookie value in X-CSRFToken)
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -H "X-CSRFToken: <csrfToken>" -H "Origin: http://localhost:5173" `
  -d '{\"project\":1,\"module\":1,\"title\":\"Sample bug\",\"description\":\"Details\",\"steps_to_reproduce\":\"1. Do thing\",\"expected_result\":\"Works\",\"actual_result\":\"Fails\",\"environment\":\"Local\",\"severity\":\"medium\",\"priority\":\"medium\"}' `
  http://localhost:8000/api/v1/bugs/

# Upload a text attachment and then download it through the API
curl.exe -b cookies.txt -H "X-CSRFToken: <csrfToken>" -H "Origin: http://localhost:5173" `
  -F "files=@notes.txt" http://localhost:8000/api/v1/bugs/1/attachments/
curl.exe -b cookies.txt -o downloaded.txt http://localhost:8000/api/v1/bugs/1/attachments/1/download/
```

---

## 9. Environment Variables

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
| `SESSION_COOKIE_SECURE` | Send session cookie only over HTTPS; defaults to `not DEBUG` | `False` (local HTTP) / `True` (HTTPS) |
| `SESSION_COOKIE_SAMESITE` | Session cookie SameSite policy | `Lax` |
| `SESSION_COOKIE_AGE` | Session lifetime in seconds | `28800` (8 hours) |
| `CSRF_COOKIE_SECURE` | Send CSRF cookie only over HTTPS; defaults to `not DEBUG` | `False` (local HTTP) / `True` (HTTPS) |
| `CSRF_COOKIE_SAMESITE` | CSRF cookie SameSite policy | `Lax` |
| `BUG_ATTACHMENT_ALLOWED_EXTENSIONS` | Comma-separated allowed attachment extensions; only supported safe types (`png`, `jpg`, `jpeg`, `pdf`, `txt`) are accepted (unknown entries ignored, dot/uppercase normalized) | `png,jpg,jpeg,pdf,txt` |
| `BUG_ATTACHMENT_MAX_SIZE_BYTES` | Maximum attachment size per file in bytes; positive integers only (invalid/non-positive falls back to default) | `5242880` (5 MB) |
| `BUG_ATTACHMENT_MAX_FILES_PER_BUG` | Maximum number of attachments allowed per bug | `10` |

The application refuses to start if `DJANGO_SECRET_KEY` is missing. The session cookie is always `HttpOnly`; the CSRF cookie is intentionally readable by the frontend because it only contains the CSRF token.

### Frontend — `frontend/.env`

| Variable | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Base URL of the Django API, including `/api/v1` (no trailing slash required) | `http://localhost:8000/api/v1` |
| `VITE_COURSE_NAME` | Course name shown on the welcome page | `Software Engineering` |
| `VITE_INSTRUCTOR_NAME` | Instructor name shown on the welcome page | `Dr. Ada Lovelace` |
| `VITE_GROUP_MEMBERS` | Comma-separated group members shown on the welcome page | `Alice, Bob, Carol` |

If `VITE_API_BASE_URL` is missing, the pages show a clear configuration error instead of a hardcoded fallback. Any unset/blank course, instructor, or group value displays `Not configured`; the app never invents course details.

> After changing either `.env`, restart the corresponding dev server.

---

## 10. Running Tests

### Backend tests

The backend tests require a reachable PostgreSQL database and a role with `CREATEDB` (so Django can create `test_bug_tracking_db`).

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py test --noinput
```

Coverage includes:

- **Phase 1 regression:** health endpoint structure/status, public access, live PostgreSQL connectivity, `503` database-failure handling, health service error handling, CORS allow/reject/preflight, consistent JSON error envelopes for 404/500/validation/DRF exceptions.
- **Custom user model:** five roles, role defaults/capabilities, case-insensitive username/email uniqueness, superuser creation sets Administrator role, password hashing, `UserAuditLog`.
- **Authentication:** username and email login (case-insensitive), invalid credentials `401`, deactivated account `403` only after correct password, login CSRF protection, session cookie flags (`HttpOnly`, `SameSite`), logout, `/auth/me/`, session invalidation after deactivation, role change effective on next request.
- **Permissions:** reusable permission classes and role guards; anonymous and wrong-role access rejected on protected endpoints (including admin-only user management).
- **User management:** list/search/filter validation, create with each of the five roles, duplicate username/email rejection (case-insensitive), password validation and hashing, safe responses without password/session data, edit (including optional password), activate/deactivate, self-deactivation and self-role-removal safeguards, last active Administrator guard, 404 handling, audit logging.
- **Security:** real default PBKDF2 password hasher check, no password leakage in responses/HTML/logs, CSRF failure JSON responses, cookie security settings, non-admin blocked from all user-management endpoints, deactivated users blocked from login and existing sessions, no secrets exposed.
- **Phase 3 projects, members, and modules:** project model constraints (case-insensitive unique key, end-date check, ordering, creator), membership uniqueness and project-role validation (including rejecting `administrator`), module case-insensitive name uniqueness per project and cross-project duplication allowed, list/create/detail/patch project API (including `405` for DELETE), member list/add/remove API (rejecting inactive/nonexistent/duplicate users, preserving user accounts on removal), module CRUD and project-scoped module lookup, and permission tests across all five roles (visibility filtered by membership, Administrator-only writes, `404`/`403` without leaking private project data, CSRF enforcement on unsafe methods).
- **Phase 4 bugs, search, duplicates, and attachments:** bug model fields, atomic unique `BUG-000001` ID generation, module-belongs-to-project enforcement, protected/reporter/assignee delete behavior; create/list/detail/patch API validation, protected fields ignored, initial `New` status and `manual` source type, role and project-membership permissions for create/edit/upload (including Manager denials and 404 no-leak visibility); combined keyword search/filters/sort validation across enum ranks, assignee `unassigned`, date ranges, stable pagination and out-of-range `404`; deterministic duplicate scoring, threshold/top-5 ordering, project scoping, advisory response shape and never blocking creation; attachment extension/MIME/byte-signature validation, size/count limits, path-traversal and executable rejection, server-generated filenames via configured storage, transactional batch uploads, metadata not exposing storage paths/media URLs, authenticated downloads with safe headers, and temporary media storage in tests; `filter-options` visible projects/modules/assignees and attachment limits. `GET /api/v1/projects/<id>/modules/<module_id>/` deletion of a module still referenced by a bug is protected (`400`, no data loss).
- Backend tests use a fast MD5 hasher override for speed, plus a dedicated test verifying the real default hasher is used outside the override.

### Frontend tests

```powershell
cd frontend
npm test
```

Tests use **Vitest**, **jsdom**, and **React Testing Library** with mocked `fetch`. Coverage includes:

- **Phase 1 regression:** API client base URL configuration, path normalization, JSON serialization, error-envelope mapping, non-JSON errors, network failures, timeouts, missing configuration; home page loading/success/degraded/error/retry states; shared layout, navigation, and 404 routing.
- **CSRF/session API calls:** CSRF cookie parsing, `X-CSRFToken` on unsafe methods only, explicit token precedence, login fetching a fresh CSRF token before posting, logout reusing cookie or fetching token, `credentials: "include"`, and no data written to `localStorage`/`sessionStorage`.
- **Login page:** form rendering, client validation, username and email login, CSRF header, redirect to role dashboard, invalid credentials message, deactivated account message, server field-error mapping, session-check warning fallback, already-authenticated redirect.
- **Protected routes and roles:** session-check loading state, anonymous redirect to login, session error with retry, all five role dashboards with role-specific navigation and placeholders, `/dashboard` role redirect, access-denied for another role's dashboard, non-admin blocked from `/admin/users`, logout with CSRF and navigation to welcome page, logout failure keeps session and shows error.
- **Administrator user management:** loading and rendering users/roles/statuses, self-deactivation disabled, create with CSRF and payload, client/server validation errors, edit without sending blank password, deactivate/reactivate flows, backend action error display, load failure with retry.
- **Welcome page:** default `Not configured` course/instructor/group fields, configured env values and member parsing, Features/About dialogs (close button, Escape, backdrop), login entry point.
- **Role definitions:** exact five roles, labels, dashboard paths, navigation, admin-only user-management link, helper fallbacks.
- **Phase 3 project pages:** project API client wrapping; list loading/empty/error/retry states, formatting, and admin-only action visibility; create/edit forms with client validation, backend field errors, CSRF headers, success navigation/flash, edit loading/retry, and non-admin route denial; project details overview, read-only non-admin view without the user-list request, add-member flow and duplicate/invalid errors, remove-member confirmation/cancel/error, empty states, module create/edit/delete with validation and confirmation dialogs, and unavailable-project handling with retry.
- **Phase 4 bug pages and API wrapper:** bug API client query-string normalization, payload unwrapping, filter-option/limit mapping, multipart FormData upload without JSON content type, blob download and `Content-Disposition` filename parsing; bug list loading/list rendering/links/role visibility for managers, combined search/filters/dates/sort/page-size query building, project-scoped module options and clearing invalid module, Previous/Next pagination, distinct empty states with Clear filters, list and filter-option error retries, and flash messages; report form options loading/retry, required-field and attachment client validation, module filtering, successful create + multipart attachment upload with CSRF/flash, upload-failure warning while keeping the created bug, backend field-error mapping, duplicate check suggestions/empty/error states and continued submission, Manager route denial; bug details loading/unavailable retry, overview and detail rendering, flash messages, permissions-gated edit/upload controls, inline edit payload and protected fields, edit validation/server errors, attachment client validation/upload/list refresh, upload/download errors, authenticated download with object URLs, and image preview/hide lifecycle.

### Production build check

```powershell
cd frontend
npm run build
```

The production bundle must build without errors.

---

## 11. Troubleshooting

| Symptom | Likely cause | Resolution |
|---|---|---|
| `RuntimeError: DJANGO_SECRET_KEY is not set` | `backend/.env` missing or key empty | Copy `backend/.env.example` to `backend/.env` and set `DJANGO_SECRET_KEY` |
| `connection to server at "127.0.0.1", port 5432 failed: Connection refused` | PostgreSQL service not running or wrong port | Start the PostgreSQL service, verify `DB_HOST`/`DB_PORT` |
| `password authentication failed for user "bugtracker"` | Wrong `DB_USER`/`DB_PASSWORD`, or role not created | Check `backend/.env`, or recreate the role in PostgreSQL |
| `database "bug_tracking_db" does not exist` | Database not created | Run the SQL in [Section 1.2](#12-create-the-role-and-database) |
| `permission denied to create database` during tests | Role lacks `CREATEDB` | `ALTER ROLE bugtracker CREATEDB;` as a superuser |
| Migration error about `AUTH_USER_MODEL` / changed `auth_user` tables after Phase 1 | Phase 1 framework migrations were applied before the custom user model existed | For a development database with no real data, reset `bug_tracking_db` and run `python manage.py migrate` again. Back up any real data first and plan a proper migration. |
| No account can log in after a fresh migrate | No users are seeded | Run `python manage.py createsuperuser` (creates an Administrator) |
| Login says account is deactivated | An Administrator deactivated the account | Ask an Administrator to activate it; deactivation also invalidates existing sessions |
| `403` / `csrf_failed` or `permission_denied` with "CSRF Failed" on login/logout/save | Missing/expired CSRF cookie or header, or untrusted origin | Load `/api/v1/auth/csrf/`, send `X-CSRFToken`, ensure the frontend origin exactly matches `CSRF_TRUSTED_ORIGINS` (scheme/host/port), and keep `credentials: "include"` |
| Login succeeds but `/auth/me/` immediately says anonymous / session cookie not stored | Frontend and backend origins mismatch (`localhost` vs `127.0.0.1`), `CORS_ALLOW_CREDENTIALS=False`, or browser blocks cross-site cookies | Use matching origins in `VITE_API_BASE_URL`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS`; keep `CORS_ALLOW_CREDENTIALS=True`; in production use HTTPS with `SESSION_COOKIE_SECURE=True` and `CSRF_COOKIE_SECURE=True` |
| Health check returns `503` | Django cannot reach PostgreSQL | Check PostgreSQL status and `backend/.env` credentials; the UI shows "Database unavailable" |
| UI shows **Backend unreachable** | Django not running, wrong `VITE_API_BASE_URL`, or CORS blocked | Start Django on port 8000; verify `frontend/.env` is `http://localhost:8000/api/v1`; check the browser network tab |
| Browser console: CORS policy blocks request | Frontend origin not in `CORS_ALLOWED_ORIGINS` | Use `http://localhost:5173` or add your origin to `CORS_ALLOWED_ORIGINS` and restart Django |
| Welcome page shows "Not configured" for course details | `VITE_COURSE_NAME`, `VITE_INSTRUCTOR_NAME`, or `VITE_GROUP_MEMBERS` unset/blank | Set them in `frontend/.env` and restart the Vite dev server |
| Port `5173` already in use | Another process is using the port (Vite uses `strictPort`) | Stop the conflicting process or update `vite.config.js` and backend CORS/CSRF settings together |
| Port `8000` already in use | Another Django instance is running | Stop it, or run on another port and update `VITE_API_BASE_URL`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS` |
| `psql` is not recognized | PostgreSQL `bin` directory not on `PATH` | Use the full path (e.g. `C:\Program Files\PostgreSQL\18\bin\psql.exe`) |
| Frontend shows "frontend API URL is not configured" | `frontend/.env` missing or `VITE_API_BASE_URL` blank | Copy `.env.example` to `.env`, set the URL, restart `npm run dev` |
| Projects page says "No projects are assigned to you yet" | The signed-in non-Administrator has no `ProjectMembership` | Ask an Administrator to add the user to the project from the project details page |
| `403` when creating/editing a project, changing members, or changing modules | Project/member/module writes are Administrator-only | Sign in as an Administrator; non-Administrators have read-only access to projects they belong to |
| Project details show "Project unavailable" while the project exists | The signed-in user is not a member, or the project id is invalid | Non-members receive `404` without data leakage; ask an Administrator to add a membership |
| `400` "A project with this key already exists." or "A module with this name already exists in this project." | Project keys and module names are unique case-insensitively (module names per project) | Choose a different key or module name |
| `400` "Deactivated users cannot be added to a project." | The selected user account is inactive | Activate the user in User Management first or choose another active user |
| `405` when sending `DELETE /api/v1/projects/<id>/` | Project deletion is intentionally not part of Phase 3 | Use project editing/member/module management; project deletion is not supported |
| `403` "Your role is not permitted to report bugs." or access denied on `/bugs/new` | Manager accounts cannot report bugs | Sign in as Tester, Developer, Team Lead, or Administrator |
| `/bugs` shows an empty list or `404` on a bug link | The bug belongs to a project the user is not a member of (or does not exist) | Ask an Administrator to add a project membership; non-members receive `404` without data leakage |
| Bugs page shows "No bugs match your current search and filters." | Active search/filter combination returned no visible bugs | Use **Clear filters** or broaden the search/date range/project/module filters |
| `400` "Selected module does not belong to the selected project." | The module id is not part of the selected/existing bug project | Select a module listed under the chosen project |
| `400` field errors under `files` during attachment upload | File type, extension/MIME mismatch, content signature, empty file, size, or per-bug count limit failed validation | Use PNG/JPG/JPEG/PDF/TXT within `BUG_ATTACHMENT_MAX_SIZE_BYTES` per file and `BUG_ATTACHMENT_MAX_FILES_PER_BUG` per bug; adjust limits in `backend/.env` if intended |
| `403` "You do not have permission to upload attachments to this bug." | Manager role, or uploader is not a member of the bug's project | Use an Administrator or project-member reporting role |
| `403` "You do not have permission to edit this bug." | Only Administrators, Team Leads (visible project), reporters (own bug), and assignees (Developer) can edit | Use an authorized account; protected fields are not client-editable |
| `404` "Page not found." when loading a bug list page | `page` exceeds total pages after filters changed | Return to page 1 or adjust filters |
| `400` "Invalid sort field..." or invalid filter value | Unsupported `sort`/filter value sent to `/api/v1/bugs/` | Use values documented in Section 8 |
| Module deletion returns `400` while referenced by bugs | Modules linked to bugs are protected from deletion | Reassign/update bugs before deleting the module (no bug data is deleted) |
| `npm install` or `pip install` fails | No internet access or incompatible versions | Confirm network access; use Python 3.12+ and Node 20+ |

---

## Phase 4 Scope

**Implemented:**

- Django `bugs` app with `Bug` and `Attachment` models, atomic public `BUG-000001` IDs, severity/priority/status/source enums, project/module association, reporter and nullable assignee, timestamps, constraints, and indexes; additive migration `bugs.0001_initial` preserving existing data.
- Manual bug creation and permitted partial editing with protected server-owned fields, required-field validation, module-belongs-to-project validation, and role/project-membership permissions (Administrators all bugs; non-Administrators only visible-project bugs; Managers cannot report or upload; `404` without leaking unauthorized projects/bugs).
- Secure attachment upload/list/download with configurable allowed extensions, per-file size limit, per-bug file count limit, MIME and byte-signature validation, server-generated storage filenames under configured Django storage, transactional batch validation, no media URL/storage path exposure, and authenticated downloads with `nosniff`/private no-store headers.
- Keyword search, combined filters (status, severity, priority, source type, assignee including unassigned, reporter, project, module, created date range), semantic sorting with stable ordering, server-validated pagination, visible-only counts/results, and `filter-options` for UI choices and attachment limits.
- Deterministic advisory duplicate detection via `POST /api/v1/bugs/check-duplicates/` returning scored suggestions (bug ID/title/status/severity/priority/module/similarity breakdown) without ever rejecting or blocking submission.
- React **Bugs** and **Report Bug** navigation/routes/pages: search/filter/sort/pagination list, report form with duplicate suggestions and attachment selection/upload, bug details with overview/full content/permitted inline edit, attachment upload/download/image preview, loading/empty/error/retry states, protected routes, and role-aware controls. Added multipart FormData and authenticated blob-download support to the shared API client.
- Backend and frontend automated tests covering models, APIs, permissions, search/filter/pagination, duplicate detection, attachment security, forms, routes, and edge cases; production build verified.
- Updated README structure, setup/migration notes, API payloads/permissions/attachment security, environment variables, testing coverage, troubleshooting, and `phases.md` Phase 4 checklist.

**Intentionally not implemented yet (later phases):**

- Assignment/reassignment, status transitions beyond the initial `New` status, fix submission/verification, close/reopen/Duplicate/Rejected decisions, comments, notifications, and activity history.
- Automated Python code scanning (Pylint, Pyflakes, Bandit) and automated bug generation from scan results.
- Full role dashboards, charts, reports/analytics, and system settings.
- Attachment deletion/replacement UI, virus-scanning integration beyond content/type validation, cloud object storage, and deployment hardening.

---

## Phase 3 Scope

**Implemented:**

- Django `projects` app with `Project`, `ProjectMembership`, and `Module` models, `ProjectRole` choices (`member`, `tester`, `developer`, `team_lead`, `manager`), DB constraints for case-insensitive unique project keys, case-insensitive unique module names per project, unique project membership, and `end_date >= start_date`.
- Additive migration `projects.0001_initial` (Phase 1/2 data preserved).
- Project, project-member, and module REST endpoints under `/api/v1/projects/...` with session + CSRF authentication, consistent JSON responses and error envelopes, and no project deletion endpoint.
- Membership-based project visibility: Administrators see and manage all projects; Tester, Developer, Team Lead, and Manager accounts see only projects where they hold a membership. All project/member/module writes are Administrator-only and enforced independently on every endpoint.
- Validation rejecting deactivated or nonexistent users, duplicate memberships, duplicate module names, invalid date ranges, and the `administrator` project role.
- React **Projects** navigation and pages: project list with loading/empty/error states, Administrator create/edit form with client and server validation, and project details with overview, member list/add/remove (confirmation, account preserved), and module list/create/edit/delete (confirmation). Non-Administrators get a read-only details view.
- Backend and frontend automated tests covering models, APIs, permissions, route guards, forms, and management flows; production build verified.
- Updated README setup, API, permission matrix, testing, troubleshooting, and structure documentation.

**Not part of Phase 3 (Phase 4 adds manual bug reporting, attachments, search/filtering, and duplicate suggestions):**

- Assignment, lifecycle/workflow, comments, and audit-history UI.
- Automated Python code scanning (Pylint, Pyflakes, Bandit).
- Full role dashboards, reports, analytics, notifications, and system settings.
- Project deletion, member project-role editing, module nesting, account self-registration, password reset, and an audit-log viewer UI.

---

## Phase 2 Scope

**Implemented:**

- Custom Django user model (`accounts.User`) with unique email, case-insensitive unique username/email, timestamps, and five roles: Tester, Developer, Team Lead, Manager, Administrator.
- Role capabilities metadata, reusable backend permission classes (`HasRole`, `IsAdministrator`, `IsActiveAuthenticated`, `roles_required`, etc.), and `UserAuditLog` for Administrative actions.
- Django session authentication with HttpOnly session cookie, CSRF cookie/header handling for the Vite dev origin, JSON CSRF failure responses, and consistent JSON errors.
- `GET /api/v1/auth/csrf/`, `POST /api/v1/auth/login/`, `POST /api/v1/auth/logout/`, `GET /api/v1/auth/me/`.
- Administrator-only user management API: list/search/filter, create, retrieve, edit (optional password), activate, deactivate, with uniqueness validation, password validation/hashing, self-protection, last-administrator safeguards, session invalidation on deactivation, and audit logging.
- React welcome page with project overview, live backend/database status, Features/About pop-ups, and configurable course name/instructor/group members.
- Login page (username or email + password) with validation and error handling; session-cookie auth via `credentials: "include"` and `X-CSRFToken` headers; no tokens in `localStorage`.
- Protected routes with automatic session checks, role-based redirect after login, role-specific navigation and clearly labeled placeholder dashboards, and Administrator-only `/admin/users` page with create/edit/activate/deactivate UI.
- Backend and frontend automated tests; production build verified.
- Updated setup, API, security, environment, testing, and troubleshooting documentation.

**Intentionally not implemented yet (later phases):**

- Projects, project memberships, modules, and project-level permissions.
- Bug reporting, attachments, search/filtering, duplicate detection, assignment, lifecycle/workflow, comments, and audit-history UI.
- Automated Python code scanning (Pylint, Pyflakes, Bandit).
- Full role dashboards, reports, analytics, notifications, and system settings.
- Account self-registration, password reset/change-by-user, email verification, login rate limiting/lockout, and an audit-log viewer UI.

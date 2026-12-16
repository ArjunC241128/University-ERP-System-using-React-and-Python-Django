# UNI ERP — Phase 2: Authentication & Role-Based Access

Django REST Framework backend + React frontend for student / faculty / admin login,
JWT sessions, role-protected dashboards and an admin user-management screen.

```
phase2/
├── backend/    Django + DRF + SimpleJWT   (new folder, next to your frontend)
└── frontend/   React files to copy into your existing frontend\src
```

---------------------------------------------------------------------------

## 1. Backend setup (PowerShell)

Run from `D:\The University ERP System Project\backend`:

```powershell
python -m venv venv
venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_users          # creates 3 demo accounts (development only)
python manage.py runserver
```

API is now at http://localhost:8000/api/

If PowerShell blocks the activate script, run once:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

Demo accounts created by `seed_users`:

| Portal  | ID      | Password        |
|---------|---------|-----------------|
| Admin   | admin   | Admin@12345     |
| Faculty | F1001   | Faculty@12345   |
| Student | S1001   | Student@12345   |

Run the 20 automated API tests any time with `python manage.py test accounts`.

### Using PostgreSQL instead of SQLite

1. Create a database, then `pip install "psycopg[binary]"` (or uncomment it in requirements.txt).
2. Set these environment variables before `migrate` / `runserver`:
   `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` (default localhost), `DB_PORT` (default 5432).

---------------------------------------------------------------------------

## 2. Frontend setup

From `D:\The University ERP System Project\frontend`:

```powershell
npm i react-router-dom
```

Copy the new files over your `src` folder (this replaces `App.jsx`; your `HomePage.jsx` is untouched):

```powershell
xcopy "..\phase2\frontend\src" "src" /E /Y
copy "..\phase2\frontend\.env.example" ".env"
npm run dev
```

(Adjust the `..\phase2` path to wherever you unzipped this folder.)

Open http://localhost:5173 → click **Student Login** → sign in with a demo account.

Keep the backend running in a second terminal while you use the frontend.

---------------------------------------------------------------------------

## 3. API reference

Base URL: `http://localhost:8000/api`   ·   Auth header: `Authorization: Bearer <access token>`

### Authentication

| Method | Endpoint                | Who            | Purpose |
|--------|-------------------------|----------------|---------|
| POST   | `/auth/login/`          | public         | `{username, password, role}` → `{access, refresh, user}`. The role must match the account. |
| POST   | `/auth/refresh/`        | public         | `{refresh}` → new `access` (and rotated `refresh`) |
| POST   | `/auth/logout/`         | signed in      | `{refresh}` → blacklists the refresh token |
| GET    | `/auth/me/`             | signed in      | own profile |
| PUT    | `/auth/me/`             | signed in      | replace editable profile fields (name, email, phone) |
| PATCH  | `/auth/me/`             | signed in      | update some profile fields |
| POST   | `/auth/change-password/`| signed in      | `{old_password, new_password}`; signs the user out everywhere |

### Users (admin only)

| Method | Endpoint            | Purpose |
|--------|---------------------|---------|
| GET    | `/users/`           | list. Query: `?search=` `?role=student\|faculty\|admin` `?is_active=true\|false` `?ordering=-date_joined` `?page=` `?page_size=` |
| POST   | `/users/`           | create (password required) |
| GET    | `/users/{id}/`      | retrieve one |
| PUT    | `/users/{id}/`      | full update (password optional — blank keeps the old one) |
| PATCH  | `/users/{id}/`      | partial update, e.g. `{"is_active": false}` |
| DELETE | `/users/{id}/`      | delete |

Rules enforced by the API: students and faculty get **403** on `/users/`; an admin cannot
delete, deactivate or demote their own account; usernames are unique; passwords go through
Django's password validators.

---------------------------------------------------------------------------

## 4. How role-based access works

* **Backend** — `accounts/permissions.py` has `IsAdminRole`, `IsFacultyRole`, `IsStudentRole`,
  `IsAdminOrFaculty`, `IsAdminOrReadOnly` and `IsOwnerOrAdmin`. In later phases just add
  e.g. `permission_classes = [IsAdminOrFaculty]` to any viewset.
* **Frontend** — `<ProtectedRoute roles={["admin"]}>` guards each portal. Not signed in →
  that portal's login page; wrong role → your own dashboard.
* The access token lasts 30 minutes and is refreshed automatically; the refresh token lasts
  1 day and is rotated and blacklisted on logout.
* The frontend hiding a page is only convenience — the **API** is what enforces permissions.

## 5. Before deploying

* Set `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`.
* Delete the demo accounts from `seed_users`.
* Serve over HTTPS. Tokens are stored in `localStorage` for simplicity; for a production
  system consider httpOnly cookies.
* "Forgot password" by email is not part of this phase (planned with notifications in Phase 6),
  so for now an admin resets passwords from Manage Users.

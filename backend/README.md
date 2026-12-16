# IIUC ERP - Phase 3A: Backend (Django REST + MySQL)

Adds students, courses, offerings, registrations, exams, results, fee invoices, payments (SSLCommerz), payroll,
profile pictures, self-registration and a role-based dashboard API. Everything is stored in MySQL.

## Install (Windows PowerShell)
1. Copy this `backend` folder over `D:\The University ERP System Project\phase2\backend` (replace files).
2. Activate your venv, then:
   pip install -r requirements.txt
   (and, if not already installed:  pip install pymysql)
3. Set the database variables (same as before):
   $env:DB_NAME="uni_erp"; $env:DB_USER="root"; $env:DB_PASSWORD="your_password"
4. python manage.py migrate
5. python manage.py seed_demo        # optional: demo departments, courses, 30 students, 8 faculty, results, invoices, payroll
6. python manage.py runserver

Note: migration accounts/0002 replaces the old text `department` column with a Department link, so old demo users lose their department. Re-run seed_users / seed_demo.

## Demo logins (development only - delete before deployment)
admin / Admin@12345 · F1001 / Faculty@12345 · S1001 / Student@12345

## SSLCommerz (sandbox)
Get sandbox keys at developer.sslcommerz.com, then set:
$env:SSLCZ_STORE_ID="..."; $env:SSLCZ_STORE_PASSWORD="..."; $env:SSLCZ_SANDBOX="1"
Optional: BACKEND_URL (default http://localhost:8000), FRONTEND_URL (default http://localhost:5173).
Payments are confirmed server-side with SSLCommerz validation, never from the browser redirect.
Without keys, "Pay online" returns a clear 503 message.

## Endpoints (all under /api/, JWT Bearer token)
Auth: POST auth/login, auth/register, auth/refresh, auth/logout, auth/change-password · GET/PUT/PATCH auth/me (multipart for profile_picture) · DELETE auth/me/picture · GET auth/departments, public/stats
CRUD (GET list/detail, POST, PUT, PATCH, DELETE): users, students, employees, departments, terms, courses, offerings, enrollments, exams, results, invoices, payroll
Read-only: payments · GET dashboard
Actions: POST invoices/{id}/pay · invoices/{id}/record-payment · invoices/bulk-create · payroll/generate · payroll/mark-paid · results/bulk-update
Callbacks: payments/sslcommerz/success|fail|cancel|ipn

## Access
Admin: everything. Faculty: own sections, enrolments, exams and results, own payslips. Student: own registrations (while open), own published results, own invoices/payments.
Sign-up: students and faculty only; faculty accounts start inactive until an admin approves them.

## Verified
69 automated tests pass (SQLite). Not yet run against a live MySQL server or the live SSLCommerz sandbox.

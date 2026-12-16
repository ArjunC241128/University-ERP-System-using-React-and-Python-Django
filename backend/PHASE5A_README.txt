PHASE 5A - backend: class routine, notices, calendar, contact form
Run (venv active, DB_* env vars set in the SAME terminal):
  python manage.py migrate
  python manage.py seed_campus      (optional demo notices/events/routine)
  python manage.py runserver

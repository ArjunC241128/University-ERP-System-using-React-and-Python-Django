from django.core.management.base import BaseCommand

from accounts.models import Department, Role, User

# (username / ID, password, role, first name, last name)
DEMO_USERS = [
    ("admin", "Admin@12345", Role.ADMIN, "System", "Administrator"),
    ("F1001", "Faculty@12345", Role.FACULTY, "Demo", "Faculty"),
    ("S1001", "Student@12345", Role.STUDENT, "Demo", "Student"),
]


class Command(BaseCommand):
    help = "Create one demo admin, faculty and student account for local development."

    def handle(self, *args, **options):
        dept, _ = Department.objects.get_or_create(
            code="CSE", defaults={"name": "Computer Science & Engineering"}
        )
        for username, password, role, first, last in DEMO_USERS:
            if User.objects.filter(username=username).exists():
                self.stdout.write(f"  exists   {username}")
                continue
            User.objects.create_user(
                username=username,
                password=password,
                role=role,
                first_name=first,
                last_name=last,
                department=dept,
                email=f"{username.lower()}@example.com",
            )
            self.stdout.write(self.style.SUCCESS(f"  created  {username:<6} / {password}  ({role})"))
        self.stdout.write(
            self.style.WARNING("These accounts are for DEVELOPMENT only. Delete them before deploying.")
        )

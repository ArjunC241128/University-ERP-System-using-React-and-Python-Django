"""Create the first real admin from environment variables (for hosts without a shell). Safe to re-run."""
import os

from django.core.management.base import BaseCommand

from accounts.models import Role, User


class Command(BaseCommand):
    help = "Create an admin from ADMIN_USERNAME / ADMIN_PASSWORD / ADMIN_EMAIL if it does not exist."

    def handle(self, *args, **options):
        username = os.environ.get("ADMIN_USERNAME", "").strip()
        password = os.environ.get("ADMIN_PASSWORD", "")
        if not username or not password:
            self.stdout.write("ensure_admin: ADMIN_USERNAME / ADMIN_PASSWORD not set, skipping.")
            return
        if len(password) < 10:
            raise SystemExit("ensure_admin: ADMIN_PASSWORD must be at least 10 characters.")
        if User.objects.filter(username=username).exists():
            self.stdout.write(f"ensure_admin: {username} already exists.")
            return
        User.objects.create_superuser(
            username=username, password=password,
            email=os.environ.get("ADMIN_EMAIL", ""), role=Role.ADMIN,
        )
        self.stdout.write(self.style.SUCCESS(f"ensure_admin: admin {username} created."))

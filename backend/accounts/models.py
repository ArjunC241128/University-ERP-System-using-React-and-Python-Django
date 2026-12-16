import os
import uuid

from django.contrib.auth.models import AbstractUser, UserManager as DjangoUserManager
from django.db import models


class Role(models.TextChoices):
    STUDENT = "student", "Student"
    FACULTY = "faculty", "Faculty"
    ADMIN = "admin", "Admin"


class Department(models.Model):
    code = models.CharField(max_length=10, unique=True)
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.code} - {self.name}"


def profile_picture_path(instance, filename):
    """Random file name, so uploads can never overwrite each other or guess a path."""
    ext = os.path.splitext(filename)[1].lower() or ".jpg"
    return f"profiles/{uuid.uuid4().hex}{ext}"


class UserManager(DjangoUserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        # `python manage.py createsuperuser` should always produce an Admin role.
        extra_fields.setdefault("role", Role.ADMIN)
        return super().create_superuser(username, email, password, **extra_fields)


class User(AbstractUser):
    """
    One user table for all three portals.

    `username` is the university-issued ID (a student ID, a faculty ID or an
    admin username), so people sign in with the ID they already know.
    """

    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    phone = models.CharField(max_length=20, blank=True)
    department = models.ForeignKey(
        Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="members"
    )
    profile_picture = models.ImageField(upload_to=profile_picture_path, null=True, blank=True)

    objects = UserManager()

    class Meta:
        ordering = ["-date_joined"]

    def save(self, *args, **kwargs):
        # Admin-role users may open Django's own admin site; others may not.
        if not self.is_superuser:
            self.is_staff = self.role == Role.ADMIN
        super().save(*args, **kwargs)
        ensure_profile(self)

    def __str__(self):
        return f"{self.username} ({self.role})"


class StudentProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_profile")
    batch = models.PositiveSmallIntegerField(null=True, blank=True)
    current_semester = models.PositiveSmallIntegerField(default=1)
    admission_date = models.DateField(null=True, blank=True)
    guardian_name = models.CharField(max_length=120, blank=True)
    guardian_phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=255, blank=True)

    def __str__(self):
        return f"Student profile of {self.user.username}"


class EmployeeProfile(models.Model):
    """Faculty and admin staff. Salary figures feed the monthly payroll."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="employee_profile")
    designation = models.CharField(max_length=100, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    base_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    allowances = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    def __str__(self):
        return f"Employee profile of {self.user.username}"


def ensure_profile(user):
    """Every student has a StudentProfile; every faculty/admin has an EmployeeProfile."""
    if user.role == Role.STUDENT:
        StudentProfile.objects.get_or_create(user=user)
    else:
        EmployeeProfile.objects.get_or_create(user=user)

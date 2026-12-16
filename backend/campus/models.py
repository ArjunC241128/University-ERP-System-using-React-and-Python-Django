from django.conf import settings
from django.db import models
from django.utils import timezone


class Notice(models.Model):
    class Category(models.TextChoices):
        GENERAL = "general", "General"
        REGISTRATION = "registration", "Registration"
        EXAMINATION = "examination", "Examination"
        SCHOLARSHIP = "scholarship", "Scholarship"
        HOLIDAY = "holiday", "Holiday"
        EVENT = "event", "Event"

    title = models.CharField(max_length=200)
    body = models.TextField()
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.GENERAL)
    is_published = models.BooleanField(default=True)
    pinned = models.BooleanField(default=False)
    publish_date = models.DateField(default=timezone.localdate)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="notices"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-pinned", "-publish_date", "-id"]

    def __str__(self):
        return self.title


class CalendarEvent(models.Model):
    class Category(models.TextChoices):
        SEMESTER = "semester", "Semester"
        REGISTRATION = "registration", "Registration"
        EXAM = "exam", "Exam"
        HOLIDAY = "holiday", "Holiday"
        EVENT = "event", "Event"

    title = models.CharField(max_length=200)
    date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.EVENT)

    class Meta:
        ordering = ["date", "id"]

    def __str__(self):
        return self.title


class ContactMessage(models.Model):
    name = models.CharField(max_length=100)
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True)
    subject = models.CharField(max_length=150)
    message = models.TextField(max_length=3000)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name}: {self.subject}"

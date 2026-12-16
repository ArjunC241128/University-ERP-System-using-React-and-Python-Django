from django.conf import settings
from django.db import models

from accounts.models import Department

from .grading import grade_for


class Term(models.Model):
    """A semester, e.g. "Spring 2027"."""

    name = models.CharField(max_length=40, unique=True)
    start_date = models.DateField()
    end_date = models.DateField()
    registration_open = models.BooleanField(default=False)
    is_current = models.BooleanField(default=False)

    class Meta:
        ordering = ["-start_date"]

    def __str__(self):
        return self.name


class Course(models.Model):
    code = models.CharField(max_length=20, unique=True)
    title = models.CharField(max_length=160)
    credit = models.DecimalField(max_digits=3, decimal_places=1, default=3)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="courses")
    semester_level = models.PositiveSmallIntegerField(default=1)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} {self.title}"


class CourseOffering(models.Model):
    """A course delivered in a term, by one teacher, in one section."""

    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="offerings")
    term = models.ForeignKey(Term, on_delete=models.PROTECT, related_name="offerings")
    faculty = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="teaching",
        limit_choices_to={"role": "faculty"},
    )
    section = models.CharField(max_length=5, default="A")
    capacity = models.PositiveSmallIntegerField(default=60)

    class Meta:
        ordering = ["-term__start_date", "course__code", "section"]
        constraints = [
            models.UniqueConstraint(fields=["course", "term", "section"], name="unique_offering")
        ]

    def __str__(self):
        return f"{self.course.code}-{self.section} ({self.term})"


class Enrollment(models.Model):
    """A student's course registration."""

    class Status(models.TextChoices):
        REGISTERED = "registered", "Registered"
        DROPPED = "dropped", "Dropped"

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="enrollments"
    )
    offering = models.ForeignKey(CourseOffering, on_delete=models.PROTECT, related_name="enrollments")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.REGISTERED)
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-registered_at"]
        constraints = [
            models.UniqueConstraint(fields=["student", "offering"], name="unique_enrollment")
        ]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        Result.objects.get_or_create(enrollment=self)  # a mark sheet row exists from day one

    def __str__(self):
        return f"{self.student.username} -> {self.offering}"


class Exam(models.Model):
    class ExamType(models.TextChoices):
        QUIZ = "quiz", "Quiz"
        MIDTERM = "midterm", "Midterm"
        FINAL = "final", "Final"

    offering = models.ForeignKey(CourseOffering, on_delete=models.CASCADE, related_name="exams")
    exam_type = models.CharField(max_length=10, choices=ExamType.choices, default=ExamType.MIDTERM)
    date = models.DateField()
    start_time = models.TimeField()
    duration_minutes = models.PositiveSmallIntegerField(default=90)
    room = models.CharField(max_length=40, blank=True)
    total_marks = models.PositiveSmallIntegerField(default=100)

    class Meta:
        ordering = ["date", "start_time"]

    def __str__(self):
        return f"{self.offering} {self.exam_type} {self.date}"


class Result(models.Model):
    enrollment = models.OneToOneField(Enrollment, on_delete=models.CASCADE, related_name="result")
    marks = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    grade = models.CharField(max_length=3, blank=True)
    grade_point = models.DecimalField(max_digits=3, decimal_places=2, null=True, blank=True)
    is_published = models.BooleanField(default=False)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-enrollment__offering__term__start_date", "enrollment__offering__course__code"]

    def save(self, *args, **kwargs):
        self.grade, self.grade_point = grade_for(self.marks)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.enrollment} = {self.marks}"


class ClassSession(models.Model):
    """One weekly class meeting: a section of a course on a day, in a period (see routine.py)."""

    offering = models.ForeignKey(CourseOffering, on_delete=models.CASCADE, related_name="sessions")
    day = models.CharField(max_length=3)
    period = models.PositiveSmallIntegerField()
    room = models.CharField(max_length=30, blank=True)

    class Meta:
        ordering = ["offering__term_id", "day", "period"]
        constraints = [
            models.UniqueConstraint(fields=["offering", "day", "period"], name="unique_session_slot")
        ]

    def __str__(self):
        return f"{self.offering} {self.day} P{self.period}"

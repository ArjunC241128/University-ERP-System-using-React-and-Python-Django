from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Count, Q
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from accounts.mixins import SafeDeleteMixin
from accounts.models import Role
from accounts.permissions import IsAdminOrReadOnly

from .models import Course, CourseOffering, Enrollment, Exam, Result, Term
from .permissions import EnrollmentPermission, ResultPermission
from .serializers import (
    CourseSerializer,
    EnrollmentSerializer,
    ExamSerializer,
    OfferingSerializer,
    ResultSerializer,
    TermSerializer,
)


class TermViewSet(SafeDeleteMixin, ModelViewSet):
    """GET/POST /api/terms/ · GET/PUT/PATCH/DELETE /api/terms/{id}/  (admin writes)"""

    queryset = Term.objects.all()
    serializer_class = TermSerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["name"]
    ordering_fields = ["start_date", "name"]


class CourseViewSet(SafeDeleteMixin, ModelViewSet):
    """GET/POST /api/courses/?department=&level=&search= · GET/PUT/PATCH/DELETE /api/courses/{id}/"""

    serializer_class = CourseSerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["code", "title", "department__name"]
    ordering_fields = ["code", "title", "credit", "semester_level"]

    def get_queryset(self):
        qs = Course.objects.select_related("department")
        p = self.request.query_params
        if p.get("department"):
            qs = qs.filter(department_id=p["department"])
        if p.get("level"):
            qs = qs.filter(semester_level=p["level"])
        return qs


class OfferingViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Course sections offered in a term.
    GET ?term= ?department= ?mine=1 (faculty: my sections) ?open=1 (registration open)
    """

    serializer_class = OfferingSerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["course__code", "course__title", "faculty__first_name", "faculty__last_name"]
    ordering_fields = ["course__code", "section"]

    def get_queryset(self):
        qs = CourseOffering.objects.select_related(
            "course", "course__department", "term", "faculty"
        ).annotate(
            enrolled_count=Count(
                "enrollments", filter=Q(enrollments__status=Enrollment.Status.REGISTERED)
            )
        )
        qs = qs.order_by("-term__start_date", "course__code", "section")
        p = self.request.query_params
        if p.get("term"):
            qs = qs.filter(term_id=p["term"])
        if p.get("department"):
            qs = qs.filter(course__department_id=p["department"])
        if p.get("open") == "1":
            qs = qs.filter(term__registration_open=True)
        if p.get("mine") == "1" and self.request.user.role == Role.FACULTY:
            qs = qs.filter(faculty=self.request.user)
        return qs


class EnrollmentViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Course registration.

    Students:  GET own registrations · POST {offering} to register · DELETE to drop
    Faculty:   GET registrations of their own sections
    Admin:     full GET / POST / PUT / PATCH / DELETE
    """

    serializer_class = EnrollmentSerializer
    permission_classes = [EnrollmentPermission]
    search_fields = [
        "student__username",
        "student__first_name",
        "student__last_name",
        "offering__course__code",
        "offering__course__title",
    ]
    ordering_fields = ["registered_at"]

    def get_queryset(self):
        qs = Enrollment.objects.select_related(
            "student", "offering__course", "offering__term", "offering__faculty"
        )
        user = self.request.user
        if user.role == Role.STUDENT:
            qs = qs.filter(student=user)
        elif user.role == Role.FACULTY:
            qs = qs.filter(offering__faculty=user)
        p = self.request.query_params
        if p.get("term"):
            qs = qs.filter(offering__term_id=p["term"])
        if p.get("offering"):
            qs = qs.filter(offering_id=p["offering"])
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("student") and user.role != Role.STUDENT:
            qs = qs.filter(student_id=p["student"])
        return qs

    def perform_destroy(self, instance):
        if self.request.user.role == Role.STUDENT:
            if not instance.offering.term.registration_open:
                raise ValidationError("The registration period is over, so this course can no longer be dropped.")
            if instance.result.marks is not None:
                raise ValidationError("Marks are already entered for this course.")
        instance.delete()


class ExamViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Examination schedule. Everyone signed in may read their own exams; admins write.
    Students see exams for courses they are registered in, faculty for their own sections.
    """

    serializer_class = ExamSerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["offering__course__code", "offering__course__title", "room"]
    ordering_fields = ["date", "start_time"]

    def get_queryset(self):
        qs = Exam.objects.select_related("offering__course", "offering__term")
        user = self.request.user
        if user.role == Role.STUDENT:
            qs = qs.filter(
                offering__enrollments__student=user,
                offering__enrollments__status=Enrollment.Status.REGISTERED,
            ).distinct()
        elif user.role == Role.FACULTY:
            qs = qs.filter(offering__faculty=user)
        p = self.request.query_params
        if p.get("term"):
            qs = qs.filter(offering__term_id=p["term"])
        if p.get("offering"):
            qs = qs.filter(offering_id=p["offering"])
        if p.get("type"):
            qs = qs.filter(exam_type=p["type"])
        if p.get("upcoming") == "1":
            from django.utils import timezone

            qs = qs.filter(date__gte=timezone.localdate())
        return qs


class ResultViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Results (mark sheets).

    Students: GET their own published results
    Faculty:  GET / PUT / PATCH marks for their own sections, or POST /results/bulk-update/
    Admin:    full GET / POST / PUT / PATCH / DELETE
    """

    serializer_class = ResultSerializer
    permission_classes = [ResultPermission]
    search_fields = [
        "enrollment__student__username",
        "enrollment__student__first_name",
        "enrollment__student__last_name",
        "enrollment__offering__course__code",
        "enrollment__offering__course__title",
    ]
    ordering_fields = ["marks", "updated_at"]

    def get_queryset(self):
        qs = Result.objects.select_related(
            "enrollment__student",
            "enrollment__offering__course",
            "enrollment__offering__term",
        ).filter(enrollment__status=Enrollment.Status.REGISTERED)
        user = self.request.user
        if user.role == Role.STUDENT:
            qs = qs.filter(enrollment__student=user, is_published=True)
        elif user.role == Role.FACULTY:
            qs = qs.filter(enrollment__offering__faculty=user)
        p = self.request.query_params
        if p.get("term"):
            qs = qs.filter(enrollment__offering__term_id=p["term"])
        if p.get("offering"):
            qs = qs.filter(enrollment__offering_id=p["offering"])
        if p.get("student") and user.role != Role.STUDENT:
            qs = qs.filter(enrollment__student_id=p["student"])
        if p.get("published") in ("true", "false"):
            qs = qs.filter(is_published=(p["published"] == "true"))
        return qs

    @action(detail=False, methods=["post"], url_path="bulk-update")
    def bulk_update(self, request):
        """
        POST /api/results/bulk-update/
        {"results": [{"id": 1, "marks": 78.5}, ...], "publish": true}
        Saves a whole mark sheet at once. Only rows the caller may edit are accepted.
        """
        items = request.data.get("results")
        if not isinstance(items, list) or not items:
            raise ValidationError({"results": "Send a non-empty list of {id, marks}."})
        publish = request.data.get("publish")

        rows = {r.pk: r for r in self.get_queryset().filter(pk__in=[i.get("id") for i in items if isinstance(i, dict)])}
        cleaned = []
        for item in items:
            row = rows.get(item.get("id")) if isinstance(item, dict) else None
            if row is None:
                raise ValidationError({"results": f"Result {item.get('id') if isinstance(item, dict) else item} was not found."})
            raw = item.get("marks")
            if raw in (None, ""):
                marks = None
            else:
                try:
                    marks = Decimal(str(raw))
                except InvalidOperation:
                    raise ValidationError({"results": f"{row.enrollment.student.username}: marks must be a number."})
                if not Decimal("0") <= marks <= Decimal("100"):
                    raise ValidationError({"results": f"{row.enrollment.student.username}: marks must be between 0 and 100."})
            cleaned.append((row, marks))

        with transaction.atomic():
            for row, marks in cleaned:
                row.marks = marks
                if publish is not None:
                    row.is_published = bool(publish)
                row.updated_by = request.user
                row.save()
        return Response({"updated": len(cleaned)})

from django.db.models import Q
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet

from accounts.models import Role
from accounts.permissions import IsAdminOrReadOnly

from . import routine
from .models import ClassSession, CourseOffering, Enrollment

DAY_ORDER = {v: i for i, (v, _) in enumerate(routine.DAYS)}


class ClassSessionSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="offering.course.code", read_only=True)
    course_title = serializers.CharField(source="offering.course.title", read_only=True)
    section = serializers.CharField(source="offering.section", read_only=True)
    term = serializers.IntegerField(source="offering.term_id", read_only=True)
    term_name = serializers.CharField(source="offering.term.name", read_only=True)
    department = serializers.IntegerField(source="offering.course.department_id", read_only=True)
    department_code = serializers.CharField(source="offering.course.department.code", read_only=True)
    semester = serializers.IntegerField(source="offering.course.semester_level", read_only=True)
    faculty_name = serializers.SerializerMethodField()
    time = serializers.SerializerMethodField()

    class Meta:
        model = ClassSession
        fields = [
            "id", "offering", "day", "period", "room", "time",
            "course_code", "course_title", "section", "term", "term_name",
            "department", "department_code", "semester", "faculty_name",
        ]

    def get_faculty_name(self, obj):
        f = obj.offering.faculty
        return f.get_full_name() or f.username if f else ""

    def get_time(self, obj):
        for n, s, e in routine.PERIODS:
            if n == obj.period:
                return f"{s}-{e}"
        return ""

    def validate(self, attrs):
        inst = self.instance
        offering = attrs.get("offering") or (inst and inst.offering)
        day = attrs.get("day", inst.day if inst else None)
        period = attrs.get("period", inst.period if inst else None)
        room = (attrs.get("room", inst.room if inst else "") or "").strip()
        attrs["room"] = room
        if day not in DAY_ORDER:
            raise serializers.ValidationError({"day": "Classes run Saturday to Wednesday only."})
        if period not in [p[0] for p in routine.PERIODS]:
            raise serializers.ValidationError(
                {"period": f"Choose a period from 1 to {len(routine.PERIODS)} (the break is not a class period)."}
            )
        same = ClassSession.objects.filter(offering__term_id=offering.term_id, day=day, period=period)
        if inst:
            same = same.exclude(pk=inst.pk)
        course = offering.course
        if same.filter(offering=offering).exists():
            raise serializers.ValidationError("This course section already has a class in that period.")
        if same.filter(
            offering__course__department_id=course.department_id,
            offering__course__semester_level=course.semester_level,
            offering__section=offering.section,
        ).exists():
            raise serializers.ValidationError(
                "Clash: this department, semester and section already has a class in that period."
            )
        if offering.faculty_id and same.filter(offering__faculty_id=offering.faculty_id).exists():
            raise serializers.ValidationError("Clash: this teacher is already teaching in that period.")
        if room and same.filter(room__iexact=room).exists():
            raise serializers.ValidationError(f"Clash: room {room} is already in use in that period.")
        return attrs


class ClassSessionViewSet(ModelViewSet):
    """
    Class routine. Everyone signed in can read; only admins edit.
    GET ?term= ?department= ?semester= ?section= ?mine=1 (my own classes)
    """

    serializer_class = ClassSessionSerializer
    permission_classes = [IsAdminOrReadOnly]
    filter_backends = []
    pagination_class = None

    def get_queryset(self):
        qs = ClassSession.objects.select_related(
            "offering__course__department", "offering__term", "offering__faculty"
        )
        p = self.request.query_params
        user = self.request.user
        if p.get("term"):
            qs = qs.filter(offering__term_id=p["term"])
        if p.get("department"):
            qs = qs.filter(offering__course__department_id=p["department"])
        if p.get("semester"):
            qs = qs.filter(offering__course__semester_level=p["semester"])
        if p.get("section"):
            qs = qs.filter(offering__section=p["section"])
        if p.get("mine") == "1":
            if user.role == Role.FACULTY:
                qs = qs.filter(offering__faculty=user)
            elif user.role == Role.STUDENT:
                ids = Enrollment.objects.filter(
                    student=user, status=Enrollment.Status.REGISTERED
                ).values("offering_id")
                qs = qs.filter(offering_id__in=ids)
        return qs

    def list(self, request, *args, **kwargs):
        rows = sorted(self.get_queryset(), key=lambda s: (DAY_ORDER.get(s.day, 9), s.period))
        return Response(self.get_serializer(rows, many=True).data)


class RoutineMetaView(APIView):
    """GET /api/routine/slots/ : days, periods and the break, for drawing the grid."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(routine.meta())

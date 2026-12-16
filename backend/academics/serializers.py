from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import serializers

from accounts.models import Role

from .models import Course, CourseOffering, Enrollment, Exam, Result, Term

User = get_user_model()


class TermSerializer(serializers.ModelSerializer):
    class Meta:
        model = Term
        fields = ["id", "name", "start_date", "end_date", "registration_open", "is_current"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "End date must be after the start date."})
        return attrs


class CourseSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = Course
        fields = [
            "id",
            "code",
            "title",
            "credit",
            "department",
            "department_name",
            "department_code",
            "semester_level",
            "description",
        ]


class OfferingSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_title = serializers.CharField(source="course.title", read_only=True)
    credit = serializers.DecimalField(
        source="course.credit", max_digits=3, decimal_places=1, read_only=True
    )
    department_name = serializers.CharField(source="course.department.name", read_only=True)
    semester = serializers.IntegerField(source="course.semester_level", read_only=True)
    term_name = serializers.CharField(source="term.name", read_only=True)
    registration_open = serializers.BooleanField(source="term.registration_open", read_only=True)
    faculty_name = serializers.SerializerMethodField()
    enrolled_count = serializers.SerializerMethodField()
    seats_left = serializers.SerializerMethodField()
    is_registered = serializers.SerializerMethodField()
    faculty = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=Role.FACULTY), required=False, allow_null=True
    )

    class Meta:
        model = CourseOffering
        fields = [
            "id",
            "course",
            "course_code",
            "course_title",
            "credit",
            "department_name",
            "semester",
            "term",
            "term_name",
            "registration_open",
            "faculty",
            "faculty_name",
            "section",
            "capacity",
            "enrolled_count",
            "seats_left",
            "is_registered",
        ]
        validators = []  # uniqueness is checked in validate() for a friendlier message

    def get_faculty_name(self, obj):
        return (obj.faculty.get_full_name() or obj.faculty.username) if obj.faculty else ""

    def get_enrolled_count(self, obj):
        count = getattr(obj, "enrolled_count", None)
        if count is None:
            count = obj.enrollments.filter(status=Enrollment.Status.REGISTERED).count()
        return count

    def get_seats_left(self, obj):
        return max(obj.capacity - self.get_enrolled_count(obj), 0)

    def get_is_registered(self, obj):
        request = self.context.get("request")
        if not request or request.user.role != Role.STUDENT:
            return False
        if "_mine" not in self.context:
            self.context["_mine"] = set(
                Enrollment.objects.filter(
                    student=request.user, status=Enrollment.Status.REGISTERED
                ).values_list("offering_id", flat=True)
            )
        return obj.pk in self.context["_mine"]

    def validate(self, attrs):
        course = attrs.get("course", getattr(self.instance, "course", None))
        term = attrs.get("term", getattr(self.instance, "term", None))
        section = attrs.get("section", getattr(self.instance, "section", "A"))
        clash = CourseOffering.objects.filter(course=course, term=term, section=section)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                "This course already has a section with that name in this term."
            )
        return attrs


class EnrollmentSerializer(serializers.ModelSerializer):
    student = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=Role.STUDENT), required=False
    )
    student_name = serializers.SerializerMethodField()
    student_id = serializers.CharField(source="student.username", read_only=True)
    course_code = serializers.CharField(source="offering.course.code", read_only=True)
    course_title = serializers.CharField(source="offering.course.title", read_only=True)
    credit = serializers.DecimalField(
        source="offering.course.credit", max_digits=3, decimal_places=1, read_only=True
    )
    term_name = serializers.CharField(source="offering.term.name", read_only=True)
    section = serializers.CharField(source="offering.section", read_only=True)
    faculty_name = serializers.SerializerMethodField()
    registration_open = serializers.BooleanField(
        source="offering.term.registration_open", read_only=True
    )

    class Meta:
        model = Enrollment
        fields = [
            "id",
            "student",
            "student_name",
            "student_id",
            "offering",
            "course_code",
            "course_title",
            "credit",
            "term_name",
            "section",
            "faculty_name",
            "registration_open",
            "status",
            "registered_at",
        ]
        read_only_fields = ["registered_at"]
        validators = []

    def get_student_name(self, obj):
        return obj.student.get_full_name() or obj.student.username

    def get_faculty_name(self, obj):
        f = obj.offering.faculty
        return (f.get_full_name() or f.username) if f else ""

    def validate(self, attrs):
        if self.instance is not None:
            return attrs  # admin edits (e.g. change status)
        user = self.context["request"].user
        if user.role == Role.STUDENT:
            attrs["student"] = user
        elif "student" not in attrs:
            raise serializers.ValidationError({"student": "Select a student."})

        student, offering = attrs["student"], attrs["offering"]
        term = offering.term

        if user.role == Role.STUDENT and not term.registration_open:
            raise serializers.ValidationError(f"Registration for {term.name} is closed.")

        mine = Enrollment.objects.filter(student=student)
        if mine.filter(offering=offering).exists():
            raise serializers.ValidationError("This student is already registered for this section.")
        registered = mine.filter(status=Enrollment.Status.REGISTERED, offering__term=term)
        if registered.filter(offering__course=offering.course).exists():
            raise serializers.ValidationError(
                f"Already registered for {offering.course.code} in {term.name}."
            )
        taken = offering.enrollments.filter(status=Enrollment.Status.REGISTERED).count()
        if taken >= offering.capacity:
            raise serializers.ValidationError("This section is full.")
        used = sum(e.offering.course.credit for e in registered.select_related("offering__course"))
        if used + offering.course.credit > settings.MAX_CREDITS_PER_TERM:
            raise serializers.ValidationError(
                f"This would exceed the {settings.MAX_CREDITS_PER_TERM}-credit limit for {term.name} "
                f"(you have {used} credits)."
            )
        return attrs


class ExamSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="offering.course.code", read_only=True)
    course_title = serializers.CharField(source="offering.course.title", read_only=True)
    term_name = serializers.CharField(source="offering.term.name", read_only=True)
    section = serializers.CharField(source="offering.section", read_only=True)
    exam_type_label = serializers.CharField(source="get_exam_type_display", read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id",
            "offering",
            "course_code",
            "course_title",
            "term_name",
            "section",
            "exam_type",
            "exam_type_label",
            "date",
            "start_time",
            "duration_minutes",
            "room",
            "total_marks",
        ]


class ResultSerializer(serializers.ModelSerializer):
    offering = serializers.IntegerField(source="enrollment.offering_id", read_only=True)
    student = serializers.IntegerField(source="enrollment.student_id", read_only=True)
    student_name = serializers.SerializerMethodField()
    student_id = serializers.CharField(source="enrollment.student.username", read_only=True)
    course_code = serializers.CharField(source="enrollment.offering.course.code", read_only=True)
    course_title = serializers.CharField(source="enrollment.offering.course.title", read_only=True)
    credit = serializers.DecimalField(
        source="enrollment.offering.course.credit", max_digits=3, decimal_places=1, read_only=True
    )
    term_name = serializers.CharField(source="enrollment.offering.term.name", read_only=True)
    section = serializers.CharField(source="enrollment.offering.section", read_only=True)
    marks = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True
    )
    # Needed to create a mark-sheet row; ignored on update (a row never moves to another student).
    enrollment = serializers.PrimaryKeyRelatedField(queryset=Enrollment.objects.all(), required=False)

    class Meta:
        model = Result
        fields = [
            "id",
            "enrollment",
            "offering",
            "student",
            "student_name",
            "student_id",
            "course_code",
            "course_title",
            "credit",
            "term_name",
            "section",
            "marks",
            "grade",
            "grade_point",
            "is_published",
            "updated_at",
        ]
        read_only_fields = ["grade", "grade_point", "updated_at"]

    def get_student_name(self, obj):
        s = obj.enrollment.student
        return s.get_full_name() or s.username

    def validate(self, attrs):
        if self.instance is None and "enrollment" not in attrs:
            raise serializers.ValidationError({"enrollment": "Select the registration this result belongs to."})
        return attrs

    def update(self, instance, validated_data):
        validated_data.pop("enrollment", None)
        validated_data["updated_by"] = self.context["request"].user
        return super().update(instance, validated_data)

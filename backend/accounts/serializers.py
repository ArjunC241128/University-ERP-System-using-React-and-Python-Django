from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Department, EmployeeProfile, Role, StudentProfile, User

USER_FIELDS = [
    "id",
    "username",
    "first_name",
    "last_name",
    "full_name",
    "email",
    "role",
    "phone",
    "department",
    "department_name",
    "profile_picture",
    "is_active",
    "date_joined",
    "last_login",
]

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


def validate_picture(file):
    limit_mb = settings.MAX_PROFILE_PICTURE_MB
    if file.size > limit_mb * 1024 * 1024:
        raise serializers.ValidationError(f"The image must be {limit_mb} MB or smaller.")
    content_type = getattr(file, "content_type", "") or ""
    if content_type and content_type not in ALLOWED_IMAGE_TYPES:
        raise serializers.ValidationError("Please upload a JPG, PNG or WebP image.")


def check_password_strength(password, user):
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({"password": list(exc.messages)})


# --------------------------------------------------------------- Departments
class DepartmentSerializer(serializers.ModelSerializer):
    student_count = serializers.IntegerField(read_only=True)
    course_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Department
        fields = ["id", "code", "name", "student_count", "course_count"]


# --------------------------------------------------------------------- Users
class UserSerializer(serializers.ModelSerializer):
    """Read representation used everywhere a user is returned."""

    full_name = serializers.SerializerMethodField()
    department_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = USER_FIELDS

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_department_name(self, obj):
        return obj.department.name if obj.department else ""


class ProfileSerializer(UserSerializer):
    """GET / PUT / PATCH /auth/me/ — people edit only their contact details and photo."""

    profile_picture = serializers.ImageField(
        required=False, allow_null=True, validators=[validate_picture]
    )
    details = serializers.SerializerMethodField()

    class Meta(UserSerializer.Meta):
        fields = USER_FIELDS + ["details"]
        read_only_fields = [
            "id",
            "username",
            "role",
            "department",
            "is_active",
            "date_joined",
            "last_login",
        ]

    def get_details(self, obj):
        if obj.role == Role.STUDENT and hasattr(obj, "student_profile"):
            p = obj.student_profile
            return {
                "batch": p.batch,
                "current_semester": p.current_semester,
                "admission_date": p.admission_date,
            }
        if hasattr(obj, "employee_profile"):
            p = obj.employee_profile
            return {"designation": p.designation, "joining_date": p.joining_date}
        return {}

    def update(self, instance, validated_data):
        # Replacing or removing the picture also deletes the old file from disk.
        if "profile_picture" in validated_data and instance.profile_picture:
            instance.profile_picture.delete(save=False)
        return super().update(instance, validated_data)


class UserWriteSerializer(serializers.ModelSerializer):
    """Admin create (POST) / replace (PUT) / partial update (PATCH)."""

    password = serializers.CharField(
        write_only=True, required=False, style={"input_type": "password"}
    )

    class Meta:
        model = User
        fields = [
            "username",
            "first_name",
            "last_name",
            "email",
            "role",
            "phone",
            "department",
            "is_active",
            "password",
        ]

    def validate(self, attrs):
        password = attrs.get("password")
        if self.instance is None and not password:
            raise serializers.ValidationError({"password": "Password is required."})
        if password:
            candidate = self.instance or User(
                username=attrs.get("username", ""),
                first_name=attrs.get("first_name", ""),
                last_name=attrs.get("last_name", ""),
                email=attrs.get("email", ""),
            )
            check_password_strength(password, candidate)
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance

    def to_representation(self, instance):
        return UserSerializer(instance, context=self.context).data


class RegisterSerializer(serializers.Serializer):
    """Public sign-up. Students are active at once; faculty wait for admin approval."""

    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=[(Role.STUDENT, "Student"), (Role.FACULTY, "Faculty")])
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.all(), required=False, allow_null=True
    )

    def validate_username(self, value):
        value = value.strip()
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("An account with this ID already exists.")
        return value

    def validate(self, attrs):
        check_password_strength(
            attrs["password"],
            User(
                username=attrs["username"],
                first_name=attrs.get("first_name", ""),
                last_name=attrs.get("last_name", ""),
                email=attrs.get("email", ""),
            ),
        )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        role = validated_data["role"]
        user = User(**validated_data, is_active=(role == Role.STUDENT))
        user.set_password(password)
        user.save()
        return user


class RoleTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Login with ID + password + the portal the person is signing in to.

    A faculty member typing correct credentials on the *student* login form
    is rejected, so each portal only accepts its own role.
    """

    role = serializers.ChoiceField(choices=Role.choices)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["name"] = user.get_full_name() or user.username
        return token

    def validate(self, attrs):
        role = attrs.pop("role")
        data = super().validate(attrs)  # raises AuthenticationFailed on bad credentials
        if self.user.role != role:
            RefreshToken(data["refresh"]).blacklist()  # don't leave a usable token behind
            raise AuthenticationFailed(
                f"This account is not registered as a {role} account.",
                code="role_mismatch",
            )
        data["user"] = UserSerializer(self.user, context=self.context).data
        return data


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate_new_password(self, value):
        try:
            validate_password(value, self.context["request"].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def save(self):
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])
        return user


# ------------------------------------------- Students and staff (with profiles)
class ProfiledUserSerializer(serializers.ModelSerializer):
    """Shared create/update logic for users that carry a one-to-one profile row."""

    profile_key = ""
    default_role = Role.STUDENT

    password = serializers.CharField(
        write_only=True, required=False, style={"input_type": "password"}
    )
    full_name = serializers.SerializerMethodField()
    department_name = serializers.SerializerMethodField()
    profile_picture = serializers.ImageField(read_only=True)

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_department_name(self, obj):
        return obj.department.name if obj.department else ""

    def validate(self, attrs):
        password = attrs.get("password")
        if self.instance is None and not password:
            raise serializers.ValidationError({"password": "Password is required."})
        if password:
            candidate = self.instance or User(
                username=attrs.get("username", ""),
                first_name=attrs.get("first_name", ""),
                last_name=attrs.get("last_name", ""),
                email=attrs.get("email", ""),
            )
            check_password_strength(password, candidate)
        return attrs

    def _apply_profile(self, user, data):
        if data:
            profile = getattr(user, self.profile_key)
            for key, value in data.items():
                setattr(profile, key, value)
            profile.save()

    def create(self, validated_data):
        profile = validated_data.pop(self.profile_key, {})
        password = validated_data.pop("password")
        validated_data.setdefault("role", self.default_role)
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        self._apply_profile(user, profile)
        return user

    def update(self, instance, validated_data):
        profile = validated_data.pop(self.profile_key, {})
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        self._apply_profile(instance, profile)
        return instance


class StudentSerializer(ProfiledUserSerializer):
    profile_key = "student_profile"
    default_role = Role.STUDENT

    batch = serializers.IntegerField(
        source="student_profile.batch", required=False, allow_null=True
    )
    current_semester = serializers.IntegerField(
        source="student_profile.current_semester", required=False, min_value=1, max_value=12
    )
    admission_date = serializers.DateField(
        source="student_profile.admission_date", required=False, allow_null=True
    )
    guardian_name = serializers.CharField(
        source="student_profile.guardian_name", required=False, allow_blank=True
    )
    guardian_phone = serializers.CharField(
        source="student_profile.guardian_phone", required=False, allow_blank=True
    )
    address = serializers.CharField(
        source="student_profile.address", required=False, allow_blank=True
    )
    cgpa = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "phone",
            "department",
            "department_name",
            "is_active",
            "password",
            "profile_picture",
            "batch",
            "current_semester",
            "admission_date",
            "guardian_name",
            "guardian_phone",
            "address",
            "cgpa",
        ]

    def get_cgpa(self, obj):
        from academics.services import cgpa_for

        value = cgpa_for(obj)
        return str(value) if value is not None else None


class EmployeeSerializer(ProfiledUserSerializer):
    profile_key = "employee_profile"
    default_role = Role.FACULTY

    role = serializers.ChoiceField(
        choices=[(Role.FACULTY, "Faculty"), (Role.ADMIN, "Admin")], default=Role.FACULTY
    )
    designation = serializers.CharField(
        source="employee_profile.designation", required=False, allow_blank=True
    )
    joining_date = serializers.DateField(
        source="employee_profile.joining_date", required=False, allow_null=True
    )
    base_salary = serializers.DecimalField(
        source="employee_profile.base_salary", max_digits=10, decimal_places=2, required=False
    )
    allowances = serializers.DecimalField(
        source="employee_profile.allowances", max_digits=10, decimal_places=2, required=False
    )
    deductions = serializers.DecimalField(
        source="employee_profile.deductions", max_digits=10, decimal_places=2, required=False
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "role",
            "phone",
            "department",
            "department_name",
            "is_active",
            "password",
            "profile_picture",
            "designation",
            "joining_date",
            "base_salary",
            "allowances",
            "deductions",
        ]

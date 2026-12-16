from django.db.models import Count, Q
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.generics import ListAPIView, RetrieveUpdateAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .mixins import ProtectSelfMixin, SafeDeleteMixin
from .models import Department, Role, User
from .permissions import IsAdminOrFacultyReadOnly, IsAdminOrReadOnly, IsAdminRole
from .serializers import (
    ChangePasswordSerializer,
    DepartmentSerializer,
    EmployeeSerializer,
    ProfileSerializer,
    RegisterSerializer,
    RoleTokenObtainPairSerializer,
    StudentSerializer,
    UserSerializer,
    UserWriteSerializer,
)


# --------------------------------------------------------------------- Auth
class LoginView(TokenObtainPairView):
    """POST /api/auth/login/  {username, password, role} -> {access, refresh, user}"""

    serializer_class = RoleTokenObtainPairSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class RegisterView(APIView):
    """
    POST /api/auth/register/   public sign-up for students and faculty.

    Students can sign in immediately. Faculty accounts are created inactive and
    must be approved by an administrator (Manage Staff -> activate).
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        pending = not user.is_active
        message = (
            "Account created. An administrator must approve it before you can sign in."
            if pending
            else "Account created. You can now sign in."
        )
        return Response(
            {"detail": message, "pending_approval": pending, "username": user.username},
            status=status.HTTP_201_CREATED,
        )


class LogoutView(APIView):
    """POST /api/auth/logout/  {refresh}  — blacklists the refresh token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh = request.data.get("refresh")
        if not refresh:
            return Response({"detail": "Refresh token is required."}, status=400)
        try:
            token = RefreshToken(refresh)
            if str(token.get(jwt_settings.USER_ID_CLAIM)) != str(request.user.pk):
                raise PermissionDenied("This token does not belong to you.")
            token.blacklist()
        except TokenError:
            return Response({"detail": "Invalid or expired token."}, status=400)
        return Response(status=status.HTTP_205_RESET_CONTENT)


class MeView(RetrieveUpdateAPIView):
    """
    GET    /api/auth/me/   own profile
    PUT    /api/auth/me/   replace the editable profile fields
    PATCH  /api/auth/me/   update some editable fields, incl. profile_picture (multipart upload)
    """

    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self):
        return self.request.user


class MePictureView(APIView):
    """DELETE /api/auth/me/picture/  — remove the profile picture."""

    permission_classes = [IsAuthenticated]

    def delete(self, request):
        user = request.user
        if user.profile_picture:
            user.profile_picture.delete(save=False)
            user.profile_picture = None
            user.save(update_fields=["profile_picture"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChangePasswordView(APIView):
    """POST /api/auth/change-password/  {old_password, new_password}"""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        # Sign the user out everywhere: blacklist every refresh token they hold.
        for outstanding in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=outstanding)
        return Response({"detail": "Password changed. Please sign in again."})


# ------------------------------------------------------------- Public data
class PublicDepartmentsView(ListAPIView):
    """GET /api/auth/departments/  — for the Create Account form (no sign-in needed)."""

    permission_classes = [AllowAny]
    authentication_classes = []
    pagination_class = None
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    filter_backends = []


class PublicStatsView(APIView):
    """GET /api/public/stats/  — real counts for the public homepage."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        from academics.models import Course

        active = User.objects.filter(is_active=True)
        return Response(
            [
                {"id": 1, "label": "Students", "value": active.filter(role=Role.STUDENT).count(), "icon": "students"},
                {"id": 2, "label": "Departments", "value": Department.objects.count(), "icon": "departments"},
                {"id": 3, "label": "Faculty Members", "value": active.filter(role=Role.FACULTY).count(), "icon": "faculty"},
                {"id": 4, "label": "Courses Offered", "value": Course.objects.count(), "icon": "programs"},
            ]
        )


# ------------------------------------------------------- Admin CRUD viewsets
class UserViewSet(SafeDeleteMixin, ProtectSelfMixin, ModelViewSet):
    """
    Admin-only user management.

    GET     /api/users/           list   (?search= ?role= ?is_active= ?ordering= ?page= ?page_size=)
    POST    /api/users/           create
    GET     /api/users/{id}/      retrieve
    PUT     /api/users/{id}/      full update
    PATCH   /api/users/{id}/      partial update (e.g. {"is_active": false})
    DELETE  /api/users/{id}/      delete
    """

    queryset = User.objects.select_related("department").order_by("-date_joined")
    permission_classes = [IsAdminRole]
    search_fields = ["username", "first_name", "last_name", "email", "department__name"]
    ordering_fields = ["username", "date_joined", "role", "last_login"]

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return UserSerializer
        return UserWriteSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if params.get("role") in Role.values:
            qs = qs.filter(role=params["role"])
        if params.get("is_active") in ("true", "false"):
            qs = qs.filter(is_active=(params["is_active"] == "true"))
        return qs


class DepartmentViewSet(SafeDeleteMixin, ModelViewSet):
    """GET/POST /api/departments/ · GET/PUT/PATCH/DELETE /api/departments/{id}/ (admin writes)"""

    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name"]

    def get_queryset(self):
        return Department.objects.annotate(
            student_count=Count("members", filter=Q(members__role=Role.STUDENT), distinct=True),
            course_count=Count("courses", distinct=True),
        ).order_by("name")


class StudentViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Student management (admins write, faculty read).

    GET    /api/students/?search=&department=&semester=&is_active=
    POST   /api/students/        creates the login account and the student record together
    GET/PUT/PATCH/DELETE /api/students/{id}/
    """

    serializer_class = StudentSerializer
    permission_classes = [IsAdminOrFacultyReadOnly]
    search_fields = ["username", "first_name", "last_name", "email"]
    ordering_fields = ["username", "date_joined", "first_name"]

    def get_queryset(self):
        qs = User.objects.filter(role=Role.STUDENT).select_related("department", "student_profile")
        p = self.request.query_params
        if p.get("department"):
            qs = qs.filter(department_id=p["department"])
        if p.get("semester"):
            qs = qs.filter(student_profile__current_semester=p["semester"])
        if p.get("is_active") in ("true", "false"):
            qs = qs.filter(is_active=(p["is_active"] == "true"))
        return qs.order_by("username")


class EmployeeViewSet(SafeDeleteMixin, ProtectSelfMixin, ModelViewSet):
    """Faculty and admin staff, with salary details for payroll (admin only)."""

    serializer_class = EmployeeSerializer
    permission_classes = [IsAdminRole]
    search_fields = ["username", "first_name", "last_name", "email", "employee_profile__designation"]
    ordering_fields = ["username", "date_joined"]

    def get_queryset(self):
        qs = User.objects.filter(role__in=[Role.FACULTY, Role.ADMIN]).select_related(
            "department", "employee_profile"
        )
        p = self.request.query_params
        if p.get("role") in (Role.FACULTY, Role.ADMIN):
            qs = qs.filter(role=p["role"])
        if p.get("is_active") in ("true", "false"):
            qs = qs.filter(is_active=(p["is_active"] == "true"))
        return qs.order_by("username")

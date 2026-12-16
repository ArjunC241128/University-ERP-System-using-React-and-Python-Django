from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    ChangePasswordView,
    DepartmentViewSet,
    EmployeeViewSet,
    LoginView,
    LogoutView,
    MePictureView,
    MeView,
    PublicDepartmentsView,
    PublicStatsView,
    RegisterView,
    StudentViewSet,
    UserViewSet,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")
router.register("students", StudentViewSet, basename="student")
router.register("employees", EmployeeViewSet, basename="employee")
router.register("departments", DepartmentViewSet, basename="department")

urlpatterns = [
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("auth/me/picture/", MePictureView.as_view(), name="me-picture"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("auth/departments/", PublicDepartmentsView.as_view(), name="public-departments"),
    path("public/stats/", PublicStatsView.as_view(), name="public-stats"),
    path("", include(router.urls)),
]

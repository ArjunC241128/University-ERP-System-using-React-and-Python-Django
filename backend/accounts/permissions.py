"""
Role-based permission classes.

Use them on any view in later phases, for example:

    class CourseViewSet(ModelViewSet):
        permission_classes = [IsAdminOrFaculty]
"""
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Role


class HasRole(BasePermission):
    allowed_roles: tuple = ()

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role in self.allowed_roles)


class IsAdminRole(HasRole):
    allowed_roles = (Role.ADMIN,)


class IsFacultyRole(HasRole):
    allowed_roles = (Role.FACULTY,)


class IsStudentRole(HasRole):
    allowed_roles = (Role.STUDENT,)


class IsAdminOrFaculty(HasRole):
    allowed_roles = (Role.ADMIN, Role.FACULTY)


class IsAdminOrReadOnly(BasePermission):
    """Any signed-in user may read; only admins may write."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or user.role == Role.ADMIN


class IsOwnerOrAdmin(BasePermission):
    """Object-level: the record's owner (obj.user) or an admin."""

    def has_object_permission(self, request, view, obj):
        owner = getattr(obj, "user", obj)
        return request.user.role == Role.ADMIN or owner == request.user


class IsAdminOrFacultyReadOnly(BasePermission):
    """Admins may read and write; faculty may only read; everyone else is refused."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.role == Role.ADMIN:
            return True
        return user.role == Role.FACULTY and request.method in SAFE_METHODS

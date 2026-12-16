from rest_framework.permissions import BasePermission

from accounts.models import Role


class ActionPermission(BasePermission):
    """Allow each role only the listed viewset actions. Admins may do everything."""

    student_actions: tuple = ()
    faculty_actions: tuple = ()

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.role == Role.ADMIN:
            return True
        if user.role == Role.STUDENT:
            return view.action in self.student_actions
        if user.role == Role.FACULTY:
            return view.action in self.faculty_actions
        return False


class EnrollmentPermission(ActionPermission):
    student_actions = ("list", "retrieve", "create", "destroy")
    faculty_actions = ("list", "retrieve")


class ResultPermission(ActionPermission):
    student_actions = ("list", "retrieve")
    faculty_actions = ("list", "retrieve", "update", "partial_update", "bulk_update")

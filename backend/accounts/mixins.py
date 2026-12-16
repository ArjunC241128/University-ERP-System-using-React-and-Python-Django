from django.db.models import ProtectedError
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response


class SafeDeleteMixin:
    """Return a readable 409 instead of a server error when a record is still in use."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {
                    "detail": "This record is linked to other records (registrations, "
                    "invoices, payslips or courses) and cannot be deleted. "
                    "Deactivate it or remove the linked records first."
                },
                status=409,
            )


class ProtectSelfMixin:
    """An admin may not delete, deactivate or demote their own account."""

    def perform_update(self, serializer):
        instance = serializer.instance
        if instance.pk == self.request.user.pk:
            data = serializer.validated_data
            if data.get("is_active") is False or data.get("role", instance.role) != instance.role:
                raise PermissionDenied(
                    "You cannot deactivate or change the role of your own account."
                )
        serializer.save()

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise PermissionDenied("You cannot delete your own account.")
        instance.delete()

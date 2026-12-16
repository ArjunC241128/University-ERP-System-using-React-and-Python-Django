from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Department, EmployeeProfile, StudentProfile, User

UNIVERSITY_FIELDS = ("University", {"fields": ("role", "phone", "department", "profile_picture")})


@admin.register(User)
class AccountUserAdmin(UserAdmin):
    list_display = ("username", "get_full_name", "email", "role", "department", "is_active")
    list_filter = ("role", "is_active", "department")
    search_fields = ("username", "first_name", "last_name", "email")
    fieldsets = UserAdmin.fieldsets + (UNIVERSITY_FIELDS,)
    add_fieldsets = UserAdmin.add_fieldsets + (UNIVERSITY_FIELDS,)


admin.site.register(Department)
admin.site.register(StudentProfile)
admin.site.register(EmployeeProfile)

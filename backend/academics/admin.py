from django.contrib import admin

from .models import Course, CourseOffering, Enrollment, Exam, Result, Term

for model in (Term, Course, CourseOffering, Enrollment, Exam, Result):
    admin.site.register(model)

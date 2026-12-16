from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CourseViewSet,
    EnrollmentViewSet,
    ExamViewSet,
    OfferingViewSet,
    ResultViewSet,
    TermViewSet,
)

router = DefaultRouter()
router.register("terms", TermViewSet, basename="term")
router.register("courses", CourseViewSet, basename="course")
router.register("offerings", OfferingViewSet, basename="offering")
router.register("enrollments", EnrollmentViewSet, basename="enrollment")
router.register("exams", ExamViewSet, basename="exam")
router.register("results", ResultViewSet, basename="result")

urlpatterns = [path("", include(router.urls))]

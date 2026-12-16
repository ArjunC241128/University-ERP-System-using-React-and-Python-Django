from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("notices", views.NoticeViewSet, basename="notice")
router.register("calendar-events", views.CalendarEventViewSet, basename="calendar-event")
router.register("contact-messages", views.ContactMessageViewSet, basename="contact-message")

urlpatterns = [
    path("public/notices/", views.PublicNoticeList.as_view()),
    path("public/notices/<int:pk>/", views.PublicNoticeDetail.as_view()),
    path("public/calendar/", views.PublicCalendar.as_view()),
    path("public/contact/", views.PublicContact.as_view()),
    path("", include(router.urls)),
]

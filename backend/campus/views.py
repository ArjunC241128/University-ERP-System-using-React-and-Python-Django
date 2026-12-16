from django.db.models import Q
from django.utils import timezone
from rest_framework import mixins, status
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet, ModelViewSet

from accounts.pagination import StandardPagination
from accounts.permissions import IsAdminRole

from .models import CalendarEvent, ContactMessage, Notice
from .serializers import (
    CalendarEventSerializer,
    ContactMessageSerializer,
    ContactSubmitSerializer,
    NoticeSerializer,
    PublicNoticeSerializer,
)


class NoticeViewSet(ModelViewSet):
    """Admin: manage notices. GET ?category= ?published=1|0 ?search="""

    serializer_class = NoticeSerializer
    permission_classes = [IsAdminRole]
    search_fields = ["title", "body"]

    def get_queryset(self):
        qs = Notice.objects.select_related("created_by")
        p = self.request.query_params
        if p.get("category"):
            qs = qs.filter(category=p["category"])
        if p.get("published") in ("0", "1"):
            qs = qs.filter(is_published=p["published"] == "1")
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class CalendarEventViewSet(ModelViewSet):
    serializer_class = CalendarEventSerializer
    permission_classes = [IsAdminRole]
    queryset = CalendarEvent.objects.all()
    search_fields = ["title"]


class ContactMessageViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
    mixins.DestroyModelMixin, GenericViewSet,
):
    """Admin inbox. PATCH {is_read} to mark read. GET ?unread=1"""

    serializer_class = ContactMessageSerializer
    permission_classes = [IsAdminRole]
    search_fields = ["name", "email", "subject", "message"]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        qs = ContactMessage.objects.all()
        if self.request.query_params.get("unread") == "1":
            qs = qs.filter(is_read=False)
        return qs


class _Public:
    permission_classes = [AllowAny]
    authentication_classes = []
    filter_backends = []


class PublicNoticeList(_Public, ListAPIView):
    """GET /api/public/notices/ ?category= ?search= ?page= ?page_size="""

    serializer_class = PublicNoticeSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        qs = Notice.objects.filter(is_published=True, publish_date__lte=timezone.localdate())
        p = self.request.query_params
        if p.get("category"):
            qs = qs.filter(category=p["category"])
        if p.get("search"):
            qs = qs.filter(Q(title__icontains=p["search"]) | Q(body__icontains=p["search"]))
        return qs


class PublicNoticeDetail(_Public, RetrieveAPIView):
    serializer_class = PublicNoticeSerializer

    def get_queryset(self):
        return Notice.objects.filter(is_published=True, publish_date__lte=timezone.localdate())


class PublicCalendar(_Public, ListAPIView):
    """GET /api/public/calendar/ ?from=YYYY-MM-DD ?to=YYYY-MM-DD  (all events, oldest first)"""

    serializer_class = CalendarEventSerializer
    pagination_class = None

    def get_queryset(self):
        qs = CalendarEvent.objects.all()
        p = self.request.query_params
        if p.get("from"):
            qs = qs.filter(Q(date__gte=p["from"]) | Q(end_date__gte=p["from"]))
        if p.get("to"):
            qs = qs.filter(date__lte=p["to"])
        return qs


class PublicContact(APIView):
    """POST /api/public/contact/ : the homepage contact form."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "contact"

    def post(self, request):
        s = ContactSubmitSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        if not data.pop("website", ""):  # honeypot empty = human; bots fill it and get a fake success
            ContactMessage.objects.create(**data)
        return Response(
            {"detail": "Thank you! Your message has been sent. We will get back to you soon."},
            status=status.HTTP_201_CREATED,
        )

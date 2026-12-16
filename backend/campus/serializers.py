from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import CalendarEvent, ContactMessage, Notice


class NoticeSerializer(serializers.ModelSerializer):
    is_new = serializers.SerializerMethodField()
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Notice
        fields = ["id", "title", "body", "category", "category_label", "is_published", "pinned",
                  "publish_date", "is_new", "created_by_name", "created_at"]
        read_only_fields = ["created_at"]

    def get_is_new(self, obj):
        return obj.publish_date >= timezone.localdate() - timedelta(days=7)

    def get_created_by_name(self, obj):
        return (obj.created_by.get_full_name() or obj.created_by.username) if obj.created_by else ""


class PublicNoticeSerializer(NoticeSerializer):
    class Meta(NoticeSerializer.Meta):
        fields = ["id", "title", "body", "category", "category_label", "pinned", "publish_date", "is_new"]


class CalendarEventSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = CalendarEvent
        fields = ["id", "title", "date", "end_date", "category", "category_label"]

    def validate(self, attrs):
        start = attrs.get("date", getattr(self.instance, "date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if end and start and end < start:
            raise serializers.ValidationError({"end_date": "End date cannot be before the start date."})
        return attrs


class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ["id", "name", "email", "phone", "subject", "message", "is_read", "created_at"]
        read_only_fields = ["name", "email", "phone", "subject", "message", "created_at"]


class ContactSubmitSerializer(serializers.ModelSerializer):
    website = serializers.CharField(required=False, allow_blank=True, write_only=True)  # honeypot

    class Meta:
        model = ContactMessage
        fields = ["name", "email", "phone", "subject", "message", "website"]
        extra_kwargs = {"message": {"max_length": 3000}}

    def validate_name(self, v):
        v = v.strip()
        if len(v) < 2:
            raise serializers.ValidationError("Please enter your name.")
        return v

    def validate_phone(self, v):
        v = v.strip()
        if v and not __import__("re").fullmatch(r"[0-9+\-\s]{7,20}", v):
            raise serializers.ValidationError("Enter a valid phone number.")
        return v

    def validate_message(self, v):
        v = v.strip()
        if len(v) < 10:
            raise serializers.ValidationError("Please write at least 10 characters.")
        return v

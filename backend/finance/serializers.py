from django.contrib.auth import get_user_model
from rest_framework import serializers

from accounts.models import Role

from .models import FeeInvoice, Payment, Payroll

User = get_user_model()


def display_name(user):
    return user.get_full_name() or user.username


class FeeInvoiceSerializer(serializers.ModelSerializer):
    student = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role=Role.STUDENT))
    student_name = serializers.SerializerMethodField()
    student_id = serializers.CharField(source="student.username", read_only=True)
    term_name = serializers.SerializerMethodField()
    invoice_no = serializers.CharField(read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = FeeInvoice
        fields = [
            "id",
            "invoice_no",
            "student",
            "student_name",
            "student_id",
            "term",
            "term_name",
            "title",
            "amount",
            "due_date",
            "status",
            "is_overdue",
            "paid_at",
            "created_at",
        ]
        read_only_fields = ["paid_at", "created_at"]

    def get_student_name(self, obj):
        return display_name(obj.student)

    def get_term_name(self, obj):
        return obj.term.name if obj.term else ""

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("The amount must be greater than zero.")
        return value

    def validate_status(self, value):
        # Marking an invoice paid by hand goes through "Record payment" so a payment row exists.
        if self.instance and value == FeeInvoice.Status.PAID and self.instance.status != value:
            raise serializers.ValidationError("Use Record payment to mark an invoice as paid.")
        if not self.instance and value == FeeInvoice.Status.PAID:
            raise serializers.ValidationError("A new invoice cannot start as paid.")
        return value


class PaymentSerializer(serializers.ModelSerializer):
    invoice_no = serializers.CharField(source="invoice.invoice_no", read_only=True)
    invoice_title = serializers.CharField(source="invoice.title", read_only=True)
    student_name = serializers.SerializerMethodField()
    student_id = serializers.CharField(source="invoice.student.username", read_only=True)
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    channel_label = serializers.CharField(source="get_channel_display", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "tran_id",
            "invoice",
            "invoice_no",
            "invoice_title",
            "student_name",
            "student_id",
            "amount",
            "method",
            "method_label",
            "status",
            "bank_tran_id",
            "card_type",
            "provider",
            "channel",
            "channel_label",
            "payer_name",
            "payer_email",
            "payer_phone",
            "address",
            "city",
            "state",
            "postcode",
            "country",
            "wallet_number",
            "created_at",
            "paid_at",
        ]

    def get_student_name(self, obj):
        return display_name(obj.invoice.student)


class PayrollSerializer(serializers.ModelSerializer):
    employee = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role__in=[Role.FACULTY, Role.ADMIN])
    )
    employee_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source="employee.username", read_only=True)
    designation = serializers.SerializerMethodField()

    class Meta:
        model = Payroll
        fields = [
            "id",
            "employee",
            "employee_name",
            "employee_id",
            "designation",
            "month",
            "basic",
            "allowances",
            "deductions",
            "net_pay",
            "status",
            "paid_on",
        ]
        read_only_fields = ["net_pay", "paid_on"]

    def get_employee_name(self, obj):
        return display_name(obj.employee)

    def get_designation(self, obj):
        profile = getattr(obj.employee, "employee_profile", None)
        return profile.designation if profile else ""

    def validate_month(self, value):
        return value.replace(day=1)


class BillingSerializer(serializers.Serializer):
    """The form a student fills in before being sent to the payment gateway."""

    channel = serializers.ChoiceField(choices=Payment.Channel.choices)
    first_name = serializers.CharField(max_length=75)
    last_name = serializers.CharField(max_length=75)
    email = serializers.EmailField()
    phone = serializers.RegexField(
        r"^(?:\+?88)?01[3-9]\d{8}$",
        error_messages={"invalid": "Enter a valid Bangladesh mobile number, for example 01712345678."},
    )
    country = serializers.CharField(max_length=60)
    address = serializers.CharField(max_length=255)
    city = serializers.CharField(max_length=80)
    state = serializers.CharField(max_length=80)
    postcode = serializers.CharField(max_length=12, required=False, allow_blank=True)

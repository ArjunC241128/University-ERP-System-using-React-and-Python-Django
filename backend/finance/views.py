import uuid
from datetime import datetime

from django.conf import settings
from django.db import transaction
from django.http import HttpResponseRedirect, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet

from accounts.mixins import SafeDeleteMixin
from accounts.models import Role, User
from accounts.permissions import HasRole
from academics.models import Term
from academics.permissions import ActionPermission

from . import gateways, sslcommerz
from .models import FeeInvoice, Payment, Payroll
from .serializers import BillingSerializer, FeeInvoiceSerializer, PayrollSerializer, PaymentSerializer


class InvoicePermission(ActionPermission):
    student_actions = ("list", "retrieve", "pay", "gateway")


class PayrollPermission(ActionPermission):
    faculty_actions = ("list", "retrieve")


class IsAdminOrStudent(HasRole):
    allowed_roles = (Role.ADMIN, Role.STUDENT)


class FeeInvoiceViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Fee invoices.

    Students: GET their own invoices · POST /invoices/{id}/pay/ to start an SSLCommerz payment
    Admin:    GET/POST/PUT/PATCH/DELETE, POST /invoices/{id}/record-payment/ (cash or bank),
              POST /invoices/bulk-create/ (one invoice per student)
    """

    serializer_class = FeeInvoiceSerializer
    permission_classes = [InvoicePermission]
    search_fields = ["title", "student__username", "student__first_name", "student__last_name"]
    ordering_fields = ["due_date", "amount", "created_at"]

    def get_queryset(self):
        qs = FeeInvoice.objects.select_related("student", "term")
        user = self.request.user
        if user.role == Role.STUDENT:
            qs = qs.filter(student=user)
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("term"):
            qs = qs.filter(term_id=p["term"])
        if p.get("student") and user.role != Role.STUDENT:
            qs = qs.filter(student_id=p["student"])
        if p.get("overdue") == "1":
            qs = qs.filter(status=FeeInvoice.Status.UNPAID, due_date__lt=timezone.localdate())
        return qs

    def perform_destroy(self, instance):
        if instance.payments.filter(status=Payment.Status.SUCCESS).exists():
            raise ValidationError("An invoice with a successful payment cannot be deleted.")
        instance.delete()

    # ------------------------------------------------------ online payment
    @action(detail=False, methods=["get"])
    def gateway(self, request):
        """GET /api/invoices/gateway/ -> which provider is active and whether it is ready."""
        return Response(gateways.info())

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        """
        POST /api/invoices/{id}/pay/  with the billing form
          {channel, first_name, last_name, email, phone, country, address, city, state, postcode?}
        -> {"gateway_url": "...", "tran_id": "..."}   (the browser is then sent to gateway_url)
        The submitted details are stored on the Payment so the admin can see who paid.
        """
        invoice = self.get_object()
        if invoice.status != FeeInvoice.Status.UNPAID:
            raise ValidationError("This invoice is not payable.")
        form = BillingSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        b = form.validated_data
        if not gateways.is_configured():
            return Response({"detail": gateways.not_configured_message()}, status=503)

        provider = gateways.provider()
        # A new attempt replaces any abandoned one for the same invoice.
        invoice.payments.filter(status=Payment.Status.PENDING).update(status=Payment.Status.CANCELLED)
        payment = Payment.objects.create(
            invoice=invoice,
            amount=invoice.amount,
            method=Payment.Method.SSLCOMMERZ if provider == "sslcommerz" else Payment.Method.ONLINE,
            provider=provider,
            channel=b["channel"],
            payer_name=f"{b['first_name']} {b['last_name']}".strip(),
            payer_email=b["email"],
            payer_phone=b["phone"],
            address=b["address"],
            city=b["city"],
            state=b["state"],
            postcode=b.get("postcode", ""),
            country=b["country"],
            tran_id=gateways.new_tran_id(invoice),
        )
        try:
            url = gateways.init(payment)
        except gateways.GatewayError as exc:
            payment.status = Payment.Status.FAILED
            payment.save(update_fields=["status"])
            return Response({"detail": str(exc)}, status=502)
        return Response({"gateway_url": url, "tran_id": payment.tran_id})

    # ------------------------------------------------------- admin actions
    @action(detail=True, methods=["post"], url_path="record-payment")
    def record_payment(self, request, pk=None):
        """POST /api/invoices/{id}/record-payment/  {"method": "cash" | "bank"}"""
        invoice = self.get_object()
        method = request.data.get("method", Payment.Method.CASH)
        if method not in (Payment.Method.CASH, Payment.Method.BANK):
            raise ValidationError({"method": "Use cash or bank."})
        if invoice.status != FeeInvoice.Status.UNPAID:
            raise ValidationError("Only unpaid invoices can be paid.")
        now = timezone.now()
        with transaction.atomic():
            Payment.objects.create(
                invoice=invoice,
                amount=invoice.amount,
                method=method,
                status=Payment.Status.SUCCESS,
                tran_id=f"MAN-{uuid.uuid4().hex[:14].upper()}",
                paid_at=now,
            )
            invoice.status = FeeInvoice.Status.PAID
            invoice.paid_at = now
            invoice.save(update_fields=["status", "paid_at"])
        return Response(self.get_serializer(invoice).data)

    @action(detail=False, methods=["post"], url_path="bulk-create")
    def bulk_create(self, request):
        """
        POST /api/invoices/bulk-create/
        {"title", "amount", "due_date", "term"?, "department"?, "semester"?}
        Creates one invoice for every active student that matches (skips duplicates).
        """
        data = request.data
        title = (data.get("title") or "").strip()
        if not title:
            raise ValidationError({"title": "Enter an invoice title."})
        try:
            amount = float(data.get("amount"))
            due = datetime.strptime(data.get("due_date", ""), "%Y-%m-%d").date()
        except (TypeError, ValueError):
            raise ValidationError({"amount": "Enter a valid amount and due date."})
        if amount <= 0:
            raise ValidationError({"amount": "The amount must be greater than zero."})
        term = Term.objects.filter(pk=data["term"]).first() if data.get("term") else None

        students = User.objects.filter(role=Role.STUDENT, is_active=True)
        if data.get("department"):
            students = students.filter(department_id=data["department"])
        if data.get("semester"):
            students = students.filter(student_profile__current_semester=data["semester"])

        existing = set(
            FeeInvoice.objects.filter(title=title, term=term).values_list("student_id", flat=True)
        )
        new = [
            FeeInvoice(student=s, term=term, title=title, amount=amount, due_date=due)
            for s in students
            if s.pk not in existing
        ]
        FeeInvoice.objects.bulk_create(new)
        return Response({"created": len(new), "skipped": students.count() - len(new)}, status=201)


class PaymentViewSet(ReadOnlyModelViewSet):
    """GET /api/payments/ — payment history (students see their own; admins see all)."""

    serializer_class = PaymentSerializer
    permission_classes = [IsAdminOrStudent]
    search_fields = ["tran_id", "invoice__title", "invoice__student__username", "payer_name", "payer_phone", "payer_email"]
    ordering_fields = ["created_at", "amount"]

    def get_queryset(self):
        qs = Payment.objects.select_related("invoice", "invoice__student")
        user = self.request.user
        if user.role == Role.STUDENT:
            qs = qs.filter(invoice__student=user)
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("method"):
            qs = qs.filter(method=p["method"])
        if p.get("channel"):
            qs = qs.filter(channel=p["channel"])
        return qs


# ------------------------------------------------------------------ Payroll
def _parse_month(value):
    try:
        return datetime.strptime(str(value)[:7], "%Y-%m").date()
    except ValueError:
        raise ValidationError({"month": "Use the format YYYY-MM, for example 2026-12."})


class PayrollViewSet(SafeDeleteMixin, ModelViewSet):
    """
    Payroll.

    Admin:   GET/POST/PUT/PATCH/DELETE, POST /payroll/generate/ {"month": "2026-12"},
             POST /payroll/mark-paid/ {"month": "2026-12"}
    Faculty: GET their own payslips
    """

    serializer_class = PayrollSerializer
    permission_classes = [PayrollPermission]
    search_fields = ["employee__username", "employee__first_name", "employee__last_name"]
    ordering_fields = ["month", "net_pay"]

    def get_queryset(self):
        qs = Payroll.objects.select_related("employee", "employee__employee_profile")
        if self.request.user.role == Role.FACULTY:
            qs = qs.filter(employee=self.request.user)
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("month"):
            qs = qs.filter(month=_parse_month(p["month"]))
        return qs

    @action(detail=False, methods=["post"])
    def generate(self, request):
        """Create a draft payslip for every active employee, using their saved salary details."""
        month = _parse_month(request.data.get("month"))
        created = skipped = 0
        employees = User.objects.filter(
            role__in=[Role.FACULTY, Role.ADMIN], is_active=True, employee_profile__base_salary__gt=0
        ).select_related("employee_profile")
        for user in employees:
            profile = user.employee_profile
            _, was_created = Payroll.objects.get_or_create(
                employee=user,
                month=month,
                defaults={
                    "basic": profile.base_salary,
                    "allowances": profile.allowances,
                    "deductions": profile.deductions,
                },
            )
            created += was_created
            skipped += not was_created
        return Response({"created": created, "skipped": skipped}, status=201)

    @action(detail=False, methods=["post"], url_path="mark-paid")
    def mark_paid(self, request):
        month = _parse_month(request.data.get("month"))
        count = 0
        for row in Payroll.objects.filter(month=month, status=Payroll.Status.DRAFT):
            row.status = Payroll.Status.PAID
            row.save()
            count += 1
        return Response({"updated": count})


# --------------------------------------------- SSLCommerz browser callbacks
def _back_to_app(outcome, tran_id):
    return HttpResponseRedirect(
        f"{settings.FRONTEND_URL.rstrip('/')}/student/fees?payment={outcome}&tran_id={tran_id}"
    )


def _payload(request):
    return request.POST if request.method == "POST" else request.GET


@csrf_exempt
def sslcommerz_success(request):
    data = _payload(request)
    tran_id, val_id = data.get("tran_id", ""), data.get("val_id", "")
    payment = Payment.objects.filter(tran_id=tran_id).select_related("invoice").first()
    if not payment or not val_id:
        return _back_to_app("failed", tran_id)
    try:
        ok = sslcommerz.settle(payment, val_id)
    except sslcommerz.GatewayError:
        ok = False
    return _back_to_app("success" if ok else "failed", tran_id)


def _close_pending(request, status, outcome):
    tran_id = _payload(request).get("tran_id", "")
    Payment.objects.filter(tran_id=tran_id, status=Payment.Status.PENDING).update(status=status)
    return _back_to_app(outcome, tran_id)


@csrf_exempt
def sslcommerz_fail(request):
    return _close_pending(request, Payment.Status.FAILED, "failed")


@csrf_exempt
def sslcommerz_cancel(request):
    return _close_pending(request, Payment.Status.CANCELLED, "cancelled")


@csrf_exempt
def sslcommerz_ipn(request):
    """Server-to-server notification. Needs a public BACKEND_URL, so it is optional on localhost."""
    if request.method != "POST":
        return JsonResponse({"status": "ignored"}, status=405)
    data = request.POST
    payment = Payment.objects.filter(tran_id=data.get("tran_id", "")).select_related("invoice").first()
    if not payment or not data.get("val_id"):
        return JsonResponse({"status": "ignored"})
    try:
        ok = sslcommerz.settle(payment, data["val_id"])
    except sslcommerz.GatewayError:
        return JsonResponse({"status": "gateway_error"}, status=502)
    return JsonResponse({"status": "ok" if ok else "invalid"})


# ------------------------------------------------------------- aamarPay callbacks
def _aamarpay_tran_id(request):
    data = _payload(request)
    return data.get("mer_txnid") or data.get("tran_id") or ""


@csrf_exempt
def aamarpay_success(request):
    tran_id = _aamarpay_tran_id(request)
    payment = Payment.objects.filter(tran_id=tran_id, provider="aamarpay").select_related("invoice").first()
    if not payment:
        return _back_to_app("failed", tran_id)
    try:
        ok = gateways.aamarpay_settle(payment)  # never trust the redirect: ask aamarPay
    except gateways.GatewayError:
        ok = False
    return _back_to_app("success" if ok else "failed", tran_id)


@csrf_exempt
def aamarpay_fail(request):
    tran_id = _aamarpay_tran_id(request)
    Payment.objects.filter(tran_id=tran_id, status=Payment.Status.PENDING).update(status=Payment.Status.FAILED)
    return _back_to_app("failed", tran_id)


@csrf_exempt
def aamarpay_cancel(request):
    tran_id = _aamarpay_tran_id(request)
    Payment.objects.filter(tran_id=tran_id, status=Payment.Status.PENDING).update(status=Payment.Status.CANCELLED)
    return _back_to_app("cancelled", tran_id)

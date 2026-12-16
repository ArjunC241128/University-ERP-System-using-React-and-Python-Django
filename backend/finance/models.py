from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from academics.models import Term


class FeeInvoice(models.Model):
    class Status(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PAID = "paid", "Paid"
        CANCELLED = "cancelled", "Cancelled"

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="invoices"
    )
    term = models.ForeignKey(Term, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    title = models.CharField(max_length=160)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    due_date = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNPAID)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    @property
    def invoice_no(self):
        return f"INV-{self.pk:06d}" if self.pk else ""

    @property
    def is_overdue(self):
        return self.status == self.Status.UNPAID and self.due_date < timezone.localdate()

    def __str__(self):
        return f"{self.invoice_no} {self.student.username} {self.amount}"


class Payment(models.Model):
    class Method(models.TextChoices):
        SSLCOMMERZ = "sslcommerz", "SSLCommerz (online)"
        ONLINE = "online", "Online payment"
        CASH = "cash", "Cash"
        BANK = "bank", "Bank deposit"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCESS = "success", "Success"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    class Channel(models.TextChoices):
        BKASH = "bkash", "bKash"
        NAGAD = "nagad", "Nagad"
        ROCKET = "rocket", "Rocket"
        CARD = "card", "Card / net banking"

    invoice = models.ForeignKey(FeeInvoice, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    method = models.CharField(max_length=12, choices=Method.choices, default=Method.SSLCOMMERZ)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    tran_id = models.CharField(max_length=64, unique=True)
    val_id = models.CharField(max_length=80, blank=True)
    bank_tran_id = models.CharField(max_length=80, blank=True)
    card_type = models.CharField(max_length=80, blank=True)
    gateway_payload = models.JSONField(default=dict, blank=True)
    # What the student chose and the billing details they submitted (shown to admins).
    provider = models.CharField(max_length=20, blank=True)
    channel = models.CharField(max_length=10, choices=Channel.choices, blank=True)
    payer_name = models.CharField(max_length=150, blank=True)
    payer_email = models.EmailField(blank=True)
    payer_phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    postcode = models.CharField(max_length=12, blank=True)
    country = models.CharField(max_length=60, blank=True)
    wallet_number = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.tran_id} {self.status}"


class Payroll(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PAID = "paid", "Paid"

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payslips"
    )
    month = models.DateField(help_text="First day of the salary month")
    basic = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    allowances = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    net_pay = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    paid_on = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["-month", "employee__username"]
        constraints = [
            models.UniqueConstraint(fields=["employee", "month"], name="unique_payroll_month")
        ]

    def save(self, *args, **kwargs):
        self.month = self.month.replace(day=1)
        self.net_pay = Decimal(self.basic) + Decimal(self.allowances) - Decimal(self.deductions)
        if self.status == self.Status.PAID and not self.paid_on:
            self.paid_on = timezone.localdate()
        if self.status == self.Status.DRAFT:
            self.paid_on = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee.username} {self.month:%Y-%m} {self.net_pay}"

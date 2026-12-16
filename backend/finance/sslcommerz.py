"""
SSLCommerz payment gateway (https://developer.sslcommerz.com/doc/v4/).

Flow
  1. Student clicks "Pay online"      -> init_session()  returns a hosted payment page URL
  2. Student pays on SSLCommerz       -> browser is sent to our success / fail / cancel URL
  3. We NEVER trust that redirect     -> settle() asks SSLCommerz to validate the transaction
  4. Only a validated payment marks the invoice as paid
"""
import uuid
from decimal import Decimal

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import FeeInvoice, Payment


class GatewayError(Exception):
    """The gateway could not be reached or refused the request."""


def _cfg():
    return settings.SSLCOMMERZ


def is_configured():
    cfg = _cfg()
    return bool(cfg["STORE_ID"] and cfg["STORE_PASSWORD"])


def _base_url():
    return "https://sandbox.sslcommerz.com" if _cfg()["SANDBOX"] else "https://securepay.sslcommerz.com"


def new_tran_id(invoice):
    return f"IIUC{invoice.pk}-{uuid.uuid4().hex[:12].upper()}"


def init_session(payment, student):
    """Ask SSLCommerz for a hosted payment page. Returns its URL."""
    cfg = _cfg()
    backend = settings.BACKEND_URL.rstrip("/")
    payload = {
        "store_id": cfg["STORE_ID"],
        "store_passwd": cfg["STORE_PASSWORD"],
        "total_amount": str(payment.amount),
        "currency": "BDT",
        "tran_id": payment.tran_id,
        "success_url": f"{backend}/api/payments/sslcommerz/success/",
        "fail_url": f"{backend}/api/payments/sslcommerz/fail/",
        "cancel_url": f"{backend}/api/payments/sslcommerz/cancel/",
        "ipn_url": f"{backend}/api/payments/sslcommerz/ipn/",
        "cus_name": payment.payer_name or student.get_full_name() or student.username,
        # SSLCommerz requires these customer fields; the billing form fills them in.
        "cus_email": payment.payer_email or student.email or f"{student.username.lower()}@example.com",
        "cus_phone": payment.payer_phone or student.phone or "01700000000",
        "cus_add1": payment.address or "Chattogram",
        "cus_city": payment.city or "Chattogram",
        "cus_postcode": payment.postcode or "4000",
        "cus_country": payment.country or "Bangladesh",
        "shipping_method": "NO",
        "product_name": payment.invoice.title[:100],
        "product_category": "Education",
        "product_profile": "non-physical-goods",
        "value_a": str(payment.invoice_id),
    }
    try:
        response = requests.post(f"{_base_url()}/gwprocess/v4/api.php", data=payload, timeout=20)
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise GatewayError("Could not reach the payment gateway. Please try again.") from exc
    if data.get("status") != "SUCCESS" or not data.get("GatewayPageURL"):
        raise GatewayError(data.get("failedreason") or "The payment gateway refused the request.")
    return data["GatewayPageURL"]


def validate_transaction(val_id):
    cfg = _cfg()
    try:
        response = requests.get(
            f"{_base_url()}/validator/api/validationserverAPI.php",
            params={
                "val_id": val_id,
                "store_id": cfg["STORE_ID"],
                "store_passwd": cfg["STORE_PASSWORD"],
                "format": "json",
            },
            timeout=20,
        )
        response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as exc:
        raise GatewayError("Could not validate the payment with the gateway.") from exc


def settle(payment, val_id):
    """
    Validate a payment with SSLCommerz and, only if it checks out, mark it and its invoice paid.
    Safe to call repeatedly (the success redirect and the IPN both call it).
    """
    if payment.status == Payment.Status.SUCCESS:
        return True

    data = validate_transaction(val_id)
    reported = data.get("currency_amount") or data.get("amount") or "0"
    try:
        amount_ok = Decimal(str(reported)).quantize(Decimal("0.01")) == payment.amount.quantize(Decimal("0.01"))
    except Exception:
        amount_ok = False
    currency_ok = (data.get("currency_type") or data.get("currency") or "BDT") == "BDT"
    valid = (
        data.get("status") in ("VALID", "VALIDATED")
        and data.get("tran_id") == payment.tran_id
        and amount_ok
        and currency_ok
    )

    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(pk=payment.pk)
        if payment.status == Payment.Status.SUCCESS:
            return True
        payment.gateway_payload = data
        payment.val_id = val_id
        if valid:
            now = timezone.now()
            payment.status = Payment.Status.SUCCESS
            payment.paid_at = now
            payment.bank_tran_id = data.get("bank_tran_id", "") or ""
            payment.card_type = data.get("card_type", "") or ""
            payment.save()
            invoice = payment.invoice
            invoice.status = FeeInvoice.Status.PAID
            invoice.paid_at = now
            invoice.save(update_fields=["status", "paid_at"])
        else:
            payment.status = Payment.Status.FAILED
            payment.save()
    return valid

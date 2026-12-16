"""
One place that knows which payment provider is active and how to talk to it.

  PAYMENT_GATEWAY=simulator   built-in TEST checkout, no real money, only while DEBUG=1
  PAYMENT_GATEWAY=aamarpay    aamarPay hosted page: bKash, Nagad, Rocket, cards (needs merchant keys)
  PAYMENT_GATEWAY=sslcommerz  SSLCommerz hosted page (needs merchant keys)

Whatever the provider, the rule is the same: the browser being sent back to us is NOT proof of
payment. A payment is marked paid only after the provider (or the simulator itself) confirms it
server-side with the right transaction id and amount.
"""
import uuid
from decimal import Decimal

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from . import sslcommerz
from .models import FeeInvoice, Payment

GatewayError = sslcommerz.GatewayError

LABELS = {
    "simulator": "Test checkout (no real money)",
    "aamarpay": "aamarPay",
    "sslcommerz": "SSLCommerz",
}


def provider():
    return settings.PAYMENT_GATEWAY


def is_configured():
    p = provider()
    if p == "simulator":
        return bool(settings.DEBUG)
    if p == "aamarpay":
        cfg = settings.AAMARPAY
        return bool(cfg["STORE_ID"] and cfg["SIGNATURE_KEY"])
    if p == "sslcommerz":
        return sslcommerz.is_configured()
    return False


def info():
    p = provider()
    test_mode = p == "simulator" or (p == "aamarpay" and settings.AAMARPAY["SANDBOX"]) or (
        p == "sslcommerz" and settings.SSLCOMMERZ["SANDBOX"]
    )
    return {
        "provider": p,
        "label": LABELS.get(p, p),
        "configured": is_configured(),
        "test_mode": test_mode,
        "channels": [{"value": v, "label": l} for v, l in Payment.Channel.choices],
    }


def not_configured_message():
    p = provider()
    if p == "aamarpay":
        return ("Online payment is not set up yet. The administrator needs to add the aamarPay "
                "store ID and signature key (AAMARPAY_STORE_ID, AAMARPAY_SIGNATURE_KEY).")
    if p == "sslcommerz":
        return ("Online payment is not set up yet. The administrator needs to add the SSLCommerz "
                "store credentials.")
    return "Online payment is not available right now. Please contact the accounts office."


def new_tran_id(invoice):
    return f"IIUC{invoice.pk}-{uuid.uuid4().hex[:12].upper()}"


def _backend():
    return settings.BACKEND_URL.rstrip("/")


# ------------------------------------------------------------------ start a payment
def init(payment):
    """Return the URL the student's browser should be sent to."""
    p = provider()
    if p == "simulator":
        return f"{_backend()}/api/payments/simulator/{payment.tran_id}/"
    if p == "aamarpay":
        return _aamarpay_init(payment)
    if p == "sslcommerz":
        return sslcommerz.init_session(payment, payment.invoice.student)
    raise GatewayError("No payment gateway is selected.")


# ------------------------------------------------------------------ settle a payment
def mark_paid(payment, payload=None, **fields):
    """Idempotent: first call wins, repeats are harmless."""
    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(pk=payment.pk)
        if payment.status == Payment.Status.SUCCESS:
            return True
        now = timezone.now()
        payment.status = Payment.Status.SUCCESS
        payment.paid_at = now
        if payload is not None:
            payment.gateway_payload = payload
        for key, value in fields.items():
            setattr(payment, key, value)
        payment.save()
        invoice = payment.invoice
        invoice.status = FeeInvoice.Status.PAID
        invoice.paid_at = now
        invoice.save(update_fields=["status", "paid_at"])
    return True


def close(payment, status, payload=None):
    """Mark a still-pending attempt failed or cancelled."""
    if payment.status != Payment.Status.PENDING:
        return
    payment.status = status
    if payload is not None:
        payment.gateway_payload = payload
    payment.save(update_fields=["status", "gateway_payload"])


# ------------------------------------------------------------------ aamarPay
def _aamarpay_base():
    return "https://sandbox.aamarpay.com" if settings.AAMARPAY["SANDBOX"] else "https://secure.aamarpay.com"


def _aamarpay_init(payment):
    cfg = settings.AAMARPAY
    back = _backend()
    body = {
        "store_id": cfg["STORE_ID"],
        "signature_key": cfg["SIGNATURE_KEY"],
        "tran_id": payment.tran_id,
        "amount": str(payment.amount),
        "currency": "BDT",
        "desc": payment.invoice.title[:100],
        "cus_name": payment.payer_name,
        "cus_email": payment.payer_email,
        "cus_phone": payment.payer_phone,
        "cus_add1": payment.address,
        "cus_city": payment.city,
        "cus_state": payment.state,
        "cus_postcode": payment.postcode or "4000",
        "cus_country": payment.country,
        "success_url": f"{back}/api/payments/aamarpay/success/",
        "fail_url": f"{back}/api/payments/aamarpay/fail/",
        "cancel_url": f"{back}/api/payments/aamarpay/cancel/",
        "type": "json",
    }
    try:
        response = requests.post(f"{_aamarpay_base()}/jsonpost.php", json=body, timeout=20)
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise GatewayError("Could not reach the payment gateway. Please try again.") from exc
    url = data.get("payment_url") if isinstance(data, dict) else None
    if not url:
        raise GatewayError("The payment gateway refused the request. Please check the store credentials.")
    return url


def aamarpay_settle(payment):
    """Ask aamarPay about this transaction; mark paid only if it reports success for our amount."""
    if payment.status == Payment.Status.SUCCESS:
        return True
    cfg = settings.AAMARPAY
    try:
        response = requests.get(
            f"{_aamarpay_base()}/api/v1/trxcheck/request.php",
            params={
                "request_id": payment.tran_id,
                "store_id": cfg["STORE_ID"],
                "signature_key": cfg["SIGNATURE_KEY"],
                "type": "json",
            },
            timeout=20,
        )
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise GatewayError("Could not confirm the payment with the gateway.") from exc

    try:
        amount_ok = Decimal(str(data.get("amount") or data.get("amount_original") or "0")).quantize(
            Decimal("0.01")
        ) == payment.amount.quantize(Decimal("0.01"))
    except Exception:
        amount_ok = False
    paid = str(data.get("pay_status", "")).lower() == "successful"
    tran_ok = str(data.get("mer_txnid", payment.tran_id)) == payment.tran_id
    if paid and amount_ok and tran_ok:
        return mark_paid(
            payment,
            data,
            bank_tran_id=str(data.get("pg_txnid") or data.get("bank_txn") or ""),
            card_type=str(data.get("payment_type") or data.get("card_type") or ""),
            wallet_number=str(data.get("cus_phone") or "")[:20],
        )
    close(payment, Payment.Status.FAILED, data)
    return False

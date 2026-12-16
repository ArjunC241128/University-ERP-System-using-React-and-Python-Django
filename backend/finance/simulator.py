"""
TEST checkout that looks like a mobile-wallet payment page (bKash / Nagad / Rocket / card).

Only works while DJANGO_DEBUG=1. It lets you try the whole fee-payment flow, billing form,
redirect, confirmation, admin records, without a merchant account. No real money is involved.
Test details: any valid 11-digit mobile number, OTP 123456, PIN 12345.
"""
import re

from django.conf import settings
from django.http import Http404, HttpResponseRedirect
from django.template import Context, Template
from django.utils.crypto import get_random_string
from django.views.decorators.csrf import csrf_exempt

from . import gateways
from .models import Payment

BRAND = {
    "bkash": ("bKash", "#e2136e", "bKash account number"),
    "nagad": ("Nagad", "#f26522", "Nagad account number"),
    "rocket": ("Rocket", "#8c3494", "Rocket account number"),
    "card": ("Card / net banking", "#1d4ed8", "Mobile number on the account"),
}
OTP, PIN = "123456", "12345"

PAGE = Template("""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{{ brand }} test checkout</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,Segoe UI,Arial,sans-serif;background:#f1f5f9;color:#0f172a}
.wrap{max-width:440px;margin:0 auto;padding:24px 16px}
.test{background:#fef3c7;color:#92400e;border-radius:10px;padding:10px 14px;font-size:15px;margin-bottom:16px}
.card{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,.08)}
.head{background:{{ color }};color:#fff;padding:24px}.head h1{margin:0;font-size:26px}.head p{margin:6px 0 0;opacity:.9;font-size:17px}
.body{padding:24px}.row{display:flex;justify-content:space-between;font-size:17px;padding:6px 0;color:#475569}
.row b{color:#0f172a}.amount{font-size:32px;font-weight:800;margin:8px 0 18px}
label{display:block;font-weight:600;margin:16px 0 6px;font-size:16px}
input{width:100%;padding:13px 14px;font-size:18px;border:1px solid #cbd5e1;border-radius:10px}
input:focus{outline:3px solid {{ color }}33;border-color:{{ color }}}
.err{background:#fee2e2;color:#991b1b;border-radius:10px;padding:10px 14px;margin-top:14px;font-size:16px}
.btns{display:flex;gap:12px;margin-top:22px}button{flex:1;padding:14px;font-size:18px;font-weight:700;border-radius:10px;border:0;cursor:pointer}
.ok{background:{{ color }};color:#fff}.no{background:#e2e8f0;color:#0f172a}
.hint{color:#64748b;font-size:15px;margin-top:14px}
</style></head><body><div class="wrap">
<div class="test"><b>TEST MODE.</b> This is a simulator. No real money is charged.</div>
<div class="card"><div class="head"><h1>{{ brand }}</h1><p>Pay IIUC ERP</p></div><div class="body">
<div class="row"><span>Invoice</span><b>{{ invoice }}</b></div>
<div class="row"><span>Paying as</span><b>{{ payer }}</b></div>
<div class="amount">Tk {{ amount }}</div>
<form method="post">
<label for="wallet">{{ wallet_label }}</label>
<input id="wallet" name="wallet" inputmode="numeric" placeholder="01XXXXXXXXX" value="{{ wallet }}" required>
<label for="otp">Verification code (OTP)</label>
<input id="otp" name="otp" inputmode="numeric" placeholder="6 digits" required>
<label for="pin">PIN</label>
<input id="pin" name="pin" type="password" inputmode="numeric" placeholder="5 digits" required>
{% if error %}<div class="err">{{ error }}</div>{% endif %}
<div class="btns"><button class="no" name="action" value="cancel" formnovalidate>Cancel</button>
<button class="ok" name="action" value="confirm">Confirm payment</button></div>
<p class="hint">Test details: any valid mobile number, OTP <b>123456</b>, PIN <b>12345</b>.</p>
</form></div></div></div></body></html>""")


def _back_to_app(outcome, tran_id):
    return HttpResponseRedirect(
        f"{settings.FRONTEND_URL.rstrip('/')}/student/fees?payment={outcome}&tran_id={tran_id}"
    )


@csrf_exempt
def simulator_checkout(request, tran_id):
    if not settings.DEBUG or gateways.provider() != "simulator":
        raise Http404()
    payment = Payment.objects.select_related("invoice").filter(tran_id=tran_id, provider="simulator").first()
    if not payment:
        raise Http404()
    if payment.status != Payment.Status.PENDING:
        outcome = "success" if payment.status == Payment.Status.SUCCESS else "failed"
        return _back_to_app(outcome, tran_id)

    brand, color, wallet_label = BRAND.get(payment.channel, BRAND["card"])
    error = ""
    wallet = payment.payer_phone

    if request.method == "POST":
        if request.POST.get("action") == "cancel":
            gateways.close(payment, Payment.Status.CANCELLED)
            return _back_to_app("cancelled", tran_id)
        wallet = re.sub(r"\D", "", request.POST.get("wallet", ""))
        if not re.fullmatch(r"(?:88)?01[3-9]\d{8}", wallet):
            error = "Enter a valid 11-digit mobile number."
        elif request.POST.get("otp", "").strip() != OTP:
            error = "The verification code is wrong. In test mode use 123456."
        elif request.POST.get("pin", "").strip() != PIN:
            error = "The PIN is wrong. In test mode use 12345."
        else:
            gateways.mark_paid(
                payment,
                {"simulator": True, "channel": payment.channel, "wallet": wallet},
                bank_tran_id="SIM" + get_random_string(9, "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"),
                wallet_number=wallet[-11:],
            )
            return _back_to_app("success", tran_id)

    html = PAGE.render(
        Context(
            {
                "brand": brand,
                "color": color,
                "wallet_label": wallet_label,
                "invoice": payment.invoice.invoice_no,
                "payer": payment.payer_name,
                "amount": f"{payment.amount:,.0f}",
                "wallet": wallet,
                "error": error,
            }
        )
    )
    from django.http import HttpResponse

    return HttpResponse(html)

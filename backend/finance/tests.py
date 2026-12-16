from datetime import date
from decimal import Decimal
from unittest import mock

from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import Department, Role, User

from .models import FeeInvoice, Payment, Payroll

PASSWORD = "Str0ng-Pass!234"
GATEWAY = {"STORE_ID": "teststore", "STORE_PASSWORD": "secret", "SANDBOX": True}
BILLING = {
    "channel": "bkash",
    "first_name": "Arjun",
    "last_name": "Barua",
    "email": "arjun@example.com",
    "phone": "01712345678",
    "country": "Bangladesh",
    "address": "167 College Road",
    "city": "Chattogram",
    "state": "Chattogram",
    "postcode": "4203",
}


def fake_response(payload):
    response = mock.Mock()
    response.json.return_value = payload
    response.raise_for_status.return_value = None
    return response


class FinanceBase(APITestCase):
    def setUp(self):
        cache.clear()  # reset login throttling between tests
        self.dept = Department.objects.create(code="CSE", name="Computer Science & Engineering")
        self.admin = User.objects.create_user("admin1", password=PASSWORD, role=Role.ADMIN)
        self.teacher = User.objects.create_user("F1", password=PASSWORD, role=Role.FACULTY, first_name="Farhana")
        self.s1 = User.objects.create_user("S1", password=PASSWORD, role=Role.STUDENT, department=self.dept, email="s1@example.com")
        self.s2 = User.objects.create_user("S2", password=PASSWORD, role=Role.STUDENT, department=self.dept)
        self.inv1 = FeeInvoice.objects.create(student=self.s1, title="Tuition Fee - Spring 2027", amount=Decimal("45000"), due_date=date(2027, 2, 1))
        self.inv2 = FeeInvoice.objects.create(student=self.s2, title="Tuition Fee - Spring 2027", amount=Decimal("45000"), due_date=date(2027, 2, 1))

    def sign_in(self, username):
        self.client.credentials()
        response = self.client.post(
            "/api/auth/login/",
            {"username": username, "password": PASSWORD, "role": User.objects.get(username=username).role},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


class InvoiceTests(FinanceBase):
    def test_student_sees_only_own_invoices(self):
        self.sign_in("S1")
        data = self.client.get("/api/invoices/").data
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["invoice_no"], f"INV-{self.inv1.pk:06d}")
        self.assertEqual(self.client.get(f"/api/invoices/{self.inv2.pk}/").status_code, 404)
        self.assertEqual(self.client.post("/api/invoices/", {}, format="json").status_code, 403)
        self.assertEqual(self.client.delete(f"/api/invoices/{self.inv1.pk}/").status_code, 403)

    def test_faculty_has_no_access_to_finance(self):
        self.sign_in("F1")
        self.assertEqual(self.client.get("/api/invoices/").status_code, 403)
        self.assertEqual(self.client.get("/api/payments/").status_code, 403)

    def test_admin_crud(self):
        self.sign_in("admin1")
        created = self.client.post("/api/invoices/", {"student": self.s1.pk, "title": "Exam Fee", "amount": "2500", "due_date": "2027-03-01"}, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        iid = created.data["id"]
        self.assertEqual(self.client.patch(f"/api/invoices/{iid}/", {"amount": "3000"}, format="json").data["amount"], "3000.00")
        self.assertEqual(self.client.put(f"/api/invoices/{iid}/", {"student": self.s1.pk, "title": "Exam Fee", "amount": "3200", "due_date": "2027-03-05", "status": "unpaid"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(f"/api/invoices/{iid}/", {"status": "paid"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/invoices/", {"student": self.s1.pk, "title": "x", "amount": "-5", "due_date": "2027-03-01"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(f"/api/invoices/{iid}/").status_code, 204)

    def test_record_cash_payment_and_bulk_create(self):
        self.sign_in("admin1")
        r = self.client.post(f"/api/invoices/{self.inv1.pk}/record-payment/", {"method": "cash"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["status"], "paid")
        self.assertEqual(Payment.objects.get(invoice=self.inv1).status, "success")
        self.assertEqual(self.client.post(f"/api/invoices/{self.inv1.pk}/record-payment/", {"method": "cash"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(f"/api/invoices/{self.inv1.pk}/").status_code, 400)  # has a successful payment

        bulk = self.client.post("/api/invoices/bulk-create/", {"title": "Lab Fee", "amount": 3000, "due_date": "2027-02-15", "department": self.dept.pk}, format="json")
        self.assertEqual(bulk.status_code, 201, bulk.data)
        self.assertEqual(bulk.data["created"], 2)
        again = self.client.post("/api/invoices/bulk-create/", {"title": "Lab Fee", "amount": 3000, "due_date": "2027-02-15", "department": self.dept.pk}, format="json")
        self.assertEqual((again.data["created"], again.data["skipped"]), (0, 2))


@override_settings(SSLCOMMERZ=GATEWAY, PAYMENT_GATEWAY="sslcommerz", FRONTEND_URL="http://front.test", BACKEND_URL="http://back.test")
class SSLCommerzTests(FinanceBase):
    def start_payment(self):
        self.sign_in("S1")
        with mock.patch("finance.sslcommerz.requests.post") as post:
            post.return_value = fake_response({"status": "SUCCESS", "GatewayPageURL": "https://sandbox.sslcommerz.com/gw/abc"})
            response = self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json")
            self.sent = post.call_args
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def validation(self, payment, **override):
        data = {"status": "VALID", "tran_id": payment.tran_id, "amount": "45000.00", "currency_type": "BDT", "bank_tran_id": "BK123", "card_type": "BKASH-BKash"}
        data.update(override)
        return fake_response(data)

    def test_pay_creates_pending_payment_and_returns_gateway_url(self):
        data = self.start_payment()
        self.assertEqual(data["gateway_url"], "https://sandbox.sslcommerz.com/gw/abc")
        payment = Payment.objects.get(tran_id=data["tran_id"])
        self.assertEqual((payment.status, payment.amount, payment.method), ("pending", Decimal("45000"), "sslcommerz"))
        sent = self.sent.kwargs["data"]
        self.assertEqual(sent["total_amount"], "45000.00")
        self.assertEqual(sent["currency"], "BDT")
        self.assertEqual(sent["success_url"], "http://back.test/api/payments/sslcommerz/success/")
        self.assertEqual(sent["store_id"], "teststore")
        self.assertIn("sandbox.sslcommerz.com/gwprocess/v4/api.php", self.sent.args[0])

    def test_success_callback_validates_with_gateway_then_marks_paid(self):
        data = self.start_payment()
        payment = Payment.objects.get(tran_id=data["tran_id"])
        self.client.credentials()
        with mock.patch("finance.sslcommerz.requests.get") as get:
            get.return_value = self.validation(payment)
            response = self.client.post("/api/payments/sslcommerz/success/", {"tran_id": payment.tran_id, "val_id": "VAL1", "status": "VALID"})
            self.assertEqual(get.call_args.kwargs["params"]["val_id"], "VAL1")
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], f"http://front.test/student/fees?payment=success&tran_id={payment.tran_id}")
        payment.refresh_from_db()
        self.inv1.refresh_from_db()
        self.assertEqual((payment.status, payment.bank_tran_id, self.inv1.status), ("success", "BK123", "paid"))

    def test_a_tampered_amount_or_unvalidated_payment_is_not_accepted(self):
        data = self.start_payment()
        payment = Payment.objects.get(tran_id=data["tran_id"])
        with mock.patch("finance.sslcommerz.requests.get") as get:
            get.return_value = self.validation(payment, amount="1.00")
            response = self.client.post("/api/payments/sslcommerz/success/", {"tran_id": payment.tran_id, "val_id": "VAL1", "status": "VALID"})
        self.assertIn("payment=failed", response["Location"])
        self.inv1.refresh_from_db()
        self.assertEqual(self.inv1.status, "unpaid")
        # the redirect alone, without a val_id, never marks anything paid
        again = self.client.post("/api/payments/sslcommerz/success/", {"tran_id": payment.tran_id, "status": "VALID"})
        self.assertIn("payment=failed", again["Location"])

    def test_gateway_status_not_valid_is_rejected(self):
        data = self.start_payment()
        payment = Payment.objects.get(tran_id=data["tran_id"])
        with mock.patch("finance.sslcommerz.requests.get") as get:
            get.return_value = self.validation(payment, status="FAILED")
            response = self.client.post("/api/payments/sslcommerz/success/", {"tran_id": payment.tran_id, "val_id": "V"})
        self.assertIn("payment=failed", response["Location"])

    def test_fail_and_cancel_callbacks_close_the_payment(self):
        data = self.start_payment()
        r = self.client.post("/api/payments/sslcommerz/cancel/", {"tran_id": data["tran_id"]})
        self.assertIn("payment=cancelled", r["Location"])
        self.assertEqual(Payment.objects.get(tran_id=data["tran_id"]).status, "cancelled")
        self.inv1.refresh_from_db()
        self.assertEqual(self.inv1.status, "unpaid")

    def test_ipn_is_idempotent(self):
        data = self.start_payment()
        payment = Payment.objects.get(tran_id=data["tran_id"])
        with mock.patch("finance.sslcommerz.requests.get") as get:
            get.return_value = self.validation(payment)
            first = self.client.post("/api/payments/sslcommerz/ipn/", {"tran_id": payment.tran_id, "val_id": "V"})
            second = self.client.post("/api/payments/sslcommerz/ipn/", {"tran_id": payment.tran_id, "val_id": "V"})
        self.assertEqual((first.json()["status"], second.json()["status"]), ("ok", "ok"))
        self.assertEqual(Payment.objects.filter(invoice=self.inv1, status="success").count(), 1)

    def test_cannot_pay_someone_elses_invoice_or_a_paid_one(self):
        self.sign_in("S1")
        self.assertEqual(self.client.post(f"/api/invoices/{self.inv2.pk}/pay/", BILLING, format="json").status_code, 404)
        self.inv1.status = "paid"
        self.inv1.save()
        self.assertEqual(self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json").status_code, 400)

    def test_gateway_outage_returns_502_and_marks_attempt_failed(self):
        import requests as rq

        self.sign_in("S1")
        with mock.patch("finance.sslcommerz.requests.post", side_effect=rq.ConnectionError()):
            response = self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json")
        self.assertEqual(response.status_code, 502)
        self.assertEqual(Payment.objects.get().status, "failed")

    @override_settings(SSLCOMMERZ={"STORE_ID": "", "STORE_PASSWORD": "", "SANDBOX": True})
    def test_not_configured_gives_a_clear_503(self):
        self.sign_in("S1")
        response = self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertIn("SSLCommerz", response.data["detail"])

    def test_payment_history_is_scoped(self):
        data = self.start_payment()
        Payment.objects.create(invoice=self.inv2, amount=1, tran_id="OTHER-1")
        self.assertEqual(self.client.get("/api/payments/").data["count"], 1)
        self.sign_in("admin1")
        self.assertEqual(self.client.get("/api/payments/").data["count"], 2)
        self.assertEqual(self.client.delete(f"/api/payments/{Payment.objects.first().pk}/").status_code, 405)


class PayrollTests(FinanceBase):
    def setUp(self):
        super().setUp()
        p = self.teacher.employee_profile
        p.designation, p.base_salary, p.allowances, p.deductions = "Lecturer", Decimal("50000"), Decimal("15000"), Decimal("4000")
        p.save()
        p = self.admin.employee_profile
        p.base_salary = Decimal("60000")
        p.save()

    def test_generate_crud_and_mark_paid(self):
        self.sign_in("admin1")
        gen = self.client.post("/api/payroll/generate/", {"month": "2026-12"}, format="json")
        self.assertEqual((gen.status_code, gen.data["created"]), (201, 2))
        self.assertEqual(self.client.post("/api/payroll/generate/", {"month": "2026-12"}, format="json").data["created"], 0)
        row = Payroll.objects.get(employee=self.teacher)
        self.assertEqual(row.net_pay, Decimal("61000"))
        self.assertEqual(self.client.post("/api/payroll/generate/", {"month": "Dec"}, format="json").status_code, 400)

        self.assertEqual(self.client.patch(f"/api/payroll/{row.pk}/", {"deductions": "6000"}, format="json").data["net_pay"], "59000.00")
        put = self.client.put(f"/api/payroll/{row.pk}/", {"employee": self.teacher.pk, "month": "2026-12-15", "basic": "50000", "allowances": "15000", "deductions": "4000", "status": "draft"}, format="json")
        self.assertEqual(put.status_code, 200, put.data)
        self.assertEqual(put.data["month"], "2026-12-01")
        self.assertEqual(self.client.post("/api/payroll/mark-paid/", {"month": "2026-12"}, format="json").data["updated"], 2)
        row.refresh_from_db()
        self.assertEqual((row.status, row.paid_on is not None), ("paid", True))
        self.assertEqual(self.client.delete(f"/api/payroll/{row.pk}/").status_code, 204)

    def test_faculty_reads_only_own_payslips(self):
        Payroll.objects.create(employee=self.teacher, month=date(2026, 12, 1), basic=50000)
        Payroll.objects.create(employee=self.admin, month=date(2026, 12, 1), basic=60000)
        self.sign_in("F1")
        self.assertEqual(self.client.get("/api/payroll/").data["count"], 1)
        self.assertEqual(self.client.post("/api/payroll/generate/", {"month": "2027-01"}, format="json").status_code, 403)
        self.sign_in("S1")
        self.assertEqual(self.client.get("/api/payroll/").status_code, 403)


@override_settings(PAYMENT_GATEWAY="simulator", DEBUG=True, FRONTEND_URL="http://front.test", BACKEND_URL="http://back.test")
class SimulatorFlowTests(FinanceBase):
    """The offline TEST checkout: billing form -> checkout page -> paid, and everything stored."""

    def pay(self, **override):
        self.sign_in("S1")
        return self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", {**BILLING, **override}, format="json")

    def test_billing_form_is_validated(self):
        self.sign_in("S1")
        self.assertEqual(self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", {}, format="json").status_code, 400)
        bad = self.pay(phone="12345")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("phone", bad.data)
        self.assertEqual(self.pay(channel="paypal").status_code, 400)
        self.assertEqual(Payment.objects.count(), 0)

    def test_full_flow_stores_billing_details_and_marks_paid(self):
        response = self.pay(channel="nagad")
        self.assertEqual(response.status_code, 200, response.data)
        payment = Payment.objects.get()
        self.assertEqual(response.data["gateway_url"], f"http://back.test/api/payments/simulator/{payment.tran_id}/")
        self.assertEqual((payment.provider, payment.channel, payment.status), ("simulator", "nagad", "pending"))
        self.assertEqual((payment.payer_name, payment.payer_phone, payment.city), ("Arjun Barua", "01712345678", "Chattogram"))

        page = self.client.get(f"/api/payments/simulator/{payment.tran_id}/")
        self.assertContains(page, "Nagad")
        wrong = self.client.post(f"/api/payments/simulator/{payment.tran_id}/", {"action": "confirm", "wallet": "01712345678", "otp": "000000", "pin": "12345"})
        self.assertContains(wrong, "verification code is wrong")
        payment.refresh_from_db()
        self.assertEqual(payment.status, "pending")

        ok = self.client.post(f"/api/payments/simulator/{payment.tran_id}/", {"action": "confirm", "wallet": "01712345678", "otp": "123456", "pin": "12345"})
        self.assertEqual(ok.status_code, 302)
        self.assertIn("payment=success", ok["Location"])
        payment.refresh_from_db()
        self.inv1.refresh_from_db()
        self.assertEqual((payment.status, self.inv1.status), ("success", "paid"))
        self.assertTrue(payment.bank_tran_id.startswith("SIM"))

        self.sign_in("admin1")
        row = self.client.get("/api/payments/").data["results"][0]
        self.assertEqual((row["channel_label"], row["payer_name"], row["address"], row["country"]), ("Nagad", "Arjun Barua", "167 College Road", "Bangladesh"))
        self.assertEqual(self.client.get("/api/payments/?channel=nagad").data["count"], 1)
        self.assertEqual(self.client.get("/api/payments/?channel=bkash").data["count"], 0)

    def test_cancel_and_retry(self):
        self.pay()
        first = Payment.objects.get()
        cancelled = self.client.post(f"/api/payments/simulator/{first.tran_id}/", {"action": "cancel"})
        self.assertIn("payment=cancelled", cancelled["Location"])
        self.assertEqual(Payment.objects.get().status, "cancelled")
        self.pay()
        self.pay()
        self.assertEqual(Payment.objects.filter(status="pending").count(), 1)

    @override_settings(DEBUG=False)
    def test_simulator_is_off_outside_debug(self):
        self.assertEqual(self.pay().status_code, 503)

    def test_gateway_info_for_students(self):
        self.sign_in("S1")
        data = self.client.get("/api/invoices/gateway/").data
        self.assertEqual((data["provider"], data["configured"], data["test_mode"]), ("simulator", True, True))
        self.assertEqual([c["value"] for c in data["channels"]], ["bkash", "nagad", "rocket", "card"])


@override_settings(PAYMENT_GATEWAY="aamarpay", AAMARPAY={"STORE_ID": "s", "SIGNATURE_KEY": "k", "SANDBOX": True},
                   FRONTEND_URL="http://front.test", BACKEND_URL="http://back.test")
class AamarPayTests(FinanceBase):
    def start(self):
        self.sign_in("S1")
        with mock.patch("finance.gateways.requests.post") as post:
            post.return_value = fake_response({"result": "true", "payment_url": "https://sandbox.aamarpay.com/paynow.php?track=1"})
            response = self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json")
            self.sent = post.call_args
        return response

    def test_init_sends_billing_details(self):
        response = self.start()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["gateway_url"], "https://sandbox.aamarpay.com/paynow.php?track=1")
        body = self.sent.kwargs["json"]
        self.assertEqual((body["cus_name"], body["cus_phone"], body["amount"], body["currency"]), ("Arjun Barua", "01712345678", "45000.00", "BDT"))
        self.assertTrue(self.sent.args[0].endswith("/jsonpost.php"))

    def test_success_redirect_is_verified_with_the_gateway(self):
        self.start()
        payment = Payment.objects.get()
        with mock.patch("finance.gateways.requests.get") as get:
            get.return_value = fake_response({"pay_status": "Successful", "mer_txnid": payment.tran_id, "amount": "45000.00", "pg_txnid": "PG1", "payment_type": "bKash"})
            result = self.client.post("/api/payments/aamarpay/success/", {"mer_txnid": payment.tran_id, "pay_status": "Successful"})
        self.assertIn("payment=success", result["Location"])
        payment.refresh_from_db()
        self.assertEqual((payment.status, payment.bank_tran_id), ("success", "PG1"))

    def test_forged_success_redirect_without_gateway_confirmation_is_rejected(self):
        self.start()
        payment = Payment.objects.get()
        for reply in ({"pay_status": "Failed", "amount": "45000.00"}, {"pay_status": "Successful", "amount": "1.00"}):
            with mock.patch("finance.gateways.requests.get") as get:
                get.return_value = fake_response(reply)
                result = self.client.post("/api/payments/aamarpay/success/", {"mer_txnid": payment.tran_id, "pay_status": "Successful"})
            self.assertIn("payment=failed", result["Location"])
        self.inv1.refresh_from_db()
        self.assertEqual(self.inv1.status, "unpaid")

    @override_settings(AAMARPAY={"STORE_ID": "", "SIGNATURE_KEY": "", "SANDBOX": True})
    def test_missing_keys_give_clear_503(self):
        self.sign_in("S1")
        response = self.client.post(f"/api/invoices/{self.inv1.pk}/pay/", BILLING, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertIn("aamarPay", response.data["detail"])

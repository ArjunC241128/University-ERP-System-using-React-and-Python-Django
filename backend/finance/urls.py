from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import simulator, views

router = DefaultRouter()
router.register("invoices", views.FeeInvoiceViewSet, basename="invoice")
router.register("payments", views.PaymentViewSet, basename="payment")
router.register("payroll", views.PayrollViewSet, basename="payroll")

urlpatterns = [
    path("payments/aamarpay/success/", views.aamarpay_success, name="aamarpay-success"),
    path("payments/aamarpay/fail/", views.aamarpay_fail, name="aamarpay-fail"),
    path("payments/aamarpay/cancel/", views.aamarpay_cancel, name="aamarpay-cancel"),
    path("payments/simulator/<str:tran_id>/", simulator.simulator_checkout, name="payment-simulator"),
    path("payments/sslcommerz/success/", views.sslcommerz_success, name="sslcommerz-success"),
    path("payments/sslcommerz/fail/", views.sslcommerz_fail, name="sslcommerz-fail"),
    path("payments/sslcommerz/cancel/", views.sslcommerz_cancel, name="sslcommerz-cancel"),
    path("payments/sslcommerz/ipn/", views.sslcommerz_ipn, name="sslcommerz-ipn"),
    path("", include(router.urls)),
]

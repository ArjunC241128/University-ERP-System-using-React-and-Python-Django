from django.contrib import admin

from .models import FeeInvoice, Payment, Payroll

for model in (FeeInvoice, Payment, Payroll):
    admin.site.register(model)

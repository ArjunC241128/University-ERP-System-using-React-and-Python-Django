"""
GET /api/dashboard/ — one endpoint, three shapes. The role of the caller decides which
numbers and chart series come back, so every dashboard loads with a single request.
"""
from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.grading import GRADE_ORDER
from academics.models import Course, CourseOffering, Enrollment, Exam, Result, Term
from academics.services import cgpa_for, credits_earned, term_gpas
from accounts.models import Department, Role, User
from finance.models import FeeInvoice, Payment, Payroll


def num(value):
    return float(value or 0)


def current_term():
    return Term.objects.filter(is_current=True).first() or Term.objects.order_by("-start_date").first()


def grade_distribution(results):
    counts = dict(
        results.filter(is_published=True, marks__isnull=False)
        .values_list("grade")
        .annotate(n=Count("id"))
        .values_list("grade", "n")
    )
    return [{"grade": g, "count": counts[g]} for g in GRADE_ORDER if counts.get(g)]


def exam_rows(qs, limit=5):
    return [
        {
            "id": e.pk,
            "course_code": e.offering.course.code,
            "course_title": e.offering.course.title,
            "exam_type": e.get_exam_type_display(),
            "date": e.date,
            "start_time": e.start_time.strftime("%H:%M"),
            "room": e.room,
        }
        for e in qs.select_related("offering__course")[:limit]
    ]


def payment_rows(qs, limit=6):
    return [
        {
            "id": p.pk,
            "student_name": p.invoice.student.get_full_name() or p.invoice.student.username,
            "title": p.invoice.title,
            "amount": num(p.amount),
            "method": p.get_method_display(),
            "paid_at": p.paid_at,
        }
        for p in qs.filter(status=Payment.Status.SUCCESS)
        .select_related("invoice__student")
        .order_by("-paid_at")[:limit]
    ]


def student_dashboard(user):
    term = current_term()
    invoices = FeeInvoice.objects.filter(student=user).exclude(status=FeeInvoice.Status.CANCELLED)
    paid = invoices.filter(status=FeeInvoice.Status.PAID).aggregate(t=Sum("amount"))["t"]
    due = invoices.filter(status=FeeInvoice.Status.UNPAID).aggregate(t=Sum("amount"))["t"]
    cgpa = cgpa_for(user)
    my_exams = Exam.objects.filter(
        offering__enrollments__student=user,
        offering__enrollments__status=Enrollment.Status.REGISTERED,
        date__gte=timezone.localdate(),
    ).distinct()
    return {
        "role": "student",
        "term": term.name if term else "",
        "cards": {
            "cgpa": num(cgpa) if cgpa is not None else None,
            "credits_earned": num(credits_earned(user)),
            "current_courses": Enrollment.objects.filter(
                student=user, status=Enrollment.Status.REGISTERED, offering__term=term
            ).count()
            if term
            else 0,
            "due_amount": num(due),
        },
        "gpa_trend": term_gpas(user),
        "grade_distribution": grade_distribution(Result.objects.filter(enrollment__student=user)),
        "fees": {"paid": num(paid), "due": num(due)},
        "upcoming_exams": exam_rows(my_exams),
    }


def faculty_dashboard(user):
    term = current_term()
    offerings = CourseOffering.objects.filter(faculty=user, term=term) if term else CourseOffering.objects.none()
    offerings = offerings.select_related("course").annotate(
        students=Count("enrollments", filter=Q(enrollments__status=Enrollment.Status.REGISTERED))
    )
    mine = Result.objects.filter(enrollment__offering__faculty=user, enrollment__status=Enrollment.Status.REGISTERED)
    latest = Payroll.objects.filter(employee=user).order_by("-month").first()
    return {
        "role": "faculty",
        "term": term.name if term else "",
        "cards": {
            "sections": offerings.count(),
            "students": sum(o.students for o in offerings),
            "upcoming_exams": Exam.objects.filter(
                offering__faculty=user, date__gte=timezone.localdate()
            ).count(),
            "pending_results": mine.filter(
                enrollment__offering__in=offerings, marks__isnull=True
            ).count(),
        },
        "enrollment_by_course": [
            {"course": f"{o.course.code}-{o.section}", "students": o.students, "capacity": o.capacity}
            for o in offerings
        ],
        "grade_distribution": grade_distribution(mine),
        "upcoming_exams": exam_rows(
            Exam.objects.filter(offering__faculty=user, date__gte=timezone.localdate())
        ),
        "latest_payslip": {
            "month": latest.month,
            "net_pay": num(latest.net_pay),
            "status": latest.status,
        }
        if latest
        else None,
    }


def admin_dashboard(user):
    today = timezone.localdate()
    active = User.objects.filter(is_active=True)
    month_start = today.replace(day=1)
    paid_payments = Payment.objects.filter(status=Payment.Status.SUCCESS)

    # Fees collected per day, last 7 days (days with no payments show as zero)
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]
    by_day = {
        row["paid_at__date"]: row["t"]
        for row in paid_payments.filter(paid_at__date__gte=days[0])
        .values("paid_at__date")
        .annotate(t=Sum("amount"))
    }
    fee_7d = [{"date": d.strftime("%a %d"), "amount": num(by_day.get(d))} for d in days]

    fee_status = []
    for label, status in (("Paid", FeeInvoice.Status.PAID), ("Unpaid", FeeInvoice.Status.UNPAID)):
        total = FeeInvoice.objects.filter(status=status).aggregate(t=Sum("amount"))["t"]
        fee_status.append({"name": label, "value": num(total)})

    months = []
    cursor = month_start
    for _ in range(6):
        months.append(cursor)
        cursor = (cursor - timedelta(days=1)).replace(day=1)
    months.reverse()
    payroll_totals = {
        r["month"]: r["t"]
        for r in Payroll.objects.filter(month__gte=months[0]).values("month").annotate(t=Sum("net_pay"))
    }

    terms = list(Term.objects.order_by("-start_date")[:5])[::-1]
    regs = dict(
        Enrollment.objects.filter(offering__term__in=terms, status=Enrollment.Status.REGISTERED)
        .values_list("offering__term__name")
        .annotate(n=Count("id"))
        .values_list("offering__term__name", "n")
    )

    return {
        "role": "admin",
        "cards": {
            "students": active.filter(role=Role.STUDENT).count(),
            "faculty": active.filter(role=Role.FACULTY).count(),
            "courses": Course.objects.count(),
            "outstanding_dues": num(
                FeeInvoice.objects.filter(status=FeeInvoice.Status.UNPAID).aggregate(t=Sum("amount"))["t"]
            ),
            "collected_this_month": num(
                paid_payments.filter(paid_at__date__gte=month_start).aggregate(t=Sum("amount"))["t"]
            ),
            "pending_approvals": User.objects.filter(is_active=False, role=Role.FACULTY).count(),
        },
        "fee_collection_7d": fee_7d,
        "fee_status": fee_status,
        "students_by_department": [
            {"department": d.code, "students": d.n}
            for d in Department.objects.annotate(
                n=Count("members", filter=Q(members__role=Role.STUDENT, members__is_active=True))
            ).order_by("-n")
        ],
        "payroll_by_month": [
            {"month": m.strftime("%b"), "amount": num(payroll_totals.get(m))} for m in months
        ],
        "registrations_by_term": [{"term": t.name, "registrations": regs.get(t.name, 0)} for t in terms],
        "recent_payments": payment_rows(paid_payments),
    }


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        builders = {
            Role.STUDENT: student_dashboard,
            Role.FACULTY: faculty_dashboard,
            Role.ADMIN: admin_dashboard,
        }
        return Response(builders[request.user.role](request.user))

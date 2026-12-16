"""
python manage.py seed_demo

Fills the database with a realistic demo university so every dashboard, table and chart has
something real to show: departments, courses, terms, ~30 students, 8 teachers, registrations,
published and pending results, exams, fee invoices, online/cash payments and payroll.

DEVELOPMENT ONLY. Run it once on an empty database. Delete the demo accounts before deploying.
"""
import random
from datetime import date, time, timedelta
from decimal import Decimal

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from academics.models import Course, CourseOffering, Enrollment, Exam, Term
from accounts.models import Department, Role, User
from finance.models import FeeInvoice, Payment, Payroll

STUDENT_PASSWORD = "Student@12345"
FACULTY_PASSWORD = "Faculty@12345"

DEPARTMENTS = [
    ("CSE", "Computer Science & Engineering", 48000),
    ("EEE", "Electrical & Electronic Engineering", 46000),
    ("BBA", "Business Administration", 40000),
    ("ENG", "English", 32000),
    ("LAW", "Law", 36000),
]

# code, title, department, semester level
COURSES = [
    ("CSE-1101", "Structured Programming", "CSE", 1),
    ("CSE-1103", "Discrete Mathematics", "CSE", 1),
    ("CSE-1205", "Digital Logic Design", "CSE", 2),
    ("CSE-2101", "Data Structures", "CSE", 3),
    ("CSE-2203", "Object Oriented Programming", "CSE", 4),
    ("CSE-2205", "Computer Organization and Architecture", "CSE", 4),
    ("CSE-3101", "Database Management Systems", "CSE", 5),
    ("CSE-3203", "Operating Systems", "CSE", 6),
    ("CSE-3205", "Computer Networks", "CSE", 6),
    ("CSE-3529", "System Analysis and Design", "CSE", 6),
    ("EEE-1101", "Electrical Circuits I", "EEE", 1),
    ("EEE-1203", "Electrical Circuits II", "EEE", 2),
    ("EEE-2101", "Electronics I", "EEE", 3),
    ("EEE-2205", "Signals and Systems", "EEE", 4),
    ("EEE-3101", "Power Systems", "EEE", 5),
    ("BBA-1101", "Principles of Management", "BBA", 1),
    ("BBA-1203", "Financial Accounting", "BBA", 2),
    ("BBA-2101", "Marketing Management", "BBA", 3),
    ("BBA-2205", "Business Statistics", "BBA", 4),
    ("BBA-3101", "Human Resource Management", "BBA", 5),
    ("ENG-1101", "English Language Skills", "ENG", 1),
    ("ENG-1203", "Introduction to Poetry", "ENG", 2),
    ("ENG-2101", "Introduction to Linguistics", "ENG", 3),
    ("LAW-1101", "Legal Methods", "LAW", 1),
    ("LAW-1203", "Constitutional Law", "LAW", 2),
    ("LAW-2101", "Law of Contract", "LAW", 3),
]

# username, first, last, dept, designation, base salary
FACULTY = [
    ("F1001", "Demo", "Faculty", "CSE", "Lecturer", 52000),
    ("F1002", "Mohammad Abdur", "Rahim", "CSE", "Associate Professor", 98000),
    ("F1003", "Farhana", "Yasmin", "CSE", "Assistant Professor", 74000),
    ("F1004", "Tariq", "Anwar", "EEE", "Professor", 112000),
    ("F1005", "Shamima", "Nasrin", "EEE", "Lecturer", 54000),
    ("F1006", "Kamrul", "Hasan", "BBA", "Assistant Professor", 72000),
    ("F1007", "Nasima", "Sultana", "ENG", "Associate Professor", 90000),
    ("F1008", "Abu", "Sayem", "LAW", "Assistant Professor", 70000),
]

MALE = ["Arif", "Rakib", "Tanvir", "Imran", "Sabbir", "Mahmud", "Nayeem", "Fahim", "Shakib",
        "Zubair", "Hasan", "Ishtiaq", "Rafiq", "Shahriar", "Mizanur"]
FEMALE = ["Nusrat", "Farzana", "Sumaiya", "Tasnim", "Mim", "Ayesha", "Jannat", "Rumana",
          "Maliha", "Sadia", "Fatema", "Nabila"]
LAST = ["Rahman", "Chowdhury", "Hossain", "Uddin", "Islam", "Ahmed", "Siddique", "Khan",
        "Sarker", "Mia", "Talukder", "Karim"]


class Command(BaseCommand):
    help = "Fill the database with a realistic demo university (development only)."

    @transaction.atomic
    def handle(self, *args, **options):
        if Course.objects.exists():
            self.stdout.write(self.style.WARNING("Demo data already exists. Nothing to do."))
            return

        rng = random.Random(2026)
        today = timezone.localdate()
        now = timezone.now()

        call_command("seed_users", verbosity=0)  # admin, F1001, S1001

        # ---------------------------------------------------------- departments
        depts = {}
        for code, name, _ in DEPARTMENTS:
            depts[code], _ = Department.objects.get_or_create(code=code, defaults={"name": name})
        tuition = {code: fee for code, _, fee in DEPARTMENTS}

        # --------------------------------------------------------------- faculty
        faculty = {code: [] for code in depts}
        for username, first, last, dcode, designation, salary in FACULTY:
            user = User.objects.filter(username=username).first()
            if user is None:
                user = User.objects.create_user(
                    username, password=FACULTY_PASSWORD, role=Role.FACULTY,
                    first_name=first, last_name=last, email=f"{username.lower()}@example.com",
                    phone=f"0171{rng.randint(1000000, 9999999)}",
                )
            user.department = depts[dcode]
            user.save()
            p = user.employee_profile
            p.designation = designation
            p.joining_date = date(rng.randint(2012, 2024), rng.randint(1, 12), rng.randint(1, 27))
            p.base_salary = Decimal(salary)
            p.allowances = Decimal(round(salary * 0.35))
            p.deductions = Decimal(round(salary * 0.06))
            p.save()
            faculty[dcode].append(user)

        admin = User.objects.get(username="admin")
        ap = admin.employee_profile
        ap.designation, ap.base_salary = "System Administrator", Decimal(68000)
        ap.allowances, ap.deductions = Decimal(22000), Decimal(4000)
        ap.joining_date = date(2020, 3, 1)
        ap.save()

        # ---------------------------------------------------------------- terms
        terms = {
            "Fall 2025": Term.objects.create(name="Fall 2025", start_date=date(2025, 9, 14), end_date=date(2025, 12, 30)),
            "Spring 2026": Term.objects.create(name="Spring 2026", start_date=date(2026, 1, 10), end_date=date(2026, 5, 20)),
            "Summer 2026": Term.objects.create(name="Summer 2026", start_date=date(2026, 6, 8), end_date=date(2026, 9, 3)),
            "Fall 2026": Term.objects.create(name="Fall 2026", start_date=date(2026, 9, 12), end_date=date(2026, 12, 30), is_current=True),
            "Spring 2027": Term.objects.create(name="Spring 2027", start_date=date(2027, 1, 10), end_date=date(2027, 5, 20), registration_open=True),
        }
        past = ["Fall 2025", "Spring 2026", "Summer 2026"]

        # -------------------------------------------------- courses and offerings
        courses = {}
        for code, title, dcode, level in COURSES:
            courses[code] = Course.objects.create(
                code=code, title=title, department=depts[dcode], semester_level=level, credit=Decimal("3.0"),
                description=f"{title} — core course of the {depts[dcode].name} programme.",
            )
        offerings = {}
        for tname, term in terms.items():
            for i, (code, _, dcode, _) in enumerate(COURSES):
                teachers = faculty[dcode]
                offerings[(tname, code)] = CourseOffering.objects.create(
                    course=courses[code], term=term, section="A", capacity=60,
                    faculty=teachers[i % len(teachers)],
                )

        # ------------------------------------------------------------- students
        dept_cycle = ["CSE"] * 12 + ["EEE"] * 6 + ["BBA"] * 6 + ["ENG"] * 3 + ["LAW"] * 3
        students = []
        used_names = set()
        for n in range(1, 31):
            username = f"S{1000 + n}"
            dcode = dept_cycle[n - 1]
            if username == "S1001":
                user = User.objects.get(username="S1001")
                semester = 6
            else:
                female = rng.random() < 0.4
                while True:
                    first, last = rng.choice(FEMALE if female else MALE), rng.choice(LAST)
                    if (first, last) not in used_names:
                        used_names.add((first, last))
                        break
                user = User.objects.create_user(
                    username, password=STUDENT_PASSWORD, role=Role.STUDENT,
                    first_name=first, last_name=last, email=f"{username.lower()}@example.com",
                    phone=f"0181{rng.randint(1000000, 9999999)}",
                )
                semester = rng.choice([2, 3, 4, 4, 5, 6, 6, 7])
            user.department = depts[dcode]
            user.save()
            p = user.student_profile
            p.current_semester = semester
            p.batch = 2026 - (semester + 1) // 3
            p.admission_date = date(p.batch, 1, 15)
            p.guardian_name = f"{rng.choice(MALE)} {user.last_name}"
            p.guardian_phone = f"0191{rng.randint(1000000, 9999999)}"
            p.address = rng.choice(["Pahartali, Chattogram", "Agrabad, Chattogram", "Hathazari, Chattogram",
                                    "Sitakunda, Chattogram", "Panchlaish, Chattogram", "Halishahar, Chattogram"])
            p.save()
            students.append((user, dcode, semester))

        # --------------------------------------- registrations, marks and results
        def pick(pool, k, dcode):
            pool = pool or [c for c, _, d, _ in COURSES if d == dcode]
            chosen = [pool.pop(rng.randrange(len(pool))) for _ in range(min(k, len(pool)))]
            return chosen

        for user, dcode, semester in students:
            dept_codes = [c for c, _, d, _ in COURSES if d == dcode]
            remaining = dept_codes[:]
            rng.shuffle(remaining)
            n_past = min(3, semester - 1)
            for tname in past[-n_past:] if n_past else []:
                for code in pick(remaining, 3, dcode):
                    enr = Enrollment.objects.create(student=user, offering=offerings[(tname, code)])
                    r = enr.result
                    r.marks = Decimal(str(round(min(98, max(28, rng.gauss(69, 12))), 2)))
                    r.is_published = True
                    r.save()
            for code in pick(remaining, 3, dcode):  # current term: marks entered but not yet published
                enr = Enrollment.objects.create(student=user, offering=offerings[("Fall 2026", code)])
                if rng.random() < 0.55:
                    r = enr.result
                    r.marks = Decimal(str(round(min(97, max(30, rng.gauss(66, 13))), 2)))
                    r.save()
            if rng.random() < 0.35:  # some students have already registered for next term
                for code in pick(remaining, 2, dcode):
                    Enrollment.objects.create(student=user, offering=offerings[("Spring 2027", code)])

        # ----------------------------------------------------------------- exams
        slots = [time(10, 0), time(14, 0)]
        for (tname, code), off in offerings.items():
            if tname != "Fall 2026":
                continue
            Exam.objects.create(offering=off, exam_type="midterm", date=date(2026, 10, rng.randint(18, 28)),
                                start_time=rng.choice(slots), duration_minutes=90,
                                room=f"Room {rng.choice([201, 203, 305, 312, 407])}", total_marks=30)
            Exam.objects.create(offering=off, exam_type="final", date=date(2026, 12, rng.randint(20, 30)),
                                start_time=rng.choice(slots), duration_minutes=180,
                                room=f"Room {rng.choice([201, 203, 305, 312, 407])}", total_marks=60)

        # -------------------------------------------------------- fees and payments
        def pay(invoice, paid_at, method="sslcommerz"):
            Payment.objects.create(
                invoice=invoice, amount=invoice.amount, method=method, status="success",
                tran_id=f"DEMO-{invoice.pk:05d}-{rng.randint(1000, 9999)}", paid_at=paid_at,
                bank_tran_id=f"BK{rng.randint(10**9, 10**10 - 1)}" if method == "sslcommerz" else "",
                card_type=rng.choice(["BKASH-BKash", "NAGAD-Nagad", "VISA-Dutch Bangla", "MASTER-City Bank"])
                if method == "sslcommerz" else "",
            )
            invoice.status, invoice.paid_at = "paid", paid_at
            invoice.save()

        for user, dcode, semester in students:
            for tname in past[-min(3, semester - 1):] if semester > 1 else []:
                term = terms[tname]
                inv = FeeInvoice.objects.create(student=user, term=term, title=f"Tuition Fee - {tname}",
                                                amount=tuition[dcode], due_date=term.start_date + timedelta(days=30))
                pay(inv, timezone.make_aware(timezone.datetime.combine(term.start_date + timedelta(days=rng.randint(2, 25)), time(11, 0))),
                    rng.choice(["sslcommerz", "sslcommerz", "cash", "bank"]))
            term = terms["Fall 2026"]
            for title, amount, due in (
                ("Tuition Fee - Fall 2026", tuition[dcode], date(2026, 11, 30)),
                ("Lab and Library Fee - Fall 2026", 3000, date(2026, 12, 20)),
            ):
                inv = FeeInvoice.objects.create(student=user, term=term, title=title, amount=amount, due_date=due)
                if user.username == "S1001" and amount == 3000:
                    continue  # leave one open invoice on the demo student so Pay online can be tried
                if rng.random() < 0.62:
                    days_ago = rng.randint(0, 6) if rng.random() < 0.65 else rng.randint(7, 28)
                    pay(inv, now - timedelta(days=days_ago, hours=rng.randint(0, 9)),
                        rng.choice(["sslcommerz", "sslcommerz", "sslcommerz", "cash"]))

        # ---------------------------------------------------------------- payroll
        months = []
        cursor = today.replace(day=1)
        for _ in range(6):
            months.append(cursor)
            cursor = (cursor - timedelta(days=1)).replace(day=1)
        for emp in User.objects.filter(role__in=[Role.FACULTY, Role.ADMIN]):
            p = emp.employee_profile
            if not p.base_salary:
                continue
            for m in months:
                row = Payroll(employee=emp, month=m, basic=p.base_salary, allowances=p.allowances,
                              deductions=p.deductions, status="draft" if m == months[0] else "paid")
                row.save()

        self.stdout.write(self.style.SUCCESS(
            "Demo university created: 5 departments, 26 courses, 30 students, 8 teachers.\n"
            f"  Students sign in with S1001..S1030 / {STUDENT_PASSWORD}\n"
            f"  Faculty sign in with F1001..F1008 / {FACULTY_PASSWORD}\n"
            "  Admin signs in with admin / Admin@12345\n"
            "DEVELOPMENT ONLY - delete these accounts before deploying."
        ))

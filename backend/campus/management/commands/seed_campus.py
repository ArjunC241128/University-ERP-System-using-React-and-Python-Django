"""Demo notices, academic calendar and a sample class routine (development only). Safe to re-run."""
from datetime import date, timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from academics import routine
from academics.models import ClassSession, CourseOffering, Term
from campus.models import CalendarEvent, Notice

NOTICES = [
    ("Spring 2027 course registration opens", "registration", True,
     "Online course registration for Spring 2027 is open. Students must clear outstanding fees before registering. "
     "Visit the Registration page in your dashboard."),
    ("Mid-term examination schedule published", "examination", False,
     "The mid-term schedule is now available in the Exam Schedule page of your dashboard. Report to the hall 15 minutes early."),
    ("Merit scholarship applications invited", "scholarship", False,
     "Students with a CGPA of 3.50 or above may apply for the merit scholarship at the Accounts Office before the deadline."),
    ("Campus closed for Victory Day", "holiday", False,
     "The university will remain closed on Victory Day. Regular classes resume on the next working day."),
    ("Annual Cultural Festival", "event", False,
     "Join us for the annual cultural festival. Student clubs can register their programmes with the Student Affairs Office."),
]


def _events(today):
    y = today.year
    return [
        ("Spring semester classes begin", date(y + 1, 1, 10), None, "semester"),
        ("Course registration - Spring", date(y + 1, 1, 3), date(y + 1, 1, 9), "registration"),
        ("Mid-term examinations", date(y + 1, 3, 1), date(y + 1, 3, 10), "exam"),
        ("International Mother Language Day", date(y + 1, 2, 21), None, "holiday"),
        ("Independence Day", date(y + 1, 3, 26), None, "holiday"),
        ("Final examinations", date(y + 1, 5, 5), date(y + 1, 5, 20), "exam"),
        ("Victory Day", date(y, 12, 16), None, "holiday"),
        ("Annual Cultural Festival", date(y + 1, 2, 5), None, "event"),
    ]


class Command(BaseCommand):
    help = "Seed demo notices, calendar events and a sample routine."

    def handle(self, *args, **opts):
        today = timezone.localdate()
        if not Notice.objects.exists():
            for i, (title, cat, pin, body) in enumerate(NOTICES):
                Notice.objects.create(title=title, category=cat, pinned=pin, body=body,
                                      publish_date=today - timedelta(days=i * 4))
        if not CalendarEvent.objects.exists():
            for title, d, e, cat in _events(today):
                CalendarEvent.objects.create(title=title, date=d, end_date=e, category=cat)

        term = Term.objects.filter(is_current=True).first()
        if term and not ClassSession.objects.filter(offering__term=term).exists():
            n = self._auto_routine(term)
            self.stdout.write(f"Sample routine created for {term.name}: {n} classes.")
        self.stdout.write(self.style.SUCCESS("Campus demo data ready."))

    def _auto_routine(self, term):
        """Greedy fill: 2 meetings per course on different days, no teacher/room/group clashes."""
        days = [d for d, _ in routine.DAYS]
        slots = [(d, p) for p in [x[0] for x in routine.PERIODS] for d in days]
        used = {"group": set(), "faculty": set(), "room": set()}
        offerings = CourseOffering.objects.filter(term=term).select_related("course", "faculty").order_by(
            "course__department_id", "course__semester_level", "section", "course__code")
        made = 0
        for off in offerings:
            c = off.course
            group = (c.department_id, c.semester_level, off.section)
            used_days = set()
            for _ in range(2):
                for d, p in slots:
                    if d in used_days or (group, d, p) in used["group"]:
                        continue
                    if off.faculty_id and (off.faculty_id, d, p) in used["faculty"]:
                        continue
                    room = f"R-{101 + (c.department_id * 3 + c.semester_level) % 12}"
                    if (room, d, p) in used["room"]:
                        continue
                    ClassSession.objects.create(offering=off, day=d, period=p, room=room)
                    used["group"].add((group, d, p))
                    used["room"].add((room, d, p))
                    if off.faculty_id:
                        used["faculty"].add((off.faculty_id, d, p))
                    used_days.add(d)
                    made += 1
                    break
        return made

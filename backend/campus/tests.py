from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from academics.models import ClassSession, Course, CourseOffering, Enrollment, Term
from accounts.models import Department, Role, User

from .models import ContactMessage, Notice


class Base(APITestCase):
    def setUp(self):
        cache.clear()
        self.dept = Department.objects.create(code="CSE", name="Computer Science")
        self.admin = User.objects.create_user("admin1", password="x", role=Role.ADMIN)
        self.fac = User.objects.create_user("F1", password="x", role=Role.FACULTY)
        self.fac2 = User.objects.create_user("F2", password="x", role=Role.FACULTY)
        self.stu = User.objects.create_user("S1", password="x", role=Role.STUDENT)
        t = timezone.localdate()
        self.term = Term.objects.create(name="T1", start_date=t, end_date=t + timedelta(days=90), is_current=True)
        self.c1 = Course.objects.create(code="C1", title="One", department=self.dept, semester_level=1)
        self.c2 = Course.objects.create(code="C2", title="Two", department=self.dept, semester_level=1)
        self.o1 = CourseOffering.objects.create(course=self.c1, term=self.term, faculty=self.fac)
        self.o2 = CourseOffering.objects.create(course=self.c2, term=self.term, faculty=self.fac)

    def login(self, u):
        self.client.force_authenticate(u)


class RoutineTests(Base):
    def post(self, **kw):
        return self.client.post("/api/routine/", kw, format="json")

    def test_slots_meta(self):
        self.login(self.stu)
        r = self.client.get("/api/routine/slots/").json()
        self.assertEqual([d["value"] for d in r["days"]], ["sat", "sun", "mon", "tue", "wed"])
        self.assertEqual(len(r["periods"]), 6)
        self.assertEqual(r["periods"][0]["start"], "10:40")
        self.assertEqual(r["periods"][-1]["end"], "16:20")
        self.assertEqual(r["break"]["end"], "13:00")

    def test_admin_only_writes(self):
        self.login(self.fac)
        self.assertEqual(self.post(offering=self.o1.id, day="sat", period=1).status_code, 403)
        self.login(self.admin)
        self.assertEqual(self.post(offering=self.o1.id, day="sat", period=1, room="R1").status_code, 201)

    def test_invalid_day_and_period(self):
        self.login(self.admin)
        self.assertEqual(self.post(offering=self.o1.id, day="thu", period=1).status_code, 400)
        self.assertEqual(self.post(offering=self.o1.id, day="sat", period=7).status_code, 400)

    def test_clashes(self):
        self.login(self.admin)
        self.post(offering=self.o1.id, day="sat", period=1, room="R1")
        self.assertEqual(self.post(offering=self.o2.id, day="sat", period=1, room="R2").status_code, 400)
        self.assertEqual(self.post(offering=self.o2.id, day="sat", period=2, room="R1").status_code, 201)
        c3 = Course.objects.create(code="C3", title="Three", department=self.dept, semester_level=2)
        o3 = CourseOffering.objects.create(course=c3, term=self.term, faculty=self.fac2)
        self.assertEqual(self.post(offering=o3.id, day="sat", period=1, room="r1").status_code, 400)
        self.assertEqual(self.post(offering=o3.id, day="sat", period=1, room="R9").status_code, 201)

    def test_update_does_not_clash_with_itself(self):
        self.login(self.admin)
        sid = self.post(offering=self.o1.id, day="sat", period=1, room="R1").json()["id"]
        r = self.client.patch(f"/api/routine/{sid}/", {"room": "R5"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_mine(self):
        ClassSession.objects.create(offering=self.o1, day="sun", period=3)
        ClassSession.objects.create(offering=self.o2, day="mon", period=3)
        Enrollment.objects.create(student=self.stu, offering=self.o1)
        self.login(self.stu)
        self.assertEqual(len(self.client.get("/api/routine/?mine=1").json()), 1)
        self.login(self.fac)
        self.assertEqual(len(self.client.get("/api/routine/?mine=1").json()), 2)
        self.login(self.fac2)
        self.assertEqual(len(self.client.get("/api/routine/?mine=1").json()), 0)

    def test_requires_login(self):
        self.assertEqual(self.client.get("/api/routine/").status_code, 401)

    def test_filters(self):
        ClassSession.objects.create(offering=self.o1, day="sun", period=3)
        self.login(self.admin)
        self.assertEqual(len(self.client.get(f"/api/routine/?term={self.term.id}&semester=1").json()), 1)
        self.assertEqual(len(self.client.get("/api/routine/?semester=2").json()), 0)


class NoticeTests(Base):
    def test_public_sees_only_published(self):
        Notice.objects.create(title="A", body="x", is_published=True)
        Notice.objects.create(title="B", body="x", is_published=False)
        Notice.objects.create(title="C", body="x", publish_date=timezone.localdate() + timedelta(days=3))
        r = self.client.get("/api/public/notices/").json()
        self.assertEqual([n["title"] for n in r["results"]], ["A"])
        self.assertTrue(r["results"][0]["is_new"])
        self.assertNotIn("is_published", r["results"][0])

    def test_public_search_filter_detail(self):
        n = Notice.objects.create(title="Exam news", body="x", category="examination")
        Notice.objects.create(title="Other", body="y")
        self.assertEqual(self.client.get("/api/public/notices/?category=examination").json()["count"], 1)
        self.assertEqual(self.client.get("/api/public/notices/?search=exam").json()["count"], 1)
        self.assertEqual(self.client.get(f"/api/public/notices/{n.id}/").status_code, 200)
        h = Notice.objects.create(title="Hidden", body="z", is_published=False)
        self.assertEqual(self.client.get(f"/api/public/notices/{h.id}/").status_code, 404)

    def test_admin_crud_and_roles(self):
        self.login(self.stu)
        self.assertEqual(self.client.get("/api/notices/").status_code, 403)
        self.login(self.admin)
        r = self.client.post("/api/notices/", {"title": "Hi", "body": "Body", "category": "event"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Notice.objects.get().created_by, self.admin)
        nid = r.json()["id"]
        self.client.patch(f"/api/notices/{nid}/", {"is_published": False}, format="json")
        self.assertEqual(self.client.get("/api/public/notices/").json()["count"], 0)
        self.assertEqual(self.client.delete(f"/api/notices/{nid}/").status_code, 204)


class CalendarTests(Base):
    def test_public_and_validation(self):
        self.login(self.admin)
        ok = self.client.post("/api/calendar-events/", {"title": "Exam", "date": "2027-03-01", "end_date": "2027-03-05", "category": "exam"}, format="json")
        self.assertEqual(ok.status_code, 201)
        bad = self.client.post("/api/calendar-events/", {"title": "X", "date": "2027-03-05", "end_date": "2027-03-01"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(len(self.client.get("/api/public/calendar/").json()), 1)
        self.assertEqual(self.client.post("/api/calendar-events/", {}, format="json").status_code, 401)


class ContactTests(Base):
    good = {"name": "Rahim", "email": "r@example.com", "subject": "Admission", "message": "How do I apply for admission?"}

    def test_submit_and_inbox(self):
        self.assertEqual(self.client.post("/api/public/contact/", self.good, format="json").status_code, 201)
        self.assertEqual(ContactMessage.objects.count(), 1)
        self.login(self.admin)
        rows = self.client.get("/api/contact-messages/").json()["results"]
        r = self.client.patch(f"/api/contact-messages/{rows[0]['id']}/", {"is_read": True, "name": "Hacked"}, format="json")
        self.assertTrue(r.json()["is_read"])
        self.assertEqual(r.json()["name"], "Rahim")

    def test_validation_and_honeypot(self):
        self.assertEqual(self.client.post("/api/public/contact/", {**self.good, "email": "bad"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/public/contact/", {**self.good, "message": "hi"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/public/contact/", {**self.good, "website": "spam.com"}, format="json").status_code, 201)
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_throttle_and_inbox_private(self):
        for _ in range(5):
            self.client.post("/api/public/contact/", self.good, format="json")
        self.assertEqual(self.client.post("/api/public/contact/", self.good, format="json").status_code, 429)
        self.login(self.stu)
        self.assertEqual(self.client.get("/api/contact-messages/").status_code, 403)


class SeedTests(Base):
    def test_seed_campus(self):
        call_command("seed_campus", verbosity=0)
        self.assertTrue(Notice.objects.exists())
        self.assertTrue(ClassSession.objects.exists())
        call_command("seed_campus", verbosity=0)
        self.assertEqual(Notice.objects.count(), 5)

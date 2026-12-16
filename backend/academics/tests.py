from datetime import date, time
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APITestCase

from accounts.models import Department, Role, User

from .grading import grade_for, weighted_gpa
from .models import Course, CourseOffering, Enrollment, Exam, Result, Term
from .services import cgpa_for

PASSWORD = "Str0ng-Pass!234"


class GradingTests(TestCase):
    def test_letter_grades(self):
        self.assertEqual(grade_for(Decimal("92")), ("A+", Decimal("4.00")))
        self.assertEqual(grade_for(Decimal("80")), ("A+", Decimal("4.00")))
        self.assertEqual(grade_for(Decimal("79.99")), ("A", Decimal("3.75")))
        self.assertEqual(grade_for(Decimal("40")), ("D", Decimal("2.00")))
        self.assertEqual(grade_for(Decimal("39")), ("F", Decimal("0.00")))
        self.assertEqual(grade_for(None), ("", None))

    def test_weighted_gpa(self):
        self.assertEqual(weighted_gpa([(Decimal("4.00"), 3), (Decimal("3.00"), 3)]), Decimal("3.50"))
        self.assertEqual(weighted_gpa([(Decimal("4.00"), 3), (Decimal("2.00"), 1)]), Decimal("3.50"))
        self.assertIsNone(weighted_gpa([]))


class AcademicBase(APITestCase):
    def setUp(self):
        cache.clear()  # reset login throttling between tests
        self.dept = Department.objects.create(code="CSE", name="Computer Science & Engineering")
        self.admin = User.objects.create_user("admin1", password=PASSWORD, role=Role.ADMIN)
        self.teacher = User.objects.create_user("F1", password=PASSWORD, role=Role.FACULTY, first_name="Farhana")
        self.other_teacher = User.objects.create_user("F2", password=PASSWORD, role=Role.FACULTY)
        self.s1 = User.objects.create_user("S1", password=PASSWORD, role=Role.STUDENT, department=self.dept)
        self.s2 = User.objects.create_user("S2", password=PASSWORD, role=Role.STUDENT, department=self.dept)
        self.term = Term.objects.create(name="Spring 2027", start_date=date(2027, 1, 10), end_date=date(2027, 5, 20), registration_open=True)
        self.courses = [
            Course.objects.create(code=f"CSE-{i}", title=f"Course {i}", department=self.dept, credit=3) for i in range(1, 9)
        ]
        self.off = CourseOffering.objects.create(course=self.courses[0], term=self.term, faculty=self.teacher, capacity=2)
        self.other_off = CourseOffering.objects.create(course=self.courses[1], term=self.term, faculty=self.other_teacher)

    def sign_in(self, username):
        self.client.credentials()
        response = self.client.post(
            "/api/auth/login/",
            {"username": username, "password": PASSWORD, "role": User.objects.get(username=username).role},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


class CourseRegistrationTests(AcademicBase):
    def test_student_registers_and_drops(self):
        self.sign_in("S1")
        r = self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["course_code"], "CSE-1")
        self.assertTrue(Result.objects.filter(enrollment_id=r.data["id"]).exists())
        offerings = self.client.get("/api/offerings/?open=1").data["results"]
        mine = next(o for o in offerings if o["id"] == self.off.pk)
        self.assertTrue(mine["is_registered"])
        self.assertEqual(mine["seats_left"], 1)
        self.assertEqual(self.client.delete(f"/api/enrollments/{r.data['id']}/").status_code, 204)

    def test_duplicate_closed_full_and_credit_limit(self):
        self.sign_in("S1")
        self.assertEqual(self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json").status_code, 201)
        self.assertEqual(self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json").status_code, 400)

        # section full (capacity 2): S2 fits, a third student does not
        self.sign_in("S2")
        self.assertEqual(self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json").status_code, 201)
        s3 = User.objects.create_user("S3", password=PASSWORD, role=Role.STUDENT)
        self.sign_in("S3")
        full = self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json")
        self.assertEqual(full.status_code, 400)
        self.assertIn("full", str(full.data))

        # credit limit: 7 courses x 3 = 21 credits is allowed, the 8th is refused
        self.sign_in("S1")
        for course in self.courses[1:7]:
            off = CourseOffering.objects.get_or_create(course=course, term=self.term, defaults={"capacity": 60})[0]
            self.assertEqual(self.client.post("/api/enrollments/", {"offering": off.pk}, format="json").status_code, 201)
        off8 = CourseOffering.objects.create(course=self.courses[7], term=self.term, capacity=60)
        limit = self.client.post("/api/enrollments/", {"offering": off8.pk}, format="json")
        self.assertEqual(limit.status_code, 400)
        self.assertIn("credit limit", str(limit.data))

        # registration closed
        self.term.registration_open = False
        self.term.save()
        self.assertEqual(self.client.post("/api/enrollments/", {"offering": off8.pk}, format="json").status_code, 400)

    def test_student_cannot_drop_after_registration_closes_or_for_someone_else(self):
        enr = Enrollment.objects.create(student=self.s1, offering=self.off)
        self.sign_in("S2")
        self.assertEqual(self.client.delete(f"/api/enrollments/{enr.pk}/").status_code, 404)
        self.sign_in("S1")
        self.term.registration_open = False
        self.term.save()
        self.assertEqual(self.client.delete(f"/api/enrollments/{enr.pk}/").status_code, 400)

    def test_faculty_sees_only_their_sections_and_admin_has_full_crud(self):
        Enrollment.objects.create(student=self.s1, offering=self.off)
        Enrollment.objects.create(student=self.s2, offering=self.other_off)
        self.sign_in("F1")
        self.assertEqual(self.client.get("/api/enrollments/").data["count"], 1)
        self.assertEqual(self.client.post("/api/enrollments/", {"offering": self.off.pk}, format="json").status_code, 403)

        self.sign_in("admin1")
        self.assertEqual(self.client.get("/api/enrollments/").data["count"], 2)
        created = self.client.post("/api/enrollments/", {"offering": self.off.pk, "student": self.s2.pk}, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        eid = created.data["id"]
        self.assertEqual(self.client.patch(f"/api/enrollments/{eid}/", {"status": "dropped"}, format="json").data["status"], "dropped")
        self.assertEqual(self.client.put(f"/api/enrollments/{eid}/", {"offering": self.off.pk, "student": self.s2.pk, "status": "registered"}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/enrollments/{eid}/").status_code, 204)


class ResultTests(AcademicBase):
    def setUp(self):
        super().setUp()
        self.enr = Enrollment.objects.create(student=self.s1, offering=self.off)
        self.result = self.enr.result

    def test_faculty_enters_marks_and_grade_is_computed(self):
        self.sign_in("F1")
        r = self.client.patch(f"/api/results/{self.result.pk}/", {"marks": "82.5"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["grade"], "A+")
        self.assertEqual(r.data["grade_point"], "4.00")
        put = self.client.put(f"/api/results/{self.result.pk}/", {"marks": "67", "is_published": True}, format="json")
        self.assertEqual(put.status_code, 200, put.data)
        self.assertEqual(put.data["grade"], "B+")
        self.assertEqual(self.client.patch(f"/api/results/{self.result.pk}/", {"marks": "101"}, format="json").status_code, 400)

    def test_faculty_cannot_touch_another_teachers_sections(self):
        other = Enrollment.objects.create(student=self.s2, offering=self.other_off).result
        self.sign_in("F1")
        self.assertEqual(self.client.patch(f"/api/results/{other.pk}/", {"marks": "50"}, format="json").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/results/{self.result.pk}/").status_code, 403)

    def test_student_sees_only_own_published_results_and_cannot_edit(self):
        self.sign_in("S1")
        self.assertEqual(self.client.get("/api/results/").data["count"], 0)  # not published yet
        self.result.marks, self.result.is_published = Decimal("71"), True
        self.result.save()
        listing = self.client.get("/api/results/").data
        self.assertEqual(listing["count"], 1)
        self.assertEqual(listing["results"][0]["grade"], "A-")
        self.assertEqual(self.client.patch(f"/api/results/{self.result.pk}/", {"marks": "99"}, format="json").status_code, 403)
        self.assertEqual(cgpa_for(self.s1), Decimal("3.50"))

    def test_bulk_update_and_validation(self):
        r2 = Enrollment.objects.create(student=self.s2, offering=self.off).result
        self.sign_in("F1")
        ok = self.client.post(
            "/api/results/bulk-update/",
            {"results": [{"id": self.result.pk, "marks": 90}, {"id": r2.pk, "marks": 55}], "publish": True},
            format="json",
        )
        self.assertEqual(ok.status_code, 200, ok.data)
        self.result.refresh_from_db()
        r2.refresh_from_db()
        self.assertEqual((self.result.grade, r2.grade, r2.is_published), ("A+", "B-", True))
        bad = self.client.post("/api/results/bulk-update/", {"results": [{"id": self.result.pk, "marks": 150}]}, format="json")
        self.assertEqual(bad.status_code, 400)
        foreign = Enrollment.objects.create(student=self.s1, offering=self.other_off).result
        self.assertEqual(self.client.post("/api/results/bulk-update/", {"results": [{"id": foreign.pk, "marks": 50}]}, format="json").status_code, 400)

    def test_admin_crud_on_results(self):
        self.sign_in("admin1")
        self.assertEqual(self.client.get("/api/results/").status_code, 200)
        self.assertEqual(self.client.patch(f"/api/results/{self.result.pk}/", {"marks": "45"}, format="json").data["grade"], "C")
        self.assertEqual(self.client.delete(f"/api/results/{self.result.pk}/").status_code, 204)


class CatalogCrudTests(AcademicBase):
    def test_admin_crud_terms_courses_offerings_exams(self):
        self.sign_in("admin1")
        term = self.client.post("/api/terms/", {"name": "Summer 2027", "start_date": "2027-06-01", "end_date": "2027-09-01"}, format="json")
        self.assertEqual(term.status_code, 201, term.data)
        tid = term.data["id"]
        self.assertEqual(self.client.post("/api/terms/", {"name": "Bad", "start_date": "2027-06-01", "end_date": "2027-05-01"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(f"/api/terms/{tid}/", {"registration_open": True}, format="json").data["registration_open"], True)

        course = self.client.post("/api/courses/", {"code": "CSE-9101", "title": "Machine Learning", "credit": "3.0", "department": self.dept.pk, "semester_level": 7}, format="json")
        self.assertEqual(course.status_code, 201, course.data)
        cid = course.data["id"]
        self.assertEqual(self.client.put(f"/api/courses/{cid}/", {"code": "CSE-9101", "title": "Machine Learning I", "credit": "3.0", "department": self.dept.pk, "semester_level": 7}, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/courses/?department=%d&search=Machine" % self.dept.pk).data["count"], 1)

        off = self.client.post("/api/offerings/", {"course": cid, "term": tid, "faculty": self.teacher.pk, "section": "A", "capacity": 40}, format="json")
        self.assertEqual(off.status_code, 201, off.data)
        clash = self.client.post("/api/offerings/", {"course": cid, "term": tid, "section": "A", "capacity": 40}, format="json")
        self.assertEqual(clash.status_code, 400)
        oid = off.data["id"]

        exam = self.client.post("/api/exams/", {"offering": oid, "exam_type": "final", "date": "2027-08-20", "start_time": "10:00", "duration_minutes": 180, "room": "Room 305", "total_marks": 60}, format="json")
        self.assertEqual(exam.status_code, 201, exam.data)
        eid = exam.data["id"]
        self.assertEqual(self.client.patch(f"/api/exams/{eid}/", {"room": "Room 401"}, format="json").data["room"], "Room 401")
        self.assertEqual(self.client.put(f"/api/exams/{eid}/", {"offering": oid, "exam_type": "midterm", "date": "2027-07-10", "start_time": "14:00", "duration_minutes": 90, "room": "R1", "total_marks": 30}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/exams/{eid}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/offerings/{oid}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/courses/{cid}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/terms/{tid}/").status_code, 204)

    def test_protected_delete_returns_409(self):
        Enrollment.objects.create(student=self.s1, offering=self.off)
        self.sign_in("admin1")
        self.assertEqual(self.client.delete(f"/api/offerings/{self.off.pk}/").status_code, 409)
        self.assertEqual(self.client.delete(f"/api/terms/{self.term.pk}/").status_code, 409)

    def test_non_admins_cannot_write_catalog(self):
        for user in ("S1", "F1"):
            self.sign_in(user)
            self.assertEqual(self.client.get("/api/courses/").status_code, 200)
            self.assertEqual(self.client.post("/api/courses/", {"code": "X"}, format="json").status_code, 403)
            self.assertEqual(self.client.delete(f"/api/terms/{self.term.pk}/").status_code, 403)

    def test_exam_visibility_follows_registration(self):
        exam = Exam.objects.create(offering=self.off, date=date(2027, 3, 1), start_time=time(10, 0))
        Exam.objects.create(offering=self.other_off, date=date(2027, 3, 2), start_time=time(10, 0))
        Enrollment.objects.create(student=self.s1, offering=self.off)
        self.sign_in("S1")
        self.assertEqual([e["id"] for e in self.client.get("/api/exams/").data["results"]], [exam.pk])
        self.sign_in("S2")
        self.assertEqual(self.client.get("/api/exams/").data["count"], 0)
        self.sign_in("F1")
        self.assertEqual(self.client.get("/api/exams/").data["count"], 1)

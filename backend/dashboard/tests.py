from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APITestCase


class DashboardTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)

    def setUp(self):
        cache.clear()

    def get(self, username, password, role):
        self.client.credentials()
        r = self.client.post("/api/auth/login/", {"username": username, "password": password, "role": role}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        response = self.client.get("/api/dashboard/")
        self.assertEqual(response.status_code, 200)
        return response.data

    def test_student_dashboard(self):
        d = self.get("S1001", "Student@12345", "student")
        self.assertEqual(d["role"], "student")
        self.assertGreater(d["cards"]["cgpa"], 0)
        self.assertGreaterEqual(len(d["gpa_trend"]), 2)
        self.assertGreater(d["fees"]["due"], 0)
        self.assertTrue(d["grade_distribution"])

    def test_faculty_dashboard(self):
        d = self.get("F1001", "Faculty@12345", "faculty")
        self.assertEqual(d["role"], "faculty")
        self.assertTrue(d["enrollment_by_course"])
        self.assertIsNotNone(d["latest_payslip"])

    def test_admin_dashboard(self):
        d = self.get("admin", "Admin@12345", "admin")
        self.assertEqual(d["cards"]["students"], 30)
        self.assertEqual(len(d["fee_collection_7d"]), 7)
        self.assertGreater(sum(x["amount"] for x in d["fee_collection_7d"]), 0)
        self.assertEqual(len(d["payroll_by_month"]), 6)
        self.assertTrue(d["students_by_department"])
        self.assertEqual(len(d["fee_status"]), 2)

    def test_dashboard_needs_login(self):
        self.client.credentials()
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 401)

    def test_public_stats_are_real_counts(self):
        data = self.client.get("/api/public/stats/").data
        self.assertEqual(next(x["value"] for x in data if x["label"] == "Students"), 30)

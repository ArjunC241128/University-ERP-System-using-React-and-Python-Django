from django.core.cache import cache
from rest_framework.test import APITestCase

from .models import Role, User

PASSWORD = "Str0ng-Pass!234"


class BaseAPITest(APITestCase):
    def setUp(self):
        cache.clear()  # reset login throttling between tests
        self.admin = User.objects.create_user("admin1", password=PASSWORD, role=Role.ADMIN)
        self.faculty = User.objects.create_user("F1", password=PASSWORD, role=Role.FACULTY)
        self.student = User.objects.create_user(
            "S1", password=PASSWORD, role=Role.STUDENT, first_name="Sam", last_name="Student"
        )

    def login(self, username, role, password=PASSWORD):
        return self.client.post(
            "/api/auth/login/",
            {"username": username, "password": password, "role": role},
            format="json",
        )

    def sign_in(self, username, role):
        response = self.login(username, role)
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        return response.data


class LoginTests(BaseAPITest):
    def test_each_role_can_log_in_to_its_own_portal(self):
        for username, role in [("admin1", "admin"), ("F1", "faculty"), ("S1", "student")]:
            response = self.login(username, role)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["user"]["role"], role)
            self.assertIn("access", response.data)
            self.assertIn("refresh", response.data)

    def test_wrong_portal_is_rejected(self):
        response = self.login("F1", "student")
        self.assertEqual(response.status_code, 401)

    def test_wrong_password_is_rejected(self):
        self.assertEqual(self.login("S1", "student", "nope").status_code, 401)

    def test_inactive_account_is_rejected(self):
        self.student.is_active = False
        self.student.save()
        self.assertEqual(self.login("S1", "student").status_code, 401)

    def test_logout_blacklists_refresh_token(self):
        data = self.sign_in("S1", "student")
        out = self.client.post("/api/auth/logout/", {"refresh": data["refresh"]}, format="json")
        self.assertEqual(out.status_code, 205)
        again = self.client.post("/api/auth/refresh/", {"refresh": data["refresh"]}, format="json")
        self.assertEqual(again.status_code, 401)

    def test_refresh_returns_new_access_token(self):
        data = self.sign_in("S1", "student")
        response = self.client.post("/api/auth/refresh/", {"refresh": data["refresh"]}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)


class ProfileTests(BaseAPITest):
    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_get_me(self):
        self.sign_in("S1", "student")
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "S1")

    def test_patch_me_updates_contact_details_but_not_role(self):
        self.sign_in("S1", "student")
        response = self.client.patch(
            "/api/auth/me/", {"phone": "01700000000", "role": "admin"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.phone, "01700000000")
        self.assertEqual(self.student.role, Role.STUDENT)

    def test_put_me(self):
        self.sign_in("S1", "student")
        response = self.client.put(
            "/api/auth/me/",
            {"first_name": "Sami", "last_name": "S", "email": "s@example.com", "phone": "1"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["first_name"], "Sami")

    def test_change_password(self):
        data = self.sign_in("S1", "student")
        new_password = "An0ther-Pass!987"
        response = self.client.post(
            "/api/auth/change-password/",
            {"old_password": PASSWORD, "new_password": new_password},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        # old refresh token no longer works, old password no longer works, new one does
        self.client.credentials()
        refresh = self.client.post("/api/auth/refresh/", {"refresh": data["refresh"]}, format="json")
        self.assertEqual(refresh.status_code, 401)
        self.assertEqual(self.login("S1", "student").status_code, 401)
        self.assertEqual(self.login("S1", "student", new_password).status_code, 200)

    def test_change_password_rejects_wrong_old_password(self):
        self.sign_in("S1", "student")
        response = self.client.post(
            "/api/auth/change-password/",
            {"old_password": "wrong", "new_password": "An0ther-Pass!987"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)


class UserCrudTests(BaseAPITest):
    def test_unauthenticated_gets_401(self):
        self.assertEqual(self.client.get("/api/users/").status_code, 401)

    def test_student_and_faculty_get_403(self):
        for username, role in [("S1", "student"), ("F1", "faculty")]:
            self.client.credentials()
            self.sign_in(username, role)
            self.assertEqual(self.client.get("/api/users/").status_code, 403)
            self.assertEqual(self.client.delete(f"/api/users/{self.admin.pk}/").status_code, 403)

    def test_admin_full_crud_cycle(self):
        self.sign_in("admin1", "admin")

        # CREATE (POST)
        created = self.client.post(
            "/api/users/",
            {
                "username": "C241128",
                "first_name": "New",
                "last_name": "Student",
                "email": "new@example.com",
                "role": "student",
                "password": PASSWORD,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertNotIn("password", created.data)
        user_id = created.data["id"]

        # READ (GET list + detail)
        listing = self.client.get("/api/users/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 4)
        detail = self.client.get(f"/api/users/{user_id}/")
        self.assertEqual(detail.data["username"], "C241128")

        # UPDATE (PUT)
        replaced = self.client.put(
            f"/api/users/{user_id}/",
            {
                "username": "C241128",
                "first_name": "Renamed",
                "last_name": "Student",
                "email": "new@example.com",
                "role": "student",
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(replaced.status_code, 200, replaced.data)
        self.assertEqual(replaced.data["first_name"], "Renamed")

        # UPDATE (PATCH)
        patched = self.client.patch(f"/api/users/{user_id}/", {"is_active": False}, format="json")
        self.assertEqual(patched.status_code, 200)
        self.assertFalse(patched.data["is_active"])

        # DELETE
        deleted = self.client.delete(f"/api/users/{user_id}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.client.get(f"/api/users/{user_id}/").status_code, 404)

    def test_create_requires_password_and_unique_username(self):
        self.sign_in("admin1", "admin")
        no_password = self.client.post("/api/users/", {"username": "X1", "role": "student"}, format="json")
        self.assertEqual(no_password.status_code, 400)
        duplicate = self.client.post(
            "/api/users/", {"username": "S1", "role": "student", "password": PASSWORD}, format="json"
        )
        self.assertEqual(duplicate.status_code, 400)

    def test_weak_password_is_rejected(self):
        self.sign_in("admin1", "admin")
        response = self.client.post(
            "/api/users/", {"username": "X2", "role": "student", "password": "123"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_put_without_password_keeps_existing_password(self):
        self.sign_in("admin1", "admin")
        self.client.put(
            f"/api/users/{self.student.pk}/",
            {"username": "S1", "role": "student", "first_name": "Changed"},
            format="json",
        )
        self.client.credentials()
        self.assertEqual(self.login("S1", "student").status_code, 200)

    def test_filters_and_search(self):
        self.sign_in("admin1", "admin")
        students = self.client.get("/api/users/?role=student")
        self.assertEqual(students.data["count"], 1)
        found = self.client.get("/api/users/?search=Sam")
        self.assertEqual(found.data["count"], 1)
        self.student.is_active = False
        self.student.save()
        inactive = self.client.get("/api/users/?is_active=false")
        self.assertEqual(inactive.data["count"], 1)

    def test_admin_cannot_delete_or_demote_self(self):
        self.sign_in("admin1", "admin")
        self.assertEqual(self.client.delete(f"/api/users/{self.admin.pk}/").status_code, 403)
        demote = self.client.patch(f"/api/users/{self.admin.pk}/", {"role": "student"}, format="json")
        self.assertEqual(demote.status_code, 403)
        deactivate = self.client.patch(f"/api/users/{self.admin.pk}/", {"is_active": False}, format="json")
        self.assertEqual(deactivate.status_code, 403)


# ================================================================ Phase 3 additions
import shutil
import tempfile
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image

from .models import Department

TEST_MEDIA = tempfile.mkdtemp()


def png_upload(name="me.png", content_type="image/png", size=(24, 24)):
    buf = BytesIO()
    Image.new("RGB", size, "teal").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type=content_type)


class RegistrationTests(BaseAPITest):
    def register(self, **extra):
        data = {
            "username": "C250001",
            "password": PASSWORD,
            "first_name": "Nabila",
            "last_name": "Karim",
            "email": "nabila@example.com",
            "role": "student",
        }
        data.update(extra)
        return self.client.post("/api/auth/register/", data, format="json")

    def test_student_can_register_and_sign_in_immediately(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(response.data["pending_approval"])
        self.assertEqual(self.login("C250001", "student").status_code, 200)
        self.assertTrue(User.objects.get(username="C250001").student_profile)

    def test_faculty_registration_waits_for_approval(self):
        response = self.register(username="F2001", role="faculty")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["pending_approval"])
        self.assertEqual(self.login("F2001", "faculty").status_code, 401)
        # an admin approves the account, then the teacher can sign in
        self.sign_in("admin1", "admin")
        pending = User.objects.get(username="F2001")
        self.assertEqual(
            self.client.patch(f"/api/users/{pending.pk}/", {"is_active": True}, format="json").status_code, 200
        )
        self.client.credentials()
        self.assertEqual(self.login("F2001", "faculty").status_code, 200)

    def test_cannot_register_as_admin(self):
        self.assertEqual(self.register(username="evil", role="admin").status_code, 400)

    def test_duplicate_id_and_weak_password_are_rejected(self):
        self.assertEqual(self.register(username="S1").status_code, 400)
        self.assertEqual(self.register(password="123").status_code, 400)

    def test_public_department_list_needs_no_login(self):
        Department.objects.create(code="CSE", name="Computer Science & Engineering")
        response = self.client.get("/api/auth/departments/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["code"], "CSE")


@override_settings(MEDIA_ROOT=TEST_MEDIA)
class ProfilePictureTests(BaseAPITest):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEST_MEDIA, ignore_errors=True)

    def test_upload_replace_and_remove_picture(self):
        self.sign_in("S1", "student")
        up = self.client.patch("/api/auth/me/", {"profile_picture": png_upload()}, format="multipart")
        self.assertEqual(up.status_code, 200, up.data)
        self.assertIn("/media/profiles/", up.data["profile_picture"])
        first = User.objects.get(username="S1").profile_picture.path
        again = self.client.patch("/api/auth/me/", {"profile_picture": png_upload("b.png")}, format="multipart")
        self.assertEqual(again.status_code, 200)
        import os

        self.assertFalse(os.path.exists(first), "the replaced file should be deleted")
        self.assertEqual(self.client.delete("/api/auth/me/picture/").status_code, 204)
        self.assertIsNone(self.client.get("/api/auth/me/").data["profile_picture"])

    def test_every_role_can_upload(self):
        for username, role in [("admin1", "admin"), ("F1", "faculty"), ("S1", "student")]:
            self.client.credentials()
            self.sign_in(username, role)
            r = self.client.patch("/api/auth/me/", {"profile_picture": png_upload()}, format="multipart")
            self.assertEqual(r.status_code, 200, (role, r.data))

    def test_rejects_non_images_and_oversize(self):
        self.sign_in("S1", "student")
        fake = SimpleUploadedFile("x.png", b"not really an image", content_type="image/png")
        self.assertEqual(self.client.patch("/api/auth/me/", {"profile_picture": fake}, format="multipart").status_code, 400)
        buf = BytesIO()
        Image.new("RGB", (8, 8)).save(buf, "GIF")
        gif = SimpleUploadedFile("x.gif", buf.getvalue(), content_type="image/gif")
        self.assertEqual(self.client.patch("/api/auth/me/", {"profile_picture": gif}, format="multipart").status_code, 400)
        with override_settings(MAX_PROFILE_PICTURE_MB=0):
            self.assertEqual(
                self.client.patch("/api/auth/me/", {"profile_picture": png_upload()}, format="multipart").status_code, 400
            )


class StudentAndStaffCrudTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.dept = Department.objects.create(code="CSE", name="Computer Science & Engineering")

    def student_payload(self, **extra):
        data = {
            "username": "C250100",
            "first_name": "Rakib",
            "last_name": "Hasan",
            "email": "rakib@example.com",
            "department": self.dept.pk,
            "password": PASSWORD,
            "batch": 2025,
            "current_semester": 2,
            "guardian_name": "Hasan Ali",
        }
        data.update(extra)
        return data

    def test_admin_full_crud_on_students(self):
        self.sign_in("admin1", "admin")
        created = self.client.post("/api/students/", self.student_payload(), format="json")
        self.assertEqual(created.status_code, 201, created.data)
        sid = created.data["id"]
        self.assertEqual(created.data["current_semester"], 2)
        self.assertEqual(User.objects.get(pk=sid).role, "student")

        self.assertEqual(self.client.get(f"/api/students/{sid}/").data["guardian_name"], "Hasan Ali")
        put = self.client.put(f"/api/students/{sid}/", self.student_payload(first_name="Rakibul", current_semester=3), format="json")
        self.assertEqual(put.status_code, 200, put.data)
        self.assertEqual(put.data["first_name"], "Rakibul")
        patch = self.client.patch(f"/api/students/{sid}/", {"address": "Agrabad, Chattogram"}, format="json")
        self.assertEqual(patch.data["address"], "Agrabad, Chattogram")
        self.assertEqual(self.client.get("/api/students/?department=%d" % self.dept.pk).data["count"], 1)
        self.assertEqual(self.client.get("/api/students/?semester=3").data["count"], 1)
        self.assertEqual(self.client.delete(f"/api/students/{sid}/").status_code, 204)

    def test_faculty_reads_but_cannot_write_students(self):
        self.sign_in("F1", "faculty")
        self.assertEqual(self.client.get("/api/students/").status_code, 200)
        self.assertEqual(self.client.post("/api/students/", self.student_payload(), format="json").status_code, 403)

    def test_student_cannot_use_student_management(self):
        self.sign_in("S1", "student")
        self.assertEqual(self.client.get("/api/students/").status_code, 403)

    def test_admin_manages_employees_with_salary(self):
        self.sign_in("admin1", "admin")
        r = self.client.post(
            "/api/employees/",
            {"username": "F900", "first_name": "Kamrul", "role": "faculty", "password": PASSWORD,
             "designation": "Lecturer", "base_salary": "55000", "allowances": "15000", "deductions": "3000"},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        eid = r.data["id"]
        self.assertEqual(User.objects.get(pk=eid).employee_profile.base_salary, 55000)
        self.assertEqual(self.client.patch(f"/api/employees/{eid}/", {"designation": "Senior Lecturer"}, format="json").data["designation"], "Senior Lecturer")
        self.assertEqual(self.client.delete(f"/api/employees/{self.admin.pk}/").status_code, 403)
        self.assertEqual(self.client.delete(f"/api/employees/{eid}/").status_code, 204)

    def test_department_crud_and_protected_delete(self):
        self.sign_in("admin1", "admin")
        d = self.client.post("/api/departments/", {"code": "BBA", "name": "Business Administration"}, format="json")
        self.assertEqual(d.status_code, 201)
        did = d.data["id"]
        self.assertEqual(self.client.put(f"/api/departments/{did}/", {"code": "BBA", "name": "Business Studies"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(f"/api/departments/{did}/", {"name": "Business Administration"}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/departments/{did}/").status_code, 204)
        self.client.credentials()
        self.sign_in("S1", "student")
        self.assertEqual(self.client.get("/api/departments/").status_code, 200)
        self.assertEqual(self.client.post("/api/departments/", {"code": "X", "name": "X"}, format="json").status_code, 403)

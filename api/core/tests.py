"""Tests for PeerProof's user stories and mis-user stories.

Each test checks one acceptance or mitigation criterion. Run with:
    py manage.py test core
"""
import random
import shutil
import tempfile
from collections import Counter
from datetime import timedelta

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Assignment, Course, Review, Submission, User
from core.services.protection import protect_text, unprotect_text
from core.services.reviewer_assignment import assign_reviewers, plan_assignments

PW = "a-strong-test-password"

# Uploaded test files go to a temporary folder instead of your real uploads folder.
TEST_UPLOADS = tempfile.mkdtemp(prefix="peerproof-test-uploads-")


def tearDownModule():
    shutil.rmtree(TEST_UPLOADS, ignore_errors=True)


# ---------------------------------------------------------------------------
# Shared setup: an instructor, three enrolled students, one outsider, one open assignment
# ---------------------------------------------------------------------------
@override_settings(MEDIA_ROOT=TEST_UPLOADS)
class ApiTestBase(TestCase):
    def setUp(self):
        cache.clear()  # reset login lockouts between tests
        now = timezone.now()
        self.instructor = User.objects.create_user("prof", "prof@x.edu", PW, role=User.INSTRUCTOR)
        self.alice = User.objects.create_user("alice", "alice@x.edu", PW, first_name="Alice", last_name="A")
        self.bob = User.objects.create_user("bob", "bob@x.edu", PW, first_name="Bob", last_name="B")
        self.carol = User.objects.create_user("carol", "carol@x.edu", PW)
        self.outsider = User.objects.create_user("eve", "eve@x.edu", PW)
        self.course = Course.objects.create(code="CYBR 8470", name="Secure Web", instructor=self.instructor)
        self.course.students.set([self.alice, self.bob, self.carol])
        self.asg = Assignment.objects.create(
            course=self.course, title="Open",
            submission_due=now + timedelta(days=1), review_due=now + timedelta(days=2),
        )

    def client_for(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def upload(self, user, name="code.py", content=b"print('hi')\nx = 1\n"):
        f = SimpleUploadedFile(name, content)
        return self.client_for(user).post(
            f"/api/assignments/{self.asg.id}/submit/", {"file": f}, format="multipart"
        )


# ---------------------------------------------------------------------------
# Protection Service (user story: protected submission)
# ---------------------------------------------------------------------------
class ProtectionTests(TestCase):
    def test_protected_text_is_different_but_reversible(self):
        original = 'password = request.POST["password"]\nif user.password == password:'
        protected = protect_text(original)
        self.assertNotEqual(protected, original)
        self.assertNotIn("password", protected)
        self.assertEqual(protected.count("\n"), original.count("\n"))  # line numbers still match
        self.assertEqual(unprotect_text(protected), original)          # nothing is lost


# ---------------------------------------------------------------------------
# Reviewer Assignment Service (user story: automatic reviewer assignment)
# ---------------------------------------------------------------------------
class ReviewerAssignmentTests(TestCase):
    def test_never_self_and_even_load(self):
        """Try every class size from 2 to 11 and 1 to 3 reviewers each."""
        for n in range(2, 12):
            for k in range(1, 4):
                pairs = plan_assignments(range(n), k, random.Random(n * 10 + k))
                kk = min(k, n - 1)
                self.assertTrue(all(a != r for a, r in pairs), "a student reviewed their own work")
                self.assertEqual(Counter(r for _, r in pairs), Counter({i: kk for i in range(n)}))
                self.assertEqual(Counter(a for a, _ in pairs), Counter({i: kk for i in range(n)}))
                self.assertEqual(len(set(pairs)), len(pairs), "duplicate reviewer for a submission")

    def test_single_submission_gets_no_reviewers(self):
        self.assertEqual(plan_assignments([1], 2), [])


class AssignReviewersApiTests(ApiTestBase):
    def test_assign_reviewers_creates_reviews_once(self):
        for u in (self.alice, self.bob, self.carol):
            self.upload(u)
        self.assertEqual(assign_reviewers(self.asg, random.Random(1)), 6)  # 3 students x 2 reviewers
        self.assertEqual(assign_reviewers(self.asg), 0)                    # second run does nothing
        self.assertEqual(Review.objects.count(), 6)
        for r in Review.objects.select_related("submission"):
            self.assertNotEqual(r.reviewer_id, r.submission.author_id)

    def test_instructor_can_trigger_assignment(self):
        for u in (self.alice, self.bob):
            self.upload(u)
        r = self.client_for(self.instructor).post(f"/api/assignments/{self.asg.id}/assign-reviewers/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["reviews_created"], 2)

    def test_student_cannot_trigger_assignment(self):
        r = self.client_for(self.alice).post(f"/api/assignments/{self.asg.id}/assign-reviewers/")
        self.assertEqual(r.status_code, 403)

    def test_reviewers_assigned_automatically_after_due_date(self):
        for u in (self.alice, self.bob):
            self.upload(u)
        self.asg.submission_due = timezone.now() - timedelta(minutes=1)
        self.asg.save()
        self.client_for(self.alice).get("/api/assignments/")  # loading the dashboard triggers it
        self.assertEqual(Review.objects.count(), 2)


# ---------------------------------------------------------------------------
# Auth Controller (user story: login; mis-user stories: password guessing, CSRF)
# ---------------------------------------------------------------------------
class AuthTests(ApiTestBase):
    def test_successful_login(self):
        r = APIClient().post("/api/auth/login/", {"username": "alice", "password": PW}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["role"], "student")

    def test_lockout_after_five_failures(self):
        c = APIClient()
        for i in range(4):
            r = c.post("/api/auth/login/", {"username": "alice", "password": "wrong"}, format="json")
            self.assertEqual(r.status_code, 400)
            self.assertEqual(r.data["detail"], "Invalid username or password.")
            self.assertEqual(r.data["attempts_left"], 4 - i)
        r = c.post("/api/auth/login/", {"username": "alice", "password": "wrong"}, format="json")
        self.assertEqual(r.status_code, 403)
        # Even the correct password is refused while locked.
        r = c.post("/api/auth/login/", {"username": "alice", "password": PW}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_unknown_username_gets_same_message(self):
        r = APIClient().post("/api/auth/login/", {"username": "nobody", "password": "x"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["detail"], "Invalid username or password.")

    def test_passwords_are_hashed(self):
        self.assertNotEqual(self.alice.password, PW)
        self.assertTrue(self.alice.password.startswith("pbkdf2_sha256$"))

    def test_endpoints_require_login(self):
        r = APIClient().get("/api/assignments/")
        self.assertEqual(r.status_code, 403)

    def test_csrf_enforced_for_session_logins(self):
        c = APIClient(enforce_csrf_checks=True)
        c.login(username="prof", password=PW)
        r = c.post("/api/assignments/", {}, format="json")
        self.assertEqual(r.status_code, 403)


# ---------------------------------------------------------------------------
# Assignment Controller (user stories: create assignment, see enrolled assignments;
# mis-user story: accessing instructor pages)
# ---------------------------------------------------------------------------
class AssignmentTests(ApiTestBase):
    def assignment_data(self, **overrides):
        now = timezone.now()
        data = {
            "course": self.course.id, "title": "New", "instructions": "Do it",
            "submission_type": "code",
            "submission_due": (now + timedelta(days=1)).isoformat(),
            "review_due": (now + timedelta(days=3)).isoformat(),
            "reviewers_per_submission": 2,
        }
        data.update(overrides)
        return data

    def test_instructor_can_create_assignment(self):
        r = self.client_for(self.instructor).post("/api/assignments/", self.assignment_data(), format="json")
        self.assertEqual(r.status_code, 201)

    def test_review_due_must_be_after_submission_due(self):
        now = timezone.now()
        bad = self.assignment_data(
            submission_due=(now + timedelta(days=3)).isoformat(),
            review_due=(now + timedelta(days=1)).isoformat(),
        )
        r = self.client_for(self.instructor).post("/api/assignments/", bad, format="json")
        self.assertEqual(r.status_code, 400)

    def test_reviewer_count_is_limited(self):
        r = self.client_for(self.instructor).post(
            "/api/assignments/", self.assignment_data(reviewers_per_submission=50), format="json"
        )
        self.assertEqual(r.status_code, 400)

    def test_student_cannot_create_assignment(self):
        r = self.client_for(self.alice).post("/api/assignments/", self.assignment_data(), format="json")
        self.assertEqual(r.status_code, 403)

    def test_instructor_cannot_add_to_another_instructors_course(self):
        other = User.objects.create_user("prof2", "prof2@x.edu", PW, role=User.INSTRUCTOR)
        r = self.client_for(other).post("/api/assignments/", self.assignment_data(), format="json")
        self.assertEqual(r.status_code, 403)

    def test_student_sees_enrolled_assignments(self):
        r = self.client_for(self.alice).get("/api/assignments/")
        self.assertEqual([a["title"] for a in r.data], ["Open"])
        self.assertIsNone(r.data[0]["submission_id"])

    def test_outsider_sees_no_assignments(self):
        r = self.client_for(self.outsider).get("/api/assignments/")
        self.assertEqual(r.data, [])

    def test_outsider_cannot_open_assignment_by_id(self):
        r = self.client_for(self.outsider).get(f"/api/assignments/{self.asg.id}/")
        self.assertEqual(r.status_code, 403)

    def test_student_cannot_list_courses(self):
        r = self.client_for(self.alice).get("/api/courses/")
        self.assertEqual(r.status_code, 403)


# ---------------------------------------------------------------------------
# Submission Controller (user story: upload; mis-user story: harmful file upload)
# ---------------------------------------------------------------------------
class UploadTests(ApiTestBase):
    def test_upload_saves_protected_copy(self):
        r = self.upload(self.alice)
        self.assertEqual(r.status_code, 201)
        sub = Submission.objects.get(author=self.alice)
        self.assertNotEqual(sub.protected_text, sub.original_text())
        self.assertEqual(len(sub.anon_id), 2)

    def test_status_shows_submitted_on_dashboard(self):
        self.upload(self.alice)
        r = self.client_for(self.alice).get("/api/assignments/")
        self.assertIsNotNone(r.data[0]["submission_id"])

    def test_reupload_replaces_and_keeps_anon_id(self):
        self.upload(self.alice)
        first_id = Submission.objects.get(author=self.alice).anon_id
        self.upload(self.alice, content=b"x = 2\n")
        self.assertEqual(Submission.objects.filter(author=self.alice).count(), 1)
        self.assertEqual(Submission.objects.get(author=self.alice).anon_id, first_id)

    def test_rejects_disallowed_file_type(self):
        r = self.upload(self.alice, name="grades_fix.exe", content=b"MZ\x00\x00")
        self.assertEqual(r.status_code, 400)
        self.assertIn("File type not allowed", str(r.data))

    def test_rejects_binary_disguised_as_code(self):
        r = self.upload(self.alice, name="sneaky.py", content=b"MZ\x90\x00\x03\x00\xff\xfe")
        self.assertEqual(r.status_code, 400)

    def test_rejects_missing_file(self):
        r = self.client_for(self.alice).post(f"/api/assignments/{self.asg.id}/submit/", {}, format="multipart")
        self.assertEqual(r.status_code, 400)

    def test_rejects_upload_after_due_date(self):
        self.asg.submission_due = timezone.now() - timedelta(minutes=1)
        self.asg.save()
        self.assertEqual(self.upload(self.alice).status_code, 400)

    def test_not_enrolled_cannot_upload(self):
        self.assertEqual(self.upload(self.outsider).status_code, 403)

    def test_instructor_cannot_upload(self):
        self.assertEqual(self.upload(self.instructor).status_code, 403)
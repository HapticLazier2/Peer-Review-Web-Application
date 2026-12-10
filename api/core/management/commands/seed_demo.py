"""Loads a demo class with assignments in every state, so PeerProof can be tried right away.

    python manage.py seed_demo

Safe to run more than once: if the demo instructor already exists, it does nothing.
All demo accounts use the password in the DEMO_PASSWORD environment variable
(default "peerproof-demo").
"""
import os
from datetime import timedelta

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.models import Assignment, Comment, Course, Review, Submission, User
from core.services.protection import protect_text

STUDENTS = [
    ("jsmith", "Jane", "Smith"),
    ("akim", "Alex", "Kim"),
    ("jlee", "Jordan", "Lee"),
    ("spatel", "Sam", "Patel"),
]

LOGIN_CODE = '''def login(request):
    username = request.POST["username"]
    password = request.POST["password"]
    user = User.objects.get(username=username)
    if user.password == password:
        request.session["user"] = user.id
        return redirect("/dashboard")
    return render(request, "login.html",
                  {"error": "Wrong password"})
'''

SETTINGS_CODE = '''DEBUG = True
SECRET_KEY = "abc123"
ALLOWED_HOSTS = ["*"]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": "db.sqlite3",
    }
}
'''


def make_submission(assignment, author, anon_id, text):
    sub = Submission(
        assignment=assignment, author=author, anon_id=anon_id,
        original_name="submission.py", protected_text=protect_text(text),
    )
    sub.file.save(f"demo-{assignment.id}-{author.id}.txt", ContentFile(text.encode()), save=False)
    sub.save()
    return sub


def comment(review, start, end, body):
    return Comment.objects.create(review=review, author=review.reviewer, start_line=start, end_line=end, body=body)


class Command(BaseCommand):
    help = "Load demo users, a class and sample assignments in every state."

    @transaction.atomic
    def handle(self, *args, **options):
        if User.objects.filter(username="psmith").exists():
            self.stdout.write("Demo data already loaded.")
            return

        password = os.environ.get("DEMO_PASSWORD", "peerproof-demo")
        now = timezone.now()

        instructor = User.objects.create_user(
            "psmith", "psmith@example.edu", password,
            first_name="Pat", last_name="Smith", role=User.INSTRUCTOR,
        )
        s = {
            u: User.objects.create_user(u, f"{u}@example.edu", password, first_name=f, last_name=l)
            for u, f, l in STUDENTS
        }
        course = Course.objects.create(code="CYBR 8470", name="Secure Web App Development", instructor=instructor)
        course.students.set(s.values())

        # Lab 1: closed, reviews finished. jsmith has feedback to read.
        lab1 = Assignment.objects.create(
            course=course, title="Lab 1: Settings",
            instructions="Configure a Django project so it is safe to deploy.",
            submission_due=now - timedelta(days=10), review_due=now + timedelta(days=3),
            reviewers_assigned=True,
        )
        subs1 = {u: make_submission(lab1, s[u], aid, SETTINGS_CODE)
                 for u, aid in [("jsmith", "F4"), ("akim", "B3"), ("jlee", "K8")]}
        r = Review.objects.create(submission=subs1["jsmith"], reviewer=s["akim"],
                                  status=Review.SUBMITTED, submitted_at=now)
        comment(r, 1, 2, "DEBUG should be False in production, and the secret key is hard-coded. "
                         "Load it from an environment variable instead.")
        r = Review.objects.create(submission=subs1["jsmith"], reviewer=s["jlee"],
                                  status=Review.SUBMITTED, submitted_at=now)
        comment(r, 3, 3, "Allowing every host lets anyone point a domain at your server. List only the hosts you use.")
        r = Review.objects.create(submission=subs1["akim"], reviewer=s["jsmith"],
                                  status=Review.SUBMITTED, submitted_at=now)
        comment(r, 1, 1, "DEBUG = True will show stack traces to visitors.")
        r = Review.objects.create(submission=subs1["jlee"], reviewer=s["jsmith"],
                                  status=Review.SUBMITTED, submitted_at=now)
        comment(r, 2, 2, "Hard-coded secret key.")

        # Lab 2: closed, reviewers assigned. jsmith has one review to start and one in progress.
        lab2 = Assignment.objects.create(
            course=course, title="Lab 2: Authentication",
            instructions="Write a login view for a Django app.",
            submission_due=now - timedelta(days=1), review_due=now + timedelta(days=5),
            reviewers_assigned=True,
        )
        subs2 = {u: make_submission(lab2, s[u], aid, LOGIN_CODE)
                 for u, aid in [("jlee", "A7"), ("spatel", "C2"), ("jsmith", "D5"), ("akim", "E9")]}
        Review.objects.create(submission=subs2["jlee"], reviewer=s["jsmith"])
        r = Review.objects.create(submission=subs2["spatel"], reviewer=s["jsmith"], status=Review.IN_PROGRESS)
        comment(r, 4, 5, "get() crashes if the user does not exist, and the password is compared in plain text.")
        r = Review.objects.create(submission=subs2["jsmith"], reviewer=s["akim"],
                                  status=Review.SUBMITTED, submitted_at=now)
        comment(r, 9, 9, "This message tells an attacker the username was valid. Use one generic error.")
        Review.objects.create(submission=subs2["akim"], reviewer=s["spatel"])

        # Lab 3: open for uploads.
        Assignment.objects.create(
            course=course, title="Lab 3: Input Validation",
            instructions="Write a form handler that validates user input before saving it. Submit your code file.",
            submission_due=now + timedelta(days=7), review_due=now + timedelta(days=14),
        )

        self.stdout.write(self.style.SUCCESS(
            "Demo data loaded. Instructor: psmith. Students: jsmith, akim, jlee, spatel. "
            "Password: the DEMO_PASSWORD setting (default peerproof-demo)."
        ))
"""Submission Controller: upload a submission, and the author's feedback view."""
import os
import random
import string

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from core.models import Assignment, Review, Submission
from core.permissions import is_course_instructor, require_enrolled
from core.services.protection import protect_text
from core.views.common import serialize_thread


def _new_anon_id(assignment):
    """A random ID like "A7", unique within this assignment."""
    used = set(assignment.submissions.values_list("anon_id", flat=True))
    while True:
        candidate = random.choice(string.ascii_uppercase) + random.choice("123456789")
        if candidate not in used:
            return candidate


def validate_upload(f):
    """Mis-user story: harmful file upload. Allow-listed text files under the size limit only."""
    if f is None:
        raise ValidationError({"file": "Choose a file to upload."})
    ext = os.path.splitext(f.name)[1].lower()
    if ext not in settings.UPLOAD_ALLOWED_EXTENSIONS:
        raise ValidationError(
            {"file": f"File type not allowed. Allowed: {', '.join(settings.UPLOAD_ALLOWED_EXTENSIONS)}"}
        )
    if f.size > settings.UPLOAD_MAX_BYTES:
        raise ValidationError({"file": "File is larger than 10 MB."})
    raw = f.read()
    f.seek(0)
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise ValidationError({"file": "File must be a UTF-8 text file."})
    if "\x00" in text:
        raise ValidationError({"file": "File must be a text file."})
    return text


@api_view(["POST"])
def submit(request, pk):
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=pk)
    user = request.user
    if user.is_instructor:
        raise PermissionDenied("Instructors do not submit assignments.")
    require_enrolled(user, assignment.course)
    if timezone.now() >= assignment.submission_due:
        raise ValidationError({"file": "The due date has passed, so uploads are closed."})

    f = request.FILES.get("file")
    text = validate_upload(f)
    original_name = os.path.basename(f.name)[:255]
    # Store under a random name; the original file name is kept only as metadata.
    f.name = f"{assignment.id}-{user.id}-{random.getrandbits(48):x}.txt"

    sub = Submission.objects.filter(assignment=assignment, author=user).first()
    if sub is None:
        sub = Submission(assignment=assignment, author=user, anon_id=_new_anon_id(assignment))
    elif sub.file:
        sub.file.delete(save=False)
    sub.file = f
    sub.original_name = original_name
    sub.protected_text = protect_text(text)
    sub.save()
    return Response({"id": sub.id, "status": "Submitted"}, status=201)


@api_view(["GET"])
def feedback(request, pk):
    """Author's view of their own submission and the submitted reviews on it."""
    sub = get_object_or_404(Submission.objects.select_related("assignment__course"), pk=pk)
    user = request.user
    if sub.author_id != user.id and not is_course_instructor(user, sub.assignment.course):
        raise PermissionDenied("You do not have access to this submission.")

    reviews = list(sub.reviews.filter(status=Review.SUBMITTED).order_by("id"))
    labels = {r.id: f"Reviewer {i + 1}" for i, r in enumerate(reviews)}
    return Response({
        "id": sub.id,
        "assignment": sub.assignment.title,
        "course": sub.assignment.course.code,
        "lines": sub.original_text().split("\n"),
        "reviews": [
            {"id": r.id, "label": labels[r.id],
             "comments": serialize_thread(r, user, reviewer_label=labels[r.id])}
            for r in reviews
        ],
    })
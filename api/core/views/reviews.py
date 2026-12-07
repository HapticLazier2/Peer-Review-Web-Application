"""Review Controller: assigned reviews, highlights and comments, replies, submitting."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from core.models import Assignment, Comment, Review
from core.permissions import is_course_instructor, require_can_view_review
from core.services.reviewer_assignment import assign_if_due
from core.views.common import serialize_thread

MAX_COMMENT = 5000


def _locked(review):
    return timezone.now() >= review.submission.assignment.review_due


def _get_review(pk):
    return get_object_or_404(
        Review.objects.select_related(
            "submission__assignment__course", "submission__author", "reviewer"
        ),
        pk=pk,
    )


@api_view(["GET"])
def my_reviews(request):
    """Reviews assigned to the current student. Shows anonymous IDs, never author names."""
    assign_if_due(Assignment.objects.filter(course__students=request.user))
    reviews = Review.objects.filter(reviewer=request.user).select_related("submission__assignment")
    data = []
    for r in reviews:
        data.append({
            "id": r.id,
            "submission": f"Submission #{r.submission.anon_id}",
            "assignment": r.submission.assignment.title,
            "review_due": r.submission.assignment.review_due,
            "status": r.status,
            "comment_count": r.comments.filter(parent__isnull=True).count(),
            "locked": _locked(r),
        })
    return Response(data)


@api_view(["GET"])
def review_detail(request, pk):
    review = _get_review(pk)
    user = request.user
    require_can_view_review(user, review)
    sub = review.submission
    is_instructor = is_course_instructor(user, sub.assignment.course)

    if review.reviewer_id == user.id:
        # Reviewers only ever receive the protected version (mis-user story: bypassing protection).
        lines = sub.protected_text.split("\n")
    else:
        lines = sub.original_text().split("\n")

    return Response({
        "id": review.id,
        "submission": f"Submission #{sub.anon_id}",
        "assignment": sub.assignment.title,
        "review_due": sub.assignment.review_due,
        "status": review.status,
        "locked": _locked(review),
        "is_reviewer": review.reviewer_id == user.id,
        "reviewer": (review.reviewer.get_full_name() or review.reviewer.username) if is_instructor else None,
        "submitted_at": review.submitted_at,
        "lines": lines,
        "comments": serialize_thread(review, user),
    })


@api_view(["POST"])
def add_comment(request, pk):
    review = _get_review(pk)
    user = request.user
    sub = review.submission

    body = request.data.get("body")
    body = body.strip() if isinstance(body, str) else ""
    if not body:
        raise ValidationError({"body": "Write a comment first."})
    if len(body) > MAX_COMMENT:
        raise ValidationError({"body": f"Comments are limited to {MAX_COMMENT} characters."})

    parent_id = request.data.get("parent")
    if parent_id:
        # A reply: the reviewer, or the author once the review is submitted.
        parent = get_object_or_404(Comment, pk=parent_id, review=review)
        is_author = sub.author_id == user.id and review.status == Review.SUBMITTED
        if review.reviewer_id != user.id and not is_author:
            raise PermissionDenied("You cannot reply to this comment.")
        if review.reviewer_id == user.id and _locked(review):
            raise PermissionDenied("This review is locked after the review due date.")
        Comment.objects.create(review=review, author=user, parent=parent, body=body)
    else:
        # A new highlight and comment: the reviewer only, before the review due date.
        if review.reviewer_id != user.id:
            raise PermissionDenied("Only the assigned reviewer can add highlights.")
        if _locked(review):
            raise PermissionDenied("This review is locked after the review due date.")
        line_count = len(sub.protected_text.split("\n"))
        try:
            start = int(request.data.get("start_line"))
            end = int(request.data.get("end_line", start))
        except (TypeError, ValueError):
            raise ValidationError({"start_line": "Select the lines this comment is about."})
        if not (1 <= start <= end <= line_count):
            raise ValidationError({"start_line": "Selected lines are out of range."})
        Comment.objects.create(review=review, author=user, start_line=start, end_line=end, body=body)
        if review.status == Review.NOT_STARTED:
            review.status = Review.IN_PROGRESS
            review.save(update_fields=["status"])

    return Response({"comments": serialize_thread(review, user)}, status=201)


@api_view(["POST"])
def submit_review(request, pk):
    review = _get_review(pk)
    if review.reviewer_id != request.user.id:
        raise PermissionDenied("Only the assigned reviewer can submit this review.")
    if _locked(review):
        raise PermissionDenied("This review is locked after the review due date.")
    if review.status == Review.SUBMITTED:
        return Response({"status": review.status})
    # Mis-user story: lazy reviewer. At least one comment attached to highlighted lines.
    if not review.comments.filter(parent__isnull=True, start_line__isnull=False).exists():
        raise ValidationError({"detail": "Add at least one comment on highlighted lines before submitting."})
    review.status = Review.SUBMITTED
    review.submitted_at = timezone.now()
    review.save(update_fields=["status", "submitted_at"])
    return Response({"status": review.status})
"""Reviewer Assignment Service.

Assigns each submission a set number of reviewers so that:
* nobody reviews their own submission,
* reviews are spread evenly (everyone reviews the same number),
* students cannot choose what they review (the order is shuffled).

Algorithm: shuffle the authors into a circle; the author at position i is reviewed
by the next k authors in the circle. Each author therefore reviews exactly k others.
"""
import random

from django.db import transaction
from django.utils import timezone

from core.models import Review


def plan_assignments(author_ids, reviewers_per_submission, rng=None):
    """Return a list of (author_id, reviewer_id) pairs. Pure function, easy to test."""
    rng = rng or random.Random()
    authors = list(author_ids)
    rng.shuffle(authors)
    n = len(authors)
    k = min(reviewers_per_submission, max(n - 1, 0))
    pairs = []
    for i, author in enumerate(authors):
        for step in range(1, k + 1):
            pairs.append((author, authors[(i + step) % n]))
    return pairs


@transaction.atomic
def assign_reviewers(assignment, rng=None):
    if assignment.reviewers_assigned:
        return 0
    submissions = {s.author_id: s for s in assignment.submissions.all()}
    pairs = plan_assignments(submissions.keys(), assignment.reviewers_per_submission, rng)
    for author_id, reviewer_id in pairs:
        Review.objects.get_or_create(submission=submissions[author_id], reviewer_id=reviewer_id)
    assignment.reviewers_assigned = True
    assignment.save(update_fields=["reviewers_assigned"])
    return len(pairs)


def assign_if_due(assignments):
    """Automatically assign reviewers once the submission due date has passed."""
    now = timezone.now()
    for assignment in assignments:
        if not assignment.reviewers_assigned and assignment.submission_due <= now:
            assign_reviewers(assignment)
"""Shared helper: turns a review's comments into JSON, hiding names students may not see."""


def display_name(user):
    return user.get_full_name() or user.username


def _label(comment_author, viewer, review, reviewer_label):
    """Who wrote a comment, as the viewer is allowed to see it.

    Students never see another student's real name (mis-user story: finding the
    reviewer). The course instructor sees real names.
    """
    submission = review.submission
    if comment_author.id == viewer.id:
        return "You"
    if viewer.is_instructor and submission.assignment.course.instructor_id == viewer.id:
        return display_name(comment_author)
    if comment_author.id == submission.author_id:
        return "Author"
    if comment_author.id == review.reviewer_id:
        return reviewer_label
    return "Instructor"


def serialize_thread(review, viewer, reviewer_label="Reviewer"):
    comments = list(review.comments.select_related("author").all())
    by_parent = {}
    for c in comments:
        by_parent.setdefault(c.parent_id, []).append(c)

    def one(c):
        return {
            "id": c.id,
            "who": _label(c.author, viewer, review, reviewer_label),
            "start_line": c.start_line,
            "end_line": c.end_line,
            # Plain text. The front end shows it as text, never as HTML.
            "body": c.body,
            "created_at": c.created_at,
            "replies": [one(r) for r in by_parent.get(c.id, [])],
        }

    return [one(c) for c in by_parent.get(None, [])]
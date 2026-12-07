from django.urls import path

from core.views import assignments, auth, reviews, submissions

urlpatterns = [
    path("auth/csrf/", auth.csrf),
    path("auth/login/", auth.login_view),
    path("auth/logout/", auth.logout_view),
    path("auth/me/", auth.me),
    path("courses/", assignments.course_list),
    path("assignments/", assignments.assignment_list),
    path("assignments/<int:pk>/", assignments.assignment_detail),
    path("assignments/<int:pk>/submit/", submissions.submit),
    path("assignments/<int:pk>/assign-reviewers/", assignments.assign_reviewers_now),
    path("assignments/<int:pk>/reviews/", assignments.review_overview),
    path("submissions/<int:pk>/feedback/", submissions.feedback),
    path("reviews/", reviews.my_reviews),
    path("reviews/<int:pk>/", reviews.review_detail),
    path("reviews/<int:pk>/comments/", reviews.add_comment),
    path("reviews/<int:pk>/submit/", reviews.submit_review),
]
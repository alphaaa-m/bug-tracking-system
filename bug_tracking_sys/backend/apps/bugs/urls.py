from django.urls import path

from .views import (
    AttachmentDownloadView,
    BugAttachmentListCreateView,
    BugDetailView,
    BugFilterOptionsView,
    BugListCreateView,
    DuplicateCheckView,
)

app_name = "bugs"

urlpatterns = [
    path("bugs/", BugListCreateView.as_view(), name="bug-list"),
    path(
        "bugs/filter-options/",
        BugFilterOptionsView.as_view(),
        name="bug-filter-options",
    ),
    path(
        "bugs/check-duplicates/",
        DuplicateCheckView.as_view(),
        name="bug-check-duplicates",
    ),
    path("bugs/<int:pk>/", BugDetailView.as_view(), name="bug-detail"),
    path(
        "bugs/<int:pk>/attachments/",
        BugAttachmentListCreateView.as_view(),
        name="bug-attachment-list",
    ),
    path(
        "bugs/<int:pk>/attachments/<int:attachment_id>/download/",
        AttachmentDownloadView.as_view(),
        name="attachment-download",
    ),
]

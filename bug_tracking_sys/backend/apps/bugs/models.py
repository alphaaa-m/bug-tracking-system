"""Bug and attachment models (Phase 4)."""

import uuid
from pathlib import PurePosixPath

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models import Q

from apps.projects.models import Module


class Severity(models.TextChoices):
    CRITICAL = "critical", "Critical"
    HIGH = "high", "High"
    MEDIUM = "medium", "Medium"
    LOW = "low", "Low"


class Priority(models.TextChoices):
    URGENT = "urgent", "Urgent"
    HIGH = "high", "High"
    MEDIUM = "medium", "Medium"
    LOW = "low", "Low"


class BugStatus(models.TextChoices):
    """Status values defined by the PRD.

    Phase 4 only assigns the initial ``New`` status. Status transitions and
    triage outcomes are intentionally implemented in Phase 5.
    """

    NEW = "new", "New"
    ASSIGNED = "assigned", "Assigned"
    IN_PROGRESS = "in_progress", "In Progress"
    FIXED = "fixed", "Fixed"
    VERIFIED = "verified", "Verified"
    CLOSED = "closed", "Closed"
    REOPENED = "reopened", "Reopened"
    DUPLICATE = "duplicate", "Duplicate"
    REJECTED = "rejected", "Rejected"


class SourceType(models.TextChoices):
    MANUAL = "manual", "Manual"
    AUTO = "auto", "Automated"


def format_bug_id(pk: int) -> str:
    """Build the stable, human-readable bug ID from the database primary key."""

    return f"BUG-{int(pk):06d}"


class Bug(models.Model):
    """A manually reported (or later automatically generated) bug."""

    bug_id = models.CharField(max_length=32, unique=True, editable=False, blank=True)
    title = models.CharField(max_length=255)
    description = models.TextField()
    steps_to_reproduce = models.TextField()
    expected_result = models.TextField()
    actual_result = models.TextField()
    severity = models.CharField(max_length=16, choices=Severity.choices)
    priority = models.CharField(max_length=16, choices=Priority.choices)
    status = models.CharField(
        max_length=20,
        choices=BugStatus.choices,
        default=BugStatus.NEW,
    )
    environment = models.TextField()
    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.CASCADE,
        related_name="bugs",
    )
    module = models.ForeignKey(
        "projects.Module",
        on_delete=models.PROTECT,
        related_name="bugs",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="bugs_reported",
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bugs_assigned",
    )
    source_type = models.CharField(
        max_length=10,
        choices=SourceType.choices,
        default=SourceType.MANUAL,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(severity__in=Severity.values),
                name="bugs_bug_severity_valid",
            ),
            models.CheckConstraint(
                condition=Q(priority__in=Priority.values),
                name="bugs_bug_priority_valid",
            ),
            models.CheckConstraint(
                condition=Q(status__in=BugStatus.values),
                name="bugs_bug_status_valid",
            ),
            models.CheckConstraint(
                condition=Q(source_type__in=SourceType.values),
                name="bugs_bug_source_type_valid",
            ),
        ]
        indexes = [
            models.Index(
                fields=["project", "status"], name="bugs_bug_project_status_idx"
            ),
            models.Index(
                fields=["project", "severity"], name="bugs_bug_project_severity_idx"
            ),
            models.Index(fields=["module"], name="bugs_bug_module_idx"),
            models.Index(fields=["status"], name="bugs_bug_status_idx"),
            models.Index(fields=["severity"], name="bugs_bug_severity_idx"),
            models.Index(fields=["priority"], name="bugs_bug_priority_idx"),
            models.Index(fields=["reporter"], name="bugs_bug_reporter_idx"),
            models.Index(fields=["assignee"], name="bugs_bug_assignee_idx"),
            models.Index(fields=["created_at"], name="bugs_bug_created_at_idx"),
            models.Index(fields=["title"], name="bugs_bug_title_idx"),
        ]

    def clean(self):
        super().clean()
        errors = {}
        for field, label in (
            ("title", "Title"),
            ("description", "Description"),
            ("steps_to_reproduce", "Steps to reproduce"),
            ("expected_result", "Expected result"),
            ("actual_result", "Actual result"),
            ("environment", "Environment"),
        ):
            if not (getattr(self, field) or "").strip():
                errors[field] = f"{label} is required."
        if self.module_id and self.project_id:
            module_project_id = (
                Module.objects.filter(pk=self.module_id)
                .values_list("project_id", flat=True)
                .first()
            )
            if module_project_id is not None and module_project_id != self.project_id:
                errors["module"] = (
                    "Selected module does not belong to the selected project."
                )
        if errors:
            raise ValidationError(errors)

    def _validate_module_project(self):
        if self.module_id is None or self.project_id is None:
            return
        module_project_id = (
            Module.objects.filter(pk=self.module_id)
            .values_list("project_id", flat=True)
            .first()
        )
        if module_project_id is None:
            raise ValidationError({"module": ["Selected module does not exist."]})
        if module_project_id != self.project_id:
            raise ValidationError(
                {"module": ["Selected module does not belong to the selected project."]}
            )

    def save(self, *args, **kwargs):
        self._validate_module_project()

        if self.bug_id:
            return super().save(*args, **kwargs)

        # Insert with a unique temporary placeholder, then derive the public ID
        # from the database-generated primary key inside the same transaction.
        # Primary keys are allocated atomically by PostgreSQL, so concurrent
        # requests can never produce duplicate bug IDs.
        with transaction.atomic():
            # Fits within max_length=32; the real ID is written below.
            self.bug_id = f"TMP-{uuid.uuid4().hex[:28]}"
            super().save(*args, **kwargs)
            generated_id = format_bug_id(self.pk)
            type(self).objects.filter(pk=self.pk).update(bug_id=generated_id)
            self.bug_id = generated_id

    def __str__(self) -> str:
        return f"{self.bug_id} {self.title}"


def attachment_upload_path(instance, filename: str) -> str:
    """Return a safe, server-controlled storage path for an attachment.

    Client-supplied directories are never used; only a sanitized basename is
    kept and nested under the bug's public ID.
    """

    safe_name = PurePosixPath(str(filename).replace("\\", "/")).name
    safe_name = "".join(
        char for char in safe_name if char.isalnum() or char in {".", "_", "-"}
    ).strip(".")
    if not safe_name:
        safe_name = f"{uuid.uuid4().hex}.bin"
    bug_segment = instance.bug.bug_id if instance.bug_id else "unassigned"
    return f"bug_attachments/{bug_segment}/{safe_name}"


class Attachment(models.Model):
    """A validated file attached to a bug. Files live in configured storage."""

    bug = models.ForeignKey(
        Bug,
        on_delete=models.CASCADE,
        related_name="attachments",
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bug_attachments_uploaded",
    )
    original_filename = models.CharField(max_length=255)
    stored_filename = models.CharField(max_length=255)
    file = models.FileField(
        upload_to=attachment_upload_path,
        max_length=500,
    )
    content_type = models.CharField(max_length=100)
    file_size = models.PositiveBigIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["bug"], name="bugs_attachment_bug_idx"),
        ]

    @property
    def file_path(self) -> str:
        """Storage-relative path managed by Django's configured storage."""

        return self.file.name if self.file else ""

    def __str__(self) -> str:
        return f"{self.original_filename} ({self.bug.bug_id})"

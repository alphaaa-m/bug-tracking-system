"""Project, project membership, and module models (Phase 3)."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Lower


class ProjectRole(models.TextChoices):
    """Project-level responsibilities for members.

    Administrator is intentionally not a project role: system-level
    Administrator privileges must never be granted through project membership.
    """

    MEMBER = "member", "Member"
    TESTER = "tester", "Tester"
    DEVELOPER = "developer", "Developer"
    TEAM_LEAD = "team_lead", "Team Lead"
    MANAGER = "manager", "Manager"


class Project(models.Model):
    """A software project that organizes modules and (in later phases) bugs."""

    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    project_key = models.CharField(max_length=50)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="projects_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                Lower("project_key"),
                name="projects_project_key_ci_unique",
                violation_error_message="A project with this key already exists.",
            ),
            models.CheckConstraint(
                condition=Q(end_date__isnull=True) | Q(end_date__gte=F("start_date")),
                name="projects_project_end_date_gte_start_date",
                violation_error_message="End date cannot be earlier than start date.",
            ),
        ]
        indexes = [
            models.Index(fields=["name"], name="projects_project_name_idx"),
        ]

    def clean(self):
        super().clean()
        errors = {}
        if self.end_date and self.start_date and self.end_date < self.start_date:
            errors["end_date"] = "End date cannot be earlier than start date."
        if not (self.name or "").strip():
            errors["name"] = "Project name is required."
        if not (self.project_key or "").strip():
            errors["project_key"] = "Project key is required."
        if errors:
            raise ValidationError(errors)

    def __str__(self) -> str:
        return f"{self.name} ({self.project_key})"


class ProjectMembership(models.Model):
    """Associates an existing user account with a project and a project role."""

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_memberships",
    )
    project_role = models.CharField(
        max_length=20,
        choices=ProjectRole.choices,
        default=ProjectRole.MEMBER,
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="project_memberships_added",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user"],
                name="projects_membership_project_user_unique",
                violation_error_message="This user is already a member of this project.",
            ),
        ]
        indexes = [
            models.Index(fields=["user"], name="projects_membership_user_idx"),
        ]

    def clean(self):
        super().clean()
        if self.project_role == "administrator":
            raise ValidationError(
                {
                    "project_role": (
                        "Administrator privileges cannot be assigned through "
                        "project membership."
                    )
                }
            )

    def __str__(self) -> str:
        return f"{self.user} in {self.project} ({self.get_project_role_display()})"


class Module(models.Model):
    """A component or area of a project. Names are unique per project."""

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="modules",
    )
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="modules_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "project",
                name="projects_module_project_name_ci_unique",
                violation_error_message=(
                    "A module with this name already exists in this project."
                ),
            ),
        ]
        indexes = [
            models.Index(fields=["project"], name="projects_module_project_idx"),
        ]

    def clean(self):
        super().clean()
        if not (self.name or "").strip():
            raise ValidationError({"name": "Module name is required."})
        if self.project_id is not None:
            duplicate = (
                Module.objects.filter(project_id=self.project_id, name__iexact=self.name)
                .exclude(pk=self.pk)
                .exists()
            )
            if duplicate:
                raise ValidationError(
                    {
                        "name": (
                            "A module with this name already exists in this project."
                        )
                    }
                )

    def __str__(self) -> str:
        return f"{self.name} ({self.project.project_key})"

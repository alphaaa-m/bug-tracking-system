"""Custom user model and role-based account records."""

from django.contrib.auth.models import AbstractUser, UserManager as DjangoUserManager
from django.db import models
from django.db.models.functions import Lower


class Role(models.TextChoices):
    """The five supported user roles."""

    TESTER = "tester", "Tester"
    DEVELOPER = "developer", "Developer"
    TEAM_LEAD = "team_lead", "Team Lead"
    MANAGER = "manager", "Manager"
    ADMINISTRATOR = "administrator", "Administrator"


# Capability flags derived from the Role Responsibilities / Permission Matrix
# in Project_Requirement_Document.md. These are informational metadata exposed
# to the authenticated user; Django endpoints still enforce their own
# permissions independently.
ROLE_CAPABILITIES = {
    Role.TESTER: {
        "report_bugs": True,
        "view_project_bugs": True,
        "update_assigned_bug": False,
        "assign_bugs": False,
        "verify_bugs": True,
        "run_code_scans": True,
        "comment": True,
        "view_reports": True,
        "manage_users": False,
        "manage_projects": False,
        "system_wide_access": False,
    },
    Role.DEVELOPER: {
        "report_bugs": True,
        "view_project_bugs": True,
        "update_assigned_bug": True,
        "assign_bugs": False,
        "verify_bugs": False,
        "run_code_scans": True,
        "comment": True,
        "view_reports": True,
        "manage_users": False,
        "manage_projects": False,
        "system_wide_access": False,
    },
    Role.TEAM_LEAD: {
        "report_bugs": True,
        "view_project_bugs": True,
        "update_assigned_bug": True,
        "assign_bugs": True,
        "verify_bugs": False,
        "run_code_scans": True,
        "comment": True,
        "view_reports": True,
        "manage_users": False,
        "manage_projects": True,
        "system_wide_access": False,
    },
    Role.MANAGER: {
        "report_bugs": False,
        "view_project_bugs": True,
        "update_assigned_bug": False,
        "assign_bugs": False,
        "verify_bugs": False,
        "run_code_scans": False,
        "comment": False,
        "view_reports": True,
        "manage_users": False,
        "manage_projects": True,
        "system_wide_access": False,
    },
    Role.ADMINISTRATOR: {
        "report_bugs": True,
        "view_project_bugs": True,
        "update_assigned_bug": True,
        "assign_bugs": True,
        "verify_bugs": True,
        "run_code_scans": True,
        "comment": True,
        "view_reports": True,
        "manage_users": True,
        "manage_projects": True,
        "system_wide_access": True,
    },
}


class UserManager(DjangoUserManager):
    """User manager that assigns roles and creates administrators properly."""

    use_in_migrations = True

    def _create_user(self, username, email, password, **extra_fields):
        if not username:
            raise ValueError("The username must be set.")
        if not email:
            raise ValueError("The email address must be set.")

        email = self.normalize_email(email)
        user = self.model(username=username, email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.TESTER)
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(username, email, password, **extra_fields)

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.ADMINISTRATOR)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        if extra_fields.get("role") != Role.ADMINISTRATOR:
            raise ValueError("Superuser must have the Administrator role.")

        return self._create_user(username, email, password, **extra_fields)


class User(AbstractUser):
    """Application user with one of the five system roles.

    Keeps Django's built-in authentication fields and password hashing while
    replacing the username-only login flow with username-or-email login in the
    authentication view.
    """

    email = models.EmailField("email address", unique=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.TESTER,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    REQUIRED_FIELDS = ["email"]

    class Meta:
        verbose_name = "user"
        verbose_name_plural = "users"
        constraints = [
            models.UniqueConstraint(
                Lower("username"),
                name="accounts_user_username_ci_unique",
            ),
            models.UniqueConstraint(
                Lower("email"),
                name="accounts_user_email_ci_unique",
            ),
        ]

    @property
    def role_display(self) -> str:
        return self.get_role_display()

    @property
    def capabilities(self) -> dict:
        return dict(ROLE_CAPABILITIES.get(self.role, {}))

    @property
    def is_administrator(self) -> bool:
        return self.role == Role.ADMINISTRATOR

    def has_role(self, *roles: str) -> bool:
        return self.role in roles


class UserAuditLog(models.Model):
    """Append-only record of administrative account actions."""

    class Action(models.TextChoices):
        CREATED = "created", "User created"
        UPDATED = "updated", "User updated"
        ROLE_CHANGED = "role_changed", "Role changed"
        ACTIVATED = "activated", "Account activated"
        DEACTIVATED = "deactivated", "Account deactivated"

    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="account_actions_performed",
    )
    target = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="account_audit_entries",
    )
    action = models.CharField(max_length=20, choices=Action.choices)
    description = models.CharField(max_length=255, blank=True)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        actor_label = self.actor.username if self.actor else "system"
        return f"{self.action} on {self.target.username} by {actor_label}"

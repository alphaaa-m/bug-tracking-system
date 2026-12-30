"""Bug authorization helpers built on Phase 2 roles and Phase 3 memberships.

Rules implemented in Phase 4:
- Administrators can view and act on every bug.
- Other roles can only see bugs belonging to projects where they hold a
  ProjectMembership (the same visibility rule as Phase 3).
- Reporting a bug requires a role with the ``report_bugs`` capability (Tester,
  Developer, Team Lead, Administrator) and access to the selected project.
- Editing a bug is allowed for Administrators, Team Leads of the bug's project,
  the reporter of the bug, and Developers assigned to the bug. Managers are
  read-only.
- Attachment uploads are allowed for Administrators and non-Manager project
  members. Viewing or downloading attachments requires bug visibility.
"""

from django.shortcuts import get_object_or_404

from apps.accounts.models import ROLE_CAPABILITIES, Role
from apps.projects.permissions import (
    is_active_user,
    projects_visible_to,
    user_can_view_project,
)

from .models import Bug

REPORTING_ROLES = frozenset(
    role
    for role, capabilities in ROLE_CAPABILITIES.items()
    if capabilities.get("report_bugs")
)


def can_report_bugs(user) -> bool:
    return is_active_user(user) and user.role in REPORTING_ROLES


def bugs_visible_to(user):
    """Return the queryset of bugs the given user is authorized to view."""

    queryset = Bug.objects.all()
    if not is_active_user(user):
        return queryset.none()
    if user.role == Role.ADMINISTRATOR:
        return queryset
    return queryset.filter(project__in=projects_visible_to(user))


def get_visible_bug_or_404(user, pk):
    """Fetch a bug the user may view or raise 404 without leaking existence."""

    queryset = bugs_visible_to(user).select_related(
        "project", "module", "reporter", "assignee"
    )
    return get_object_or_404(queryset, pk=pk)


def can_edit_bug(user, bug) -> bool:
    if not is_active_user(user):
        return False
    if user.role == Role.ADMINISTRATOR:
        return True
    if user.role == Role.MANAGER:
        return False
    if not user_can_view_project(user, bug.project):
        return False
    if user.role == Role.TEAM_LEAD:
        return True
    if bug.reporter_id == user.pk:
        return True
    if user.role == Role.DEVELOPER and bug.assignee_id == user.pk:
        return True
    return False


def can_upload_attachments(user, bug) -> bool:
    if not is_active_user(user):
        return False
    if user.role == Role.ADMINISTRATOR:
        return True
    if user.role == Role.MANAGER:
        return False
    return user_can_view_project(user, bug.project)

"""Project-level permission helpers.

Authorization model (Phase 3):
- Administrators can view and manage every project, member, and module.
- Tester, Developer, Team Lead, and Manager can view only projects where they
  hold a ProjectMembership (project-level assignment/authorization).
- Project creation/editing, member management, and module management are
  restricted to Administrators.
"""

from django.shortcuts import get_object_or_404

from apps.accounts.models import Role

from .models import Project, ProjectMembership


def is_active_user(user) -> bool:
    return bool(
        user
        and getattr(user, "is_authenticated", False)
        and getattr(user, "is_active", False)
    )


def can_manage_projects(user) -> bool:
    """Only active Administrators may manage projects, members, and modules."""

    return is_active_user(user) and user.role == Role.ADMINISTRATOR


def projects_visible_to(user):
    """Return the queryset of projects the given user is authorized to view."""

    queryset = Project.objects.all()
    if not is_active_user(user):
        return queryset.none()
    if user.role == Role.ADMINISTRATOR:
        return queryset
    return queryset.filter(memberships__user=user).distinct()


def user_can_view_project(user, project) -> bool:
    if not is_active_user(user):
        return False
    if user.role == Role.ADMINISTRATOR:
        return True
    return ProjectMembership.objects.filter(project=project, user=user).exists()


def get_visible_project_or_404(user, project_id):
    """Fetch a project the user may view, or raise 404 without leaking existence."""

    return get_object_or_404(projects_visible_to(user), pk=project_id)

"""Shared helpers for project API tests."""

from datetime import date, timedelta

from apps.accounts.models import Role
from apps.accounts.tests.utils import (
    FAST_HASHERS,
    PASSWORD,
    api_client_for,
    csrf_token_for,
    login_via_api,
    make_admin,
    make_user,
)
from apps.projects.models import Module, Project, ProjectMembership, ProjectRole

PROJECTS_URL = "/api/v1/projects/"


def project_url(project):
    return f"{PROJECTS_URL}{project.pk}/"


def members_url(project):
    return f"{PROJECTS_URL}{project.pk}/members/"


def member_url(project, user):
    return f"{PROJECTS_URL}{project.pk}/members/{user.pk}/"


def modules_url(project):
    return f"{PROJECTS_URL}{project.pk}/modules/"


def module_url(project, module):
    return f"{PROJECTS_URL}{project.pk}/modules/{module.pk}/"


def make_project(
    *,
    name="Alpha Project",
    project_key="ALPHA",
    description="Alpha description",
    start_date=None,
    end_date=None,
    created_by=None,
):
    return Project.objects.create(
        name=name,
        project_key=project_key,
        description=description,
        start_date=start_date or date(2026, 1, 1),
        end_date=end_date,
        created_by=created_by,
    )


def add_member(project, user, *, project_role=ProjectRole.DEVELOPER, added_by=None):
    return ProjectMembership.objects.create(
        project=project,
        user=user,
        project_role=project_role,
        added_by=added_by,
    )


def make_module(project, *, name="Core Module", description="Core description", created_by=None):
    return Module.objects.create(
        project=project,
        name=name,
        description=description,
        created_by=created_by,
    )


def tomorrow():
    return date.today() + timedelta(days=1)


__all__ = [
    "FAST_HASHERS",
    "PASSWORD",
    "PROJECTS_URL",
    "Role",
    "add_member",
    "api_client_for",
    "csrf_token_for",
    "login_via_api",
    "make_admin",
    "make_module",
    "make_project",
    "make_user",
    "member_url",
    "members_url",
    "module_url",
    "modules_url",
    "project_url",
]

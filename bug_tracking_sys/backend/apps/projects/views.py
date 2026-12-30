"""Project, project member, and module API views.

All views require an authenticated, active user. Every lookup goes through a
project-level authorization check so callers cannot access projects, members,
or modules they are not permitted to see.
"""

from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsActiveAuthenticated

from .models import Module, ProjectMembership
from .permissions import (
    can_manage_projects,
    get_visible_project_or_404,
    projects_visible_to,
)
from .serializers import (
    ModuleSerializer,
    ModuleWriteSerializer,
    ProjectMembershipCreateSerializer,
    ProjectMembershipSerializer,
    ProjectSerializer,
    ProjectWriteSerializer,
)

ADMIN_REQUIRED_MESSAGE = "Administrator access is required."


def _require_project_manager(user):
    if not can_manage_projects(user):
        raise PermissionDenied(ADMIN_REQUIRED_MESSAGE)


class ProjectListCreateView(APIView):
    """List projects visible to the current user or create a project (Admin)."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        projects = projects_visible_to(request.user).order_by("id")
        return Response(
            {
                "count": projects.count(),
                "results": ProjectSerializer(projects, many=True).data,
            }
        )

    def post(self, request):
        _require_project_manager(request.user)
        serializer = ProjectWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = serializer.save(created_by=request.user)
        return Response(
            {
                "message": "Project created successfully.",
                "project": ProjectSerializer(project).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ProjectDetailView(APIView):
    """Retrieve or edit a project. Deletion is intentionally not supported."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        return Response({"project": ProjectSerializer(project).data})

    def patch(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        _require_project_manager(request.user)
        serializer = ProjectWriteSerializer(project, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        project = serializer.save()
        return Response(
            {
                "message": "Project updated successfully.",
                "project": ProjectSerializer(project).data,
            }
        )


class ProjectMemberListCreateView(APIView):
    """List a project's members or add a member (Administrator only)."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        memberships = (
            ProjectMembership.objects.filter(project=project)
            .select_related("user", "added_by")
            .order_by("created_at", "id")
        )
        return Response(
            {
                "count": memberships.count(),
                "results": ProjectMembershipSerializer(memberships, many=True).data,
            }
        )

    def post(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        _require_project_manager(request.user)
        serializer = ProjectMembershipCreateSerializer(
            data=request.data, context={"project": project}
        )
        serializer.is_valid(raise_exception=True)
        membership = serializer.save(project=project, added_by=request.user)
        membership = (
            ProjectMembership.objects.select_related("user", "added_by")
            .get(pk=membership.pk)
        )
        return Response(
            {
                "message": "Project member added successfully.",
                "member": ProjectMembershipSerializer(membership).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ProjectMemberDetailView(APIView):
    """Remove a member from a project without deleting their user account."""

    permission_classes = [IsActiveAuthenticated]

    def delete(self, request, pk, user_id):
        project = get_visible_project_or_404(request.user, pk)
        _require_project_manager(request.user)
        membership = get_object_or_404(
            ProjectMembership.objects.select_related("user"),
            project=project,
            user_id=user_id,
        )
        username = membership.user.username
        membership.delete()
        return Response(
            {"message": f"Project member {username} removed successfully."}
        )


class ProjectModuleListCreateView(APIView):
    """List a project's modules or create a module (Administrator only)."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        modules = (
            Module.objects.filter(project=project)
            .select_related("created_by")
            .order_by("id")
        )
        return Response(
            {
                "count": modules.count(),
                "results": ModuleSerializer(modules, many=True).data,
            }
        )

    def post(self, request, pk):
        project = get_visible_project_or_404(request.user, pk)
        _require_project_manager(request.user)
        serializer = ModuleWriteSerializer(
            data=request.data, context={"project": project}
        )
        serializer.is_valid(raise_exception=True)
        module = serializer.save(project=project, created_by=request.user)
        return Response(
            {
                "message": "Module created successfully.",
                "module": ModuleSerializer(module).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ProjectModuleDetailView(APIView):
    """Retrieve, edit, or delete a module belonging to a specific project."""

    permission_classes = [IsActiveAuthenticated]

    def _get_module(self, request, pk, module_id):
        project = get_visible_project_or_404(request.user, pk)
        module = get_object_or_404(
            Module.objects.select_related("created_by", "project"),
            pk=module_id,
            project=project,
        )
        return project, module

    def get(self, request, pk, module_id):
        _, module = self._get_module(request, pk, module_id)
        return Response({"module": ModuleSerializer(module).data})

    def patch(self, request, pk, module_id):
        project, module = self._get_module(request, pk, module_id)
        _require_project_manager(request.user)
        serializer = ModuleWriteSerializer(
            module,
            data=request.data,
            partial=True,
            context={"project": project},
        )
        serializer.is_valid(raise_exception=True)
        module = serializer.save()
        return Response(
            {
                "message": "Module updated successfully.",
                "module": ModuleSerializer(module).data,
            }
        )

    def delete(self, request, pk, module_id):
        _, module = self._get_module(request, pk, module_id)
        _require_project_manager(request.user)
        try:
            module.delete()
        except ProtectedError:
            raise ValidationError(
                {
                    "module": [
                        "This module cannot be deleted because bugs are "
                        "associated with it."
                    ]
                }
            )
        return Response({"message": "Module deleted successfully."})

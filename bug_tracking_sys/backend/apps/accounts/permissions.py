"""Reusable role-based DRF permission classes."""

from rest_framework.permissions import BasePermission

from .models import Role


class IsActiveAuthenticated(BasePermission):
    """Allow only authenticated, active users.

    Django's ModelBackend already refuses inactive users, but checking
    ``is_active`` here as well provides defence in depth if a request is
    authenticated through custom code or a test helper.
    """

    message = "Authentication is required to access this resource."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        return bool(user and user.is_authenticated and user.is_active)


class HasRole(IsActiveAuthenticated):
    """Base permission that allows a configurable set of roles."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in self.allowed_roles


class IsAdministrator(HasRole):
    allowed_roles = (Role.ADMINISTRATOR,)
    message = "Administrator access is required."


class IsTester(HasRole):
    allowed_roles = (Role.TESTER,)


class IsDeveloper(HasRole):
    allowed_roles = (Role.DEVELOPER,)


class IsTeamLead(HasRole):
    allowed_roles = (Role.TEAM_LEAD,)


class IsManager(HasRole):
    allowed_roles = (Role.MANAGER,)


class IsTeamLeadOrAdministrator(HasRole):
    allowed_roles = (Role.TEAM_LEAD, Role.ADMINISTRATOR)


class IsManagerOrAdministrator(HasRole):
    allowed_roles = (Role.MANAGER, Role.ADMINISTRATOR)


class IsTesterOrAdministrator(HasRole):
    allowed_roles = (Role.TESTER, Role.ADMINISTRATOR)


class IsDeveloperOrAdministrator(HasRole):
    allowed_roles = (Role.DEVELOPER, Role.ADMINISTRATOR)


def roles_required(*roles: str):
    """Return a reusable permission class allowing any of the given roles."""

    allowed = tuple(roles)

    class _RolesRequired(HasRole):
        allowed_roles = allowed

    return _RolesRequired

from types import SimpleNamespace

from django.test import TestCase

from apps.accounts.models import Role, ROLE_CAPABILITIES
from apps.accounts.permissions import (
    HasRole,
    IsActiveAuthenticated,
    IsAdministrator,
    IsDeveloper,
    IsManager,
    IsManagerOrAdministrator,
    IsTeamLead,
    IsTeamLeadOrAdministrator,
    IsTester,
    IsTesterOrAdministrator,
    roles_required,
)


def request_for(role=None, *, authenticated=True, active=True):
    user = SimpleNamespace(
        is_authenticated=authenticated,
        is_active=active,
        role=role,
    )
    return SimpleNamespace(user=user)


class RolePermissionClassTests(TestCase):
    def test_active_authenticated_requires_authenticated_active_user(self):
        permission = IsActiveAuthenticated()
        self.assertTrue(permission.has_permission(request_for(Role.TESTER), None))
        self.assertFalse(
            permission.has_permission(request_for(Role.TESTER, authenticated=False), None)
        )
        self.assertFalse(
            permission.has_permission(request_for(Role.TESTER, active=False), None)
        )

    def test_single_role_permissions_allow_only_their_role(self):
        cases = [
            (IsTester, Role.TESTER),
            (IsDeveloper, Role.DEVELOPER),
            (IsTeamLead, Role.TEAM_LEAD),
            (IsManager, Role.MANAGER),
            (IsAdministrator, Role.ADMINISTRATOR),
        ]
        for permission_class, allowed_role in cases:
            with self.subTest(permission=permission_class.__name__):
                permission = permission_class()
                for role in Role.values:
                    expected = role == allowed_role
                    self.assertEqual(
                        permission.has_permission(request_for(role), None),
                        expected,
                        msg=f"{permission_class.__name__} role={role}",
                    )

    def test_combined_role_permissions(self):
        combos = [
            (IsTeamLeadOrAdministrator, {Role.TEAM_LEAD, Role.ADMINISTRATOR}),
            (IsManagerOrAdministrator, {Role.MANAGER, Role.ADMINISTRATOR}),
            (IsTesterOrAdministrator, {Role.TESTER, Role.ADMINISTRATOR}),
        ]
        for permission_class, allowed_roles in combos:
            with self.subTest(permission=permission_class.__name__):
                permission = permission_class()
                for role in Role.values:
                    self.assertEqual(
                        permission.has_permission(request_for(role), None),
                        role in allowed_roles,
                    )

    def test_custom_has_role_and_roles_required_factory(self):
        class CustomPermission(HasRole):
            allowed_roles = (Role.DEVELOPER, Role.MANAGER)

        permission = CustomPermission()
        self.assertTrue(permission.has_permission(request_for(Role.DEVELOPER), None))
        self.assertTrue(permission.has_permission(request_for(Role.MANAGER), None))
        self.assertFalse(permission.has_permission(request_for(Role.TESTER), None))

        factory_permission = roles_required(Role.TESTER, Role.TEAM_LEAD)()
        self.assertTrue(factory_permission.has_permission(request_for(Role.TESTER), None))
        self.assertTrue(factory_permission.has_permission(request_for(Role.TEAM_LEAD), None))
        self.assertFalse(
            factory_permission.has_permission(request_for(Role.ADMINISTRATOR), None)
        )

    def test_inactive_users_are_denied_even_with_matching_role(self):
        for permission_class in (
            IsTester,
            IsDeveloper,
            IsTeamLead,
            IsManager,
            IsAdministrator,
        ):
            with self.subTest(permission=permission_class.__name__):
                permission = permission_class()
                self.assertFalse(
                    permission.has_permission(
                        request_for(Role.ADMINISTRATOR, active=False), None
                    )
                )

    def test_every_role_has_capability_metadata(self):
        for role in Role.values:
            with self.subTest(role=role):
                self.assertIn(role, ROLE_CAPABILITIES)
                self.assertIn("manage_users", ROLE_CAPABILITIES[role])

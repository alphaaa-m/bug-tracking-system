from django.test import TestCase, override_settings

from apps.accounts.models import Role
from apps.projects.models import ProjectRole
from apps.projects.permissions import (
    can_manage_projects,
    projects_visible_to,
    user_can_view_project,
)

from .utils import (
    FAST_HASHERS,
    add_member,
    make_admin,
    make_project,
    make_user,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectPermissionHelperTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(name="Alpha", project_key="ALPHA", created_by=self.admin)
        self.beta = make_project(name="Beta", project_key="BETA", created_by=self.admin)

    def test_administrator_sees_all_projects_and_can_manage(self):
        self.assertEqual(
            list(projects_visible_to(self.admin).order_by("id")),
            [self.alpha, self.beta],
        )
        self.assertTrue(user_can_view_project(self.admin, self.alpha))
        self.assertTrue(user_can_view_project(self.admin, self.beta))
        self.assertTrue(can_manage_projects(self.admin))

    def test_non_admin_management_is_forbidden(self):
        for role in (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER):
            with self.subTest(role=role):
                user = make_user(f"user_{role}", role=role)
                self.assertFalse(can_manage_projects(user))

    def test_non_admin_visibility_is_scoped_to_membership(self):
        for role in (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER):
            with self.subTest(role=role):
                user = make_user(f"member_{role}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                self.assertEqual(list(projects_visible_to(user)), [self.alpha])
                self.assertTrue(user_can_view_project(user, self.alpha))
                self.assertFalse(user_can_view_project(user, self.beta))

    def test_project_role_does_not_grant_management(self):
        lead = make_user("lead", role=Role.TEAM_LEAD)
        add_member(
            self.alpha,
            lead,
            project_role=ProjectRole.MANAGER,
            added_by=self.admin,
        )
        self.assertEqual(list(projects_visible_to(lead)), [self.alpha])
        self.assertFalse(can_manage_projects(lead))

    def test_deactivated_and_anonymous_users_see_nothing(self):
        inactive = make_user("inactive", role=Role.DEVELOPER, is_active=False)
        add_member(self.alpha, inactive, added_by=self.admin)
        self.assertEqual(list(projects_visible_to(inactive)), [])
        self.assertFalse(can_manage_projects(inactive))
        self.assertEqual(list(projects_visible_to(None)), [])
        self.assertFalse(can_manage_projects(None))

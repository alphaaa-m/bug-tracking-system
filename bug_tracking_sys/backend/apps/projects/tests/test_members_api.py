from django.test import TestCase, override_settings
from rest_framework import status

from apps.accounts.models import Role, User
from apps.projects.models import ProjectMembership, ProjectRole

from .utils import (
    FAST_HASHERS,
    add_member,
    api_client_for,
    make_admin,
    make_project,
    make_user,
    member_url,
    members_url,
    project_url,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectMemberApiTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(name="Alpha", project_key="ALPHA", created_by=self.admin)
        self.beta = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        self.admin_client = api_client_for(self.admin)
        self.dev = make_user("dev", role=Role.DEVELOPER)
        self.tester = make_user("tester", role=Role.TESTER)

    def test_admin_lists_members_with_safe_user_details(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        response = self.admin_client.get(members_url(self.alpha))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 1)
        member = data["results"][0]
        self.assertEqual(member["user"]["username"], "dev")
        self.assertEqual(member["user"]["role"], Role.DEVELOPER)
        self.assertNotIn("password", member["user"])
        self.assertEqual(member["user_id"], self.dev.pk)
        self.assertEqual(member["project_role"], ProjectRole.DEVELOPER)
        self.assertEqual(member["project_role_display"], "Developer")
        self.assertEqual(member["added_by"]["username"], "admin")
        self.assertEqual(member["added_by_username"], "admin")
        self.assertEqual(member["project"], self.alpha.pk)

    def test_admin_can_add_member_and_membership_persists(self):
        response = self.admin_client.post(
            members_url(self.alpha),
            {"user": self.dev.pk, "project_role": ProjectRole.TEAM_LEAD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data["message"], "Project member added successfully.")
        self.assertEqual(data["member"]["user"]["username"], "dev")
        self.assertEqual(data["member"]["project_role"], ProjectRole.TEAM_LEAD)
        self.assertEqual(data["member"]["added_by_username"], "admin")

        membership = ProjectMembership.objects.get(project=self.alpha, user=self.dev)
        self.assertEqual(membership.project_role, ProjectRole.TEAM_LEAD)
        self.assertEqual(membership.added_by, self.admin)
        # The system-level user role is unaffected by project membership.
        self.dev.refresh_from_db()
        self.assertEqual(self.dev.role, Role.DEVELOPER)

    def test_add_member_defaults_to_member_project_role(self):
        response = self.admin_client.post(
            members_url(self.alpha), {"user": self.tester.pk}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["member"]["project_role"], ProjectRole.MEMBER)

    def test_add_member_accepts_valid_project_roles(self):
        for index, project_role in enumerate(
            [
                ProjectRole.MEMBER,
                ProjectRole.TESTER,
                ProjectRole.DEVELOPER,
                ProjectRole.TEAM_LEAD,
                ProjectRole.MANAGER,
            ]
        ):
            with self.subTest(project_role=project_role):
                user = make_user(f"role_{index}", role=Role.DEVELOPER)
                response = self.admin_client.post(
                    members_url(self.alpha),
                    {"user": user.pk, "project_role": project_role},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.json()["member"]["project_role"], project_role)

    def test_duplicate_membership_is_rejected(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        response = self.admin_client.post(
            members_url(self.alpha),
            {"user": self.dev.pk, "project_role": ProjectRole.TESTER},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error = response.json()["error"]
        self.assertEqual(error["code"], "validation_error")
        self.assertIn("user", error["details"])
        self.assertEqual(
            ProjectMembership.objects.filter(project=self.alpha, user=self.dev).count(), 1
        )

    def test_adding_administrator_privilege_through_membership_is_rejected(self):
        response = self.admin_client.post(
            members_url(self.alpha),
            {"user": self.dev.pk, "project_role": "administrator"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error = response.json()["error"]
        self.assertIn("project_role", error["details"])
        self.assertIn(
            "Administrator privileges",
            " ".join(error["details"]["project_role"]),
        )
        self.assertFalse(
            ProjectMembership.objects.filter(project=self.alpha, user=self.dev).exists()
        )

    def test_invalid_project_role_is_rejected(self):
        response = self.admin_client.post(
            members_url(self.alpha),
            {"user": self.dev.pk, "project_role": "owner"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("project_role", response.json()["error"]["details"])

    def test_deactivated_user_cannot_be_added(self):
        inactive = make_user("inactive", role=Role.DEVELOPER, is_active=False)
        response = self.admin_client.post(
            members_url(self.alpha), {"user": inactive.pk}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.json()["error"]["details"])

    def test_nonexistent_user_cannot_be_added(self):
        response = self.admin_client.post(
            members_url(self.alpha), {"user": 999999}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.json()["error"]["details"])

    def test_missing_user_returns_validation_error(self):
        response = self.admin_client.post(members_url(self.alpha), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.json()["error"]["details"])

    def test_project_member_can_view_members_list_but_not_modify(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        client = api_client_for(self.dev)

        list_response = client.get(members_url(self.alpha))
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.json()["count"], 1)

        add_response = client.post(
            members_url(self.alpha), {"user": self.tester.pk}, format="json"
        )
        self.assertEqual(add_response.status_code, status.HTTP_403_FORBIDDEN)

        remove_response = client.delete(member_url(self.alpha, self.dev))
        self.assertEqual(remove_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(
            ProjectMembership.objects.filter(project=self.alpha, user=self.dev).exists()
        )

    def test_non_member_cannot_access_members_endpoints(self):
        outsider = make_user("outsider", role=Role.MANAGER)
        client = api_client_for(outsider)

        self.assertEqual(client.get(members_url(self.alpha)).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            client.post(
                members_url(self.alpha), {"user": self.dev.pk}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            client.delete(member_url(self.alpha, self.dev)).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_non_admin_roles_cannot_manage_members(self):
        for index, role in enumerate(
            (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER)
        ):
            with self.subTest(role=role):
                user = make_user(f"manager_{index}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                client = api_client_for(user)
                self.assertEqual(client.get(members_url(self.alpha)).status_code, 200)
                self.assertEqual(
                    client.post(
                        members_url(self.alpha),
                        {"user": self.tester.pk if role != Role.TESTER else self.dev.pk},
                        format="json",
                    ).status_code,
                    status.HTTP_403_FORBIDDEN,
                )
                self.assertEqual(
                    client.delete(member_url(self.alpha, user)).status_code,
                    status.HTTP_403_FORBIDDEN,
                )

    def test_admin_can_remove_member_without_deleting_user_account(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        user_id = self.dev.pk
        original_password = self.dev.password

        response = self.admin_client.delete(member_url(self.alpha, self.dev))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("removed successfully", response.json()["message"])
        self.assertFalse(
            ProjectMembership.objects.filter(project=self.alpha, user_id=user_id).exists()
        )
        self.dev.refresh_from_db()
        self.assertEqual(self.dev.pk, user_id)
        self.assertEqual(self.dev.password, original_password)
        self.assertTrue(self.dev.is_active)

    def test_removing_member_revokes_project_access(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        client = api_client_for(self.dev)
        self.assertEqual(client.get(project_url(self.alpha)).status_code, 200)

        response = self.admin_client.delete(member_url(self.alpha, self.dev))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertEqual(client.get(project_url(self.alpha)).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(client.get(members_url(self.alpha)).status_code, status.HTTP_404_NOT_FOUND)

    def test_removing_nonexistent_membership_returns_404(self):
        response = self.admin_client.delete(member_url(self.alpha, self.dev))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_remove_membership_through_wrong_project(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        response = self.admin_client.delete(member_url(self.beta, self.dev))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(
            ProjectMembership.objects.filter(project=self.alpha, user=self.dev).exists()
        )

    def test_deleted_user_account_removes_memberships(self):
        add_member(self.alpha, self.dev, project_role=ProjectRole.DEVELOPER, added_by=self.admin)
        self.dev.delete()
        self.assertFalse(ProjectMembership.objects.filter(user_id=self.dev.pk).exists())
        self.assertTrue(User.objects.filter(pk=self.admin.pk).exists())

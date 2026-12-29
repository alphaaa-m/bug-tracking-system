from datetime import date

from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role
from apps.projects.models import Project, ProjectMembership, ProjectRole

from .utils import (
    FAST_HASHERS,
    PROJECTS_URL,
    add_member,
    api_client_for,
    make_admin,
    make_project,
    make_user,
    project_url,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectListCreateApiTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(name="Alpha", project_key="ALPHA", created_by=self.admin)
        self.beta = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        self.admin_client = api_client_for(self.admin)

    def create_payload(self, **overrides):
        payload = {
            "name": "Gamma Project",
            "description": "Gamma description",
            "project_key": "GAMMA",
            "start_date": "2026-03-01",
            "end_date": "2026-06-30",
        }
        payload.update(overrides)
        return payload

    def test_admin_lists_all_projects(self):
        response = self.admin_client.get(PROJECTS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 2)
        self.assertEqual([item["project_key"] for item in data["results"]], ["ALPHA", "BETA"])
        alpha = data["results"][0]
        self.assertEqual(alpha["name"], "Alpha")
        self.assertEqual(alpha["created_by"], self.admin.pk)
        self.assertEqual(alpha["created_by_username"], "admin")
        self.assertIn("members_count", alpha)
        self.assertIn("modules_count", alpha)

    def test_non_admin_lists_only_projects_where_they_are_members(self):
        for role in (
            Role.TESTER,
            Role.DEVELOPER,
            Role.TEAM_LEAD,
            Role.MANAGER,
        ):
            with self.subTest(role=role):
                user = make_user(f"member_{role}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                client = api_client_for(user)
                response = client.get(PROJECTS_URL)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                data = response.json()
                self.assertEqual(data["count"], 1)
                self.assertEqual(data["results"][0]["project_key"], "ALPHA")

    def test_user_without_memberships_sees_empty_list(self):
        outsider = make_user("outsider", role=Role.DEVELOPER)
        response = api_client_for(outsider).get(PROJECTS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"count": 0, "results": []})

    def test_anonymous_user_is_rejected(self):
        response = APIClient().get(PROJECTS_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")

    def test_deactivated_user_is_rejected(self):
        user = make_user("inactive", role=Role.TESTER, is_active=False)
        response = api_client_for(user).get(PROJECTS_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_create_project_and_it_persists(self):
        response = self.admin_client.post(PROJECTS_URL, self.create_payload(), format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data["message"], "Project created successfully.")
        project_data = data["project"]
        self.assertEqual(project_data["name"], "Gamma Project")
        self.assertEqual(project_data["project_key"], "GAMMA")
        self.assertEqual(project_data["description"], "Gamma description")
        self.assertEqual(project_data["start_date"], "2026-03-01")
        self.assertEqual(project_data["end_date"], "2026-06-30")
        self.assertEqual(project_data["created_by"], self.admin.pk)

        project = Project.objects.get(project_key="GAMMA")
        self.assertEqual(project.created_by, self.admin)
        self.assertEqual(project.start_date, date(2026, 3, 1))
        self.assertEqual(project.end_date, date(2026, 6, 30))
        self.assertIsNotNone(project.created_at)
        self.assertIsNotNone(project.updated_at)

    def test_create_allows_optional_end_date(self):
        payload = self.create_payload(project_key="NOEND")
        payload.pop("end_date")
        response = self.admin_client.post(PROJECTS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(response.json()["project"]["end_date"])

    def test_create_requires_name_key_and_start_date(self):
        response = self.admin_client.post(PROJECTS_URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertEqual(data["code"], "validation_error")
        for field in ("name", "project_key", "start_date"):
            self.assertIn(field, data["details"])
        self.assertEqual(Project.objects.count(), 2)

    def test_create_rejects_blank_name_and_key(self):
        response = self.admin_client.post(
            PROJECTS_URL,
            self.create_payload(name="   ", project_key="   "),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        details = response.json()["error"]["details"]
        self.assertIn("name", details)
        self.assertIn("project_key", details)

    def test_create_rejects_duplicate_project_key_case_insensitively(self):
        response = self.admin_client.post(
            PROJECTS_URL,
            self.create_payload(project_key="alpha"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error = response.json()["error"]
        self.assertEqual(error["code"], "validation_error")
        self.assertIn("project_key", error["details"])
        self.assertEqual(Project.objects.filter(project_key__iexact="alpha").count(), 1)

    def test_create_rejects_end_date_before_start_date(self):
        response = self.admin_client.post(
            PROJECTS_URL,
            self.create_payload(start_date="2026-05-10", end_date="2026-05-09"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error = response.json()["error"]
        self.assertIn("end_date", error["details"])
        self.assertFalse(Project.objects.filter(project_key="GAMMA").exists())

    def test_create_rejects_invalid_date_format(self):
        response = self.admin_client.post(
            PROJECTS_URL,
            self.create_payload(start_date="not-a-date"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.json()["error"]["details"])

    def test_non_admin_roles_cannot_create_projects(self):
        for index, role in enumerate(
            (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER)
        ):
            with self.subTest(role=role):
                user = make_user(f"creator_{index}", role=role)
                client = api_client_for(user)
                response = client.post(
                    PROJECTS_URL,
                    self.create_payload(project_key=f"DENY{index}"),
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.assertFalse(Project.objects.filter(project_key=f"DENY{index}").exists())


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectDetailApiTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(name="Alpha", project_key="ALPHA", created_by=self.admin)
        self.beta = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        self.admin_client = api_client_for(self.admin)

    def test_admin_can_view_any_project_detail(self):
        response = self.admin_client.get(project_url(self.alpha))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["project"]["project_key"], "ALPHA")

    def test_members_of_all_non_admin_roles_can_view_project_detail(self):
        for index, role in enumerate(
            (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER)
        ):
            with self.subTest(role=role):
                user = make_user(f"viewer_{index}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                response = api_client_for(user).get(project_url(self.alpha))
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.json()["project"]["name"], "Alpha")
                self.assertEqual(response.json()["project"]["members_count"], index + 1)

    def test_non_member_cannot_view_project_detail(self):
        user = make_user("outsider", role=Role.DEVELOPER)
        client = api_client_for(user)
        for project in (self.alpha, self.beta):
            with self.subTest(project=project.project_key):
                response = client.get(project_url(project))
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                body = response.content.decode()
                self.assertNotIn(project.name, body)
                self.assertNotIn(project.project_key, body)
                self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_unknown_project_returns_404(self):
        response = self.admin_client.get(f"{PROJECTS_URL}999999/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_admin_can_edit_project(self):
        response = self.admin_client.patch(
            project_url(self.alpha),
            {
                "name": "Alpha Renamed",
                "description": "Updated description",
                "project_key": "ALPHA2",
                "start_date": "2026-02-01",
                "end_date": "2026-12-31",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["message"], "Project updated successfully.")
        self.assertEqual(data["project"]["name"], "Alpha Renamed")
        self.assertEqual(data["project"]["project_key"], "ALPHA2")
        self.assertEqual(data["project"]["end_date"], "2026-12-31")

        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.name, "Alpha Renamed")
        self.assertEqual(self.alpha.description, "Updated description")
        self.assertEqual(self.alpha.end_date, date(2026, 12, 31))

    def test_admin_can_clear_end_date(self):
        self.alpha.end_date = date(2026, 12, 31)
        self.alpha.save()
        response = self.admin_client.patch(
            project_url(self.alpha), {"end_date": None}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.json()["project"]["end_date"])
        self.alpha.refresh_from_db()
        self.assertIsNone(self.alpha.end_date)

    def test_edit_rejects_invalid_dates_against_existing_values(self):
        self.alpha.end_date = date(2026, 6, 30)
        self.alpha.save()

        response = self.admin_client.patch(
            project_url(self.alpha),
            {"start_date": "2026-07-01"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.json()["error"]["details"])

        response = self.admin_client.patch(
            project_url(self.alpha),
            {"end_date": "2025-12-31"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.json()["error"]["details"])
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.start_date, date(2026, 1, 1))

    def test_edit_rejects_duplicate_key_but_allows_own_key_case_change(self):
        response = self.admin_client.patch(
            project_url(self.alpha), {"project_key": "beta"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("project_key", response.json()["error"]["details"])

        response = self.admin_client.patch(
            project_url(self.alpha), {"project_key": "alpha"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["project"]["project_key"], "alpha")

    def test_edit_rejects_blank_name(self):
        response = self.admin_client.patch(
            project_url(self.alpha), {"name": "  "}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json()["error"]["details"])

    def test_non_admin_member_cannot_edit_project(self):
        for index, role in enumerate(
            (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.MANAGER)
        ):
            with self.subTest(role=role):
                user = make_user(f"editor_{index}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                response = api_client_for(user).patch(
                    project_url(self.alpha), {"name": "Hacked"}, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.alpha.refresh_from_db()
                self.assertEqual(self.alpha.name, "Alpha")

    def test_non_member_cannot_edit_project_and_gets_404(self):
        user = make_user("outsider", role=Role.DEVELOPER)
        response = api_client_for(user).patch(
            project_url(self.alpha), {"name": "Hacked"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.name, "Alpha")

    def test_project_delete_is_not_supported(self):
        response = self.admin_client.delete(project_url(self.alpha))
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertTrue(Project.objects.filter(pk=self.alpha.pk).exists())

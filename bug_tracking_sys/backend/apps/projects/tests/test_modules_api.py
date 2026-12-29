from django.test import TestCase, override_settings
from rest_framework import status

from apps.accounts.models import Role
from apps.projects.models import Module

from .utils import (
    FAST_HASHERS,
    add_member,
    api_client_for,
    make_admin,
    make_module,
    make_project,
    make_user,
    module_url,
    modules_url,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ModuleApiTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(name="Alpha", project_key="ALPHA", created_by=self.admin)
        self.beta = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        self.admin_client = api_client_for(self.admin)
        self.dev = make_user("dev", role=Role.DEVELOPER)
        add_member(self.alpha, self.dev, project_role=Role.DEVELOPER, added_by=self.admin)

    def test_admin_can_create_module_and_it_persists(self):
        response = self.admin_client.post(
            modules_url(self.alpha),
            {"name": "Authentication", "description": "Login and sessions"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data["message"], "Module created successfully.")
        module_data = data["module"]
        self.assertEqual(module_data["name"], "Authentication")
        self.assertEqual(module_data["description"], "Login and sessions")
        self.assertEqual(module_data["project"], self.alpha.pk)
        self.assertEqual(module_data["created_by"], self.admin.pk)
        self.assertEqual(module_data["created_by_username"], "admin")

        module = Module.objects.get(pk=module_data["id"])
        self.assertEqual(module.project, self.alpha)
        self.assertEqual(module.created_by, self.admin)

    def test_project_can_contain_multiple_modules(self):
        for name in ("Authentication", "Reporting", "Payments"):
            response = self.admin_client.post(
                modules_url(self.alpha), {"name": name}, format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        response = self.admin_client.get(modules_url(self.alpha))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 3)
        self.assertEqual(
            [item["name"] for item in data["results"]],
            ["Authentication", "Reporting", "Payments"],
        )

    def test_create_requires_module_name(self):
        response = self.admin_client.post(modules_url(self.alpha), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json()["error"]["details"])

        response = self.admin_client.post(
            modules_url(self.alpha), {"name": "   "}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json()["error"]["details"])

    def test_duplicate_module_name_within_project_is_rejected_case_insensitively(self):
        make_module(self.alpha, name="Payments")
        response = self.admin_client.post(
            modules_url(self.alpha), {"name": "payments"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error = response.json()["error"]
        self.assertEqual(error["code"], "validation_error")
        self.assertIn("name", error["details"])
        self.assertEqual(Module.objects.filter(project=self.alpha).count(), 1)

    def test_same_module_name_allowed_in_different_project(self):
        make_module(self.alpha, name="Payments")
        response = self.admin_client.post(
            modules_url(self.beta), {"name": "payments"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["module"]["project"], self.beta.pk)

    def test_project_in_request_body_cannot_override_url_project(self):
        response = self.admin_client.post(
            modules_url(self.alpha),
            {"name": "Scoped", "project": self.beta.pk},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        module = Module.objects.get(pk=response.json()["module"]["id"])
        self.assertEqual(module.project, self.alpha)

    def test_admin_can_retrieve_module_detail(self):
        module = make_module(self.alpha, name="Core", created_by=self.admin)
        response = self.admin_client.get(module_url(self.alpha, module))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["module"]["name"], "Core")

    def test_admin_can_edit_module(self):
        module = make_module(self.alpha, name="Core", created_by=self.admin)
        response = self.admin_client.patch(
            module_url(self.alpha, module),
            {"name": "Core Services", "description": "Updated"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["message"], "Module updated successfully.")
        self.assertEqual(data["module"]["name"], "Core Services")
        self.assertEqual(data["module"]["description"], "Updated")

        module.refresh_from_db()
        self.assertEqual(module.name, "Core Services")
        self.assertEqual(module.description, "Updated")

    def test_edit_rejects_duplicate_name_case_insensitively(self):
        make_module(self.alpha, name="Payments")
        billing = make_module(self.alpha, name="Billing")
        response = self.admin_client.patch(
            module_url(self.alpha, billing), {"name": "PAYMENTS"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json()["error"]["details"])
        billing.refresh_from_db()
        self.assertEqual(billing.name, "Billing")

    def test_edit_allows_changing_own_name_case(self):
        module = make_module(self.alpha, name="Payments")
        response = self.admin_client.patch(
            module_url(self.alpha, module), {"name": "PAYMENTS"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["module"]["name"], "PAYMENTS")

    def test_edit_rejects_blank_name(self):
        module = make_module(self.alpha, name="Core")
        response = self.admin_client.patch(
            module_url(self.alpha, module), {"name": "   "}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json()["error"]["details"])

    def test_admin_can_delete_module(self):
        module = make_module(self.alpha, name="Core")
        module_id = module.pk
        response = self.admin_client.delete(module_url(self.alpha, module))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["message"], "Module deleted successfully.")
        self.assertFalse(Module.objects.filter(pk=module_id).exists())

        response = self.admin_client.delete(module_url(self.alpha, module))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_project_member_can_view_modules_but_cannot_manage_them(self):
        module = make_module(self.alpha, name="Core")
        client = api_client_for(self.dev)

        list_response = client.get(modules_url(self.alpha))
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.json()["count"], 1)

        detail_response = client.get(module_url(self.alpha, module))
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.json()["module"]["name"], "Core")

        create_response = client.post(
            modules_url(self.alpha), {"name": "New Module"}, format="json"
        )
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)

        patch_response = client.patch(
            module_url(self.alpha, module), {"name": "Hacked"}, format="json"
        )
        self.assertEqual(patch_response.status_code, status.HTTP_403_FORBIDDEN)

        delete_response = client.delete(module_url(self.alpha, module))
        self.assertEqual(delete_response.status_code, status.HTTP_403_FORBIDDEN)

        module.refresh_from_db()
        self.assertEqual(module.name, "Core")

    def test_non_admin_roles_cannot_manage_modules(self):
        module = make_module(self.alpha, name="Core")
        for index, role in enumerate(
            (Role.TESTER, Role.TEAM_LEAD, Role.MANAGER)
        ):
            with self.subTest(role=role):
                user = make_user(f"viewer_{index}", role=role)
                add_member(self.alpha, user, project_role=role, added_by=self.admin)
                client = api_client_for(user)
                self.assertEqual(client.get(modules_url(self.alpha)).status_code, 200)
                self.assertEqual(
                    client.post(
                        modules_url(self.alpha), {"name": f"Nope {index}"}, format="json"
                    ).status_code,
                    status.HTTP_403_FORBIDDEN,
                )
                self.assertEqual(
                    client.patch(
                        module_url(self.alpha, module), {"name": "Nope"}, format="json"
                    ).status_code,
                    status.HTTP_403_FORBIDDEN,
                )
                self.assertEqual(
                    client.delete(module_url(self.alpha, module)).status_code,
                    status.HTTP_403_FORBIDDEN,
                )

    def test_non_member_cannot_access_modules_or_manage_them(self):
        module = make_module(self.alpha, name="Core")
        outsider = make_user("outsider", role=Role.DEVELOPER)
        client = api_client_for(outsider)

        self.assertEqual(client.get(modules_url(self.alpha)).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            client.get(module_url(self.alpha, module)).status_code, status.HTTP_404_NOT_FOUND
        )
        self.assertEqual(
            client.post(
                modules_url(self.alpha), {"name": "Sneaky"}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            client.patch(
                module_url(self.alpha, module), {"name": "Sneaky"}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            client.delete(module_url(self.alpha, module)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(module.name, "Core")

    def test_cross_project_module_access_is_rejected(self):
        beta_module = make_module(self.beta, name="Beta Core")

        self.assertEqual(
            self.admin_client.get(module_url(self.alpha, beta_module)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.admin_client.patch(
                module_url(self.alpha, beta_module), {"name": "Hacked"}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.admin_client.delete(module_url(self.alpha, beta_module)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        beta_module.refresh_from_db()
        self.assertEqual(beta_module.name, "Beta Core")
        self.assertEqual(beta_module.project, self.beta)

    def test_module_endpoints_return_404_for_missing_project(self):
        self.assertEqual(
            self.admin_client.get(f"/api/v1/projects/999999/modules/").status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.admin_client.post(
                "/api/v1/projects/999999/modules/", {"name": "Orphan"}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

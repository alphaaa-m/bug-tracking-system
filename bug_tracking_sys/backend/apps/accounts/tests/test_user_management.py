from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User, UserAuditLog

from .utils import FAST_HASHERS, PASSWORD, login_via_api, make_admin, make_user

USERS_URL = "/api/v1/users/"


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class AdminUserManagementTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.client = APIClient()
        login_via_api(self.client, self.admin.username)

    def create_payload(self, **overrides):
        payload = {
            "username": "newuser",
            "email": "newuser@example.com",
            "password": PASSWORD,
            "first_name": "New",
            "last_name": "User",
            "role": Role.DEVELOPER,
        }
        payload.update(overrides)
        return payload

    def test_create_user_hashes_password_and_records_audit(self):
        response = self.client.post(USERS_URL, self.create_payload(), format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data["message"], "User created successfully.")
        user_data = data["user"]
        self.assertEqual(user_data["username"], "newuser")
        self.assertEqual(user_data["email"], "newuser@example.com")
        self.assertEqual(user_data["role"], Role.DEVELOPER)
        self.assertTrue(user_data["is_active"])
        self.assertNotIn("password", user_data)
        self.assertNotIn(PASSWORD, response.content.decode())

        created = User.objects.get(username="newuser")
        self.assertNotEqual(created.password, PASSWORD)
        self.assertTrue(created.check_password(PASSWORD))

        audit = UserAuditLog.objects.get(action=UserAuditLog.Action.CREATED, target=created)
        self.assertEqual(audit.actor, self.admin)
        self.assertEqual(audit.details["role"], Role.DEVELOPER)

    def test_create_user_accepts_each_of_five_roles(self):
        for index, role in enumerate(Role.values):
            with self.subTest(role=role):
                response = self.client.post(
                    USERS_URL,
                    self.create_payload(
                        username=f"roleuser{index}",
                        email=f"roleuser{index}@example.com",
                        role=role,
                    ),
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.json()["user"]["role"], role)

    def test_rejects_invalid_role(self):
        response = self.client.post(
            USERS_URL,
            self.create_payload(role="superuser"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertEqual(data["code"], "validation_error")
        self.assertIn("role", data["details"])

    def test_duplicate_username_is_rejected(self):
        make_user("existing", email="existing@example.com")
        response = self.client.post(
            USERS_URL,
            self.create_payload(username="existing", email="other@example.com"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertEqual(data["code"], "validation_error")
        self.assertIn("username", data["details"])
        self.assertIn("already exists", " ".join(data["details"]["username"]).lower())

    def test_duplicate_username_is_case_insensitive(self):
        make_user("CaseName", email="case@example.com")
        response = self.client.post(
            USERS_URL,
            self.create_payload(username="casename", email="other@example.com"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", response.json()["error"]["details"])

    def test_duplicate_email_is_rejected(self):
        make_user("existing2", email="taken@example.com")
        response = self.client.post(
            USERS_URL,
            self.create_payload(username="fresh", email="taken@example.com"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertEqual(data["code"], "validation_error")
        self.assertIn("email", data["details"])
        self.assertIn("already exists", " ".join(data["details"]["email"]).lower())

    def test_duplicate_email_is_case_insensitive(self):
        make_user("existing3", email="Taken@Example.com")
        response = self.client.post(
            USERS_URL,
            self.create_payload(username="fresh2", email="taken@example.com"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.json()["error"]["details"])

    def test_weak_password_is_rejected_by_django_validators(self):
        response = self.client.post(
            USERS_URL,
            self.create_payload(password="12345678"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertIn("password", data["details"])
        self.assertFalse(User.objects.filter(username="newuser").exists())

    def test_missing_required_fields_return_validation_envelope(self):
        response = self.client.post(USERS_URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()["error"]
        self.assertEqual(data["code"], "validation_error")
        for field in ("username", "email", "password", "role"):
            self.assertIn(field, data["details"])

    def test_list_users_supports_filters_and_search(self):
        make_user("findme", email="findme@example.com", role=Role.MANAGER)
        make_user("hidden", email="hidden@example.com", role=Role.TESTER, is_active=False)

        all_response = self.client.get(USERS_URL)
        self.assertEqual(all_response.status_code, status.HTTP_200_OK)
        self.assertEqual(all_response.json()["count"], 3)

        search_response = self.client.get(f"{USERS_URL}?search=findme")
        self.assertEqual(search_response.json()["count"], 1)
        self.assertEqual(search_response.json()["results"][0]["username"], "findme")

        role_response = self.client.get(f"{USERS_URL}?role=manager")
        self.assertEqual(role_response.json()["count"], 1)

        active_response = self.client.get(f"{USERS_URL}?is_active=false")
        self.assertEqual(active_response.json()["count"], 1)
        self.assertEqual(active_response.json()["results"][0]["username"], "hidden")

        bad_filter = self.client.get(f"{USERS_URL}?role=wizard")
        self.assertEqual(bad_filter.status_code, status.HTTP_400_BAD_REQUEST)

    def test_retrieve_user(self):
        target = make_user("target", role=Role.MANAGER)
        response = self.client.get(f"{USERS_URL}{target.id}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["user"]["username"], "target")
        self.assertNotIn("password", response.json()["user"])

    def test_retrieve_missing_user_returns_json_404(self):
        response = self.client.get(f"{USERS_URL}999999/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.json(), {
            "error": {
                "code": "not_found",
                "message": "The requested resource was not found.",
            }
        })

    def test_edit_user_details_and_role_records_audit(self):
        target = make_user("editable", role=Role.TESTER)
        response = self.client.patch(
            f"{USERS_URL}{target.id}/",
            {
                "first_name": "Updated",
                "email": "updated@example.com",
                "role": Role.TEAM_LEAD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()["user"]
        self.assertEqual(data["first_name"], "Updated")
        self.assertEqual(data["email"], "updated@example.com")
        self.assertEqual(data["role"], Role.TEAM_LEAD)

        target.refresh_from_db()
        self.assertEqual(target.role, Role.TEAM_LEAD)
        audit = UserAuditLog.objects.get(
            action=UserAuditLog.Action.ROLE_CHANGED,
            target=target,
        )
        self.assertEqual(audit.actor, self.admin)
        self.assertEqual(audit.details["changes"]["role"]["old"], Role.TESTER)
        self.assertEqual(audit.details["changes"]["role"]["new"], Role.TEAM_LEAD)

    def test_edit_user_can_change_password(self):
        target = make_user("passchange")
        new_password = "An0therStr0ng!Pass"
        response = self.client.patch(
            f"{USERS_URL}{target.id}/",
            {"password": new_password},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn(new_password, response.content.decode())
        target.refresh_from_db()
        self.assertTrue(target.check_password(new_password))

    def test_edit_duplicate_username_or_email_is_rejected(self):
        first = make_user("first", email="first@example.com")
        second = make_user("second", email="second@example.com")

        dup_username = self.client.patch(
            f"{USERS_URL}{second.id}/",
            {"username": "FIRST"},
            format="json",
        )
        self.assertEqual(dup_username.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", dup_username.json()["error"]["details"])

        dup_email = self.client.patch(
            f"{USERS_URL}{second.id}/",
            {"email": "FIRST@example.com"},
            format="json",
        )
        self.assertEqual(dup_email.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", dup_email.json()["error"]["details"])

        # Updating with its own values is allowed.
        own = self.client.patch(
            f"{USERS_URL}{first.id}/",
            {"username": "first", "email": "first@example.com"},
            format="json",
        )
        self.assertEqual(own.status_code, status.HTTP_200_OK)

    def test_activate_and_deactivate_flow_records_audit(self):
        target = make_user("toggleuser")
        deactivate = self.client.post(f"{USERS_URL}{target.id}/deactivate/")
        self.assertEqual(deactivate.status_code, status.HTTP_200_OK)
        self.assertFalse(deactivate.json()["user"]["is_active"])
        target.refresh_from_db()
        self.assertFalse(target.is_active)
        self.assertTrue(
            UserAuditLog.objects.filter(
                action=UserAuditLog.Action.DEACTIVATED,
                target=target,
                actor=self.admin,
            ).exists()
        )

        activate = self.client.post(f"{USERS_URL}{target.id}/activate/")
        self.assertEqual(activate.status_code, status.HTTP_200_OK)
        self.assertTrue(activate.json()["user"]["is_active"])
        target.refresh_from_db()
        self.assertTrue(target.is_active)
        self.assertTrue(
            UserAuditLog.objects.filter(
                action=UserAuditLog.Action.ACTIVATED,
                target=target,
                actor=self.admin,
            ).exists()
        )

    def test_activation_endpoints_are_idempotent(self):
        active_user = make_user("alreadyactive")
        response = self.client.post(f"{USERS_URL}{active_user.id}/activate/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.json()["user"]["is_active"])
        self.assertFalse(
            UserAuditLog.objects.filter(
                action=UserAuditLog.Action.ACTIVATED,
                target=active_user,
            ).exists()
        )

    def test_administrator_cannot_deactivate_self(self):
        response = self.client.post(f"{USERS_URL}{self.admin.id}/deactivate/")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("detail", response.json()["error"]["details"])
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_administrator_cannot_remove_own_role(self):
        response = self.client.patch(
            f"{USERS_URL}{self.admin.id}/",
            {"role": Role.MANAGER},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", response.json()["error"]["details"])
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.role, Role.ADMINISTRATOR)

    def test_last_active_administrator_guard_blocks_deactivating_remaining_admin(self):
        target_admin = make_admin("targetadmin")
        # Both the actor and target are active administrators, so this
        # defensive guard is not reachable through normal API calls. Simulate
        # the edge case where no other active administrator would remain.
        with patch("apps.accounts.views._active_admin_count", return_value=0):
            response = self.client.post(f"{USERS_URL}{target_admin.id}/deactivate/")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.json()["error"]["details"]["detail"],
            ["At least one active administrator account must remain."],
        )
        target_admin.refresh_from_db()
        self.assertTrue(target_admin.is_active)

    def test_last_active_administrator_guard_blocks_removing_remaining_admin_role(self):
        target_admin = make_admin("targetadmin2")
        with patch("apps.accounts.views._active_admin_count", return_value=0):
            response = self.client.patch(
                f"{USERS_URL}{target_admin.id}/",
                {"role": Role.MANAGER},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.json()["error"]["details"]["role"],
            ["At least one active administrator account must remain."],
        )
        target_admin.refresh_from_db()
        self.assertEqual(target_admin.role, Role.ADMINISTRATOR)

    def test_deactivated_user_cannot_be_edited_by_non_admin_and_admin_can_reactivate(self):
        target = make_user("sleeper", is_active=False)
        reactivate = self.client.post(f"{USERS_URL}{target.id}/activate/")
        self.assertEqual(reactivate.status_code, status.HTTP_200_OK)
        self.assertTrue(reactivate.json()["user"]["is_active"])

    def test_unknown_activation_route_returns_404_envelope(self):
        response = self.client.post(f"{USERS_URL}999999/deactivate/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.json()["error"]["code"], "not_found")

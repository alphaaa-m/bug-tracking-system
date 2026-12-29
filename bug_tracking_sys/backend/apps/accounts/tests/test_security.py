from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role

from .utils import FAST_HASHERS, PASSWORD, csrf_token_for, login_via_api, make_admin, make_user

LOGIN_URL = "/api/v1/auth/login/"
LOGOUT_URL = "/api/v1/auth/logout/"
ME_URL = "/api/v1/auth/me/"
USERS_URL = "/api/v1/users/"


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class CsrfSecurityTests(TestCase):
    def test_login_requires_csrf_token_when_checks_enforced(self):
        make_user("csrfuser")
        client = APIClient(enforce_csrf_checks=True)
        csrf_token_for(client)

        response = client.post(
            LOGIN_URL,
            {"identifier": "csrfuser", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "csrf_failed")
        self.assertNotIn("sessionid", response.cookies)

    def test_login_succeeds_with_valid_csrf_token(self):
        make_user("csrfuser2")
        client = APIClient(enforce_csrf_checks=True)
        response = login_via_api(client, "csrfuser2")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("sessionid", response.cookies)

    def test_authenticated_post_without_csrf_is_rejected(self):
        make_user("csrfuser3")
        client = APIClient(enforce_csrf_checks=True)
        self.assertEqual(login_via_api(client, "csrfuser3").status_code, 200)

        response = client.post(LOGOUT_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")
        # The session must still be valid because the CSRF check rejected the request.
        self.assertEqual(client.get(ME_URL).status_code, 200)

    def test_authenticated_post_with_csrf_token_succeeds(self):
        make_user("csrfuser4")
        client = APIClient(enforce_csrf_checks=True)
        self.assertEqual(login_via_api(client, "csrfuser4").status_code, 200)
        token = client.cookies["csrftoken"].value

        response = client.post(LOGOUT_URL, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_admin_user_management_requires_csrf(self):
        admin = make_admin("csrfadmin")
        client = APIClient(enforce_csrf_checks=True)
        self.assertEqual(login_via_api(client, admin.username).status_code, 200)

        payload = {
            "username": "created_without_csrf",
            "email": "noc@srf.example.com",
            "password": PASSWORD,
            "role": Role.TESTER,
        }
        response = client.post(USERS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")

        token = client.cookies["csrftoken"].value
        ok_response = client.post(
            USERS_URL,
            payload,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(ok_response.status_code, status.HTTP_201_CREATED)

    def test_cors_preflight_allows_credentials_and_csrf_header(self):
        client = APIClient()
        response = client.options(
            LOGIN_URL,
            HTTP_ORIGIN="http://localhost:5173",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type,x-csrftoken",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Access-Control-Allow-Origin"], "http://localhost:5173")
        self.assertEqual(response["Access-Control-Allow-Credentials"], "true")
        self.assertIn("x-csrftoken", response["Access-Control-Allow-Headers"].lower())

    def test_cors_rejects_untrusted_origin_on_auth_endpoint(self):
        response = APIClient().get(ME_URL, HTTP_ORIGIN="http://evil.example")
        self.assertNotIn("Access-Control-Allow-Origin", response)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ServerSideEnforcementTests(TestCase):
    def test_role_change_takes_effect_on_subsequent_request(self):
        admin = make_admin("roleadmin")
        tester = make_user("promoted", role=Role.TESTER)
        admin_client = APIClient()
        login_via_api(admin_client, admin.username)

        tester_client = APIClient()
        login_via_api(tester_client, tester.username)
        self.assertEqual(tester_client.get(USERS_URL).status_code, status.HTTP_403_FORBIDDEN)

        update = admin_client.patch(
            f"{USERS_URL}{tester.id}/",
            {"role": Role.ADMINISTRATOR},
            format="json",
        )
        self.assertEqual(update.status_code, status.HTTP_200_OK)

        # Existing session immediately sees the new role from the database.
        self.assertEqual(tester_client.get(USERS_URL).status_code, status.HTTP_200_OK)

        demote = admin_client.patch(
            f"{USERS_URL}{tester.id}/",
            {"role": Role.DEVELOPER},
            format="json",
        )
        self.assertEqual(demote.status_code, status.HTTP_200_OK)
        self.assertEqual(tester_client.get(USERS_URL).status_code, status.HTTP_403_FORBIDDEN)

    def test_deactivation_immediately_invalidates_existing_sessions(self):
        admin = make_admin("deactadmin")
        victim = make_user("victim", role=Role.DEVELOPER)
        admin_client = APIClient()
        login_via_api(admin_client, admin.username)

        victim_client = APIClient()
        self.assertEqual(login_via_api(victim_client, victim.username).status_code, 200)
        self.assertEqual(victim_client.get(ME_URL).status_code, 200)

        response = admin_client.post(f"{USERS_URL}{victim.id}/deactivate/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.json()["user"]["is_active"])

        self.assertEqual(victim_client.get(ME_URL).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(victim_client.get(USERS_URL).status_code, status.HTTP_403_FORBIDDEN)

        login_attempt = login_via_api(APIClient(), victim.username)
        self.assertEqual(login_attempt.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(login_attempt.json()["error"]["code"], "account_deactivated")

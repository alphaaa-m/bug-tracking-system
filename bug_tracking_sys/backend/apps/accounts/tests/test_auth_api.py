from django.contrib.sessions.models import Session
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User

from .utils import FAST_HASHERS, PASSWORD, login_via_api, make_admin, make_user

LOGIN_URL = "/api/v1/auth/login/"
LOGOUT_URL = "/api/v1/auth/logout/"
ME_URL = "/api/v1/auth/me/"
CSRF_URL = "/api/v1/auth/csrf/"
USERS_URL = "/api/v1/users/"


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class CsrfEndpointTests(TestCase):
    def test_csrf_endpoint_sets_readable_cookie(self):
        client = APIClient()
        response = client.get(CSRF_URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("csrfToken", response.json())
        self.assertIn("csrftoken", response.cookies)
        # The CSRF cookie is intentionally readable by JavaScript; the session
        # cookie remains HttpOnly.
        self.assertFalse(bool(response.cookies["csrftoken"].get("httponly")))


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class LoginTests(TestCase):
    def setUp(self):
        self.user = make_user("alice", email="alice@example.com")

    def test_login_with_username_succeeds_and_returns_safe_user(self):
        client = APIClient()
        response = login_via_api(client, "alice")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["message"], "Login successful.")
        self.assertEqual(data["user"]["username"], "alice")
        self.assertEqual(data["user"]["email"], "alice@example.com")
        self.assertEqual(data["user"]["role"], Role.TESTER)
        self.assertEqual(data["user"]["role_display"], "Tester")
        self.assertNotIn("password", data["user"])
        self.assertNotIn(PASSWORD, response.content.decode())
        self.assertIn("sessionid", response.cookies)

    def test_login_with_email_is_case_insensitive(self):
        client = APIClient()
        response = login_via_api(client, "ALICE@EXAMPLE.COM")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["user"]["username"], "alice")

    def test_login_with_username_is_case_insensitive(self):
        client = APIClient()
        response = login_via_api(client, "ALICE")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["user"]["username"], "alice")

    def test_invalid_password_is_rejected_with_json_envelope(self):
        client = APIClient()
        response = login_via_api(client, "alice", password="WrongPassword!99")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        data = response.json()
        self.assertEqual(data["error"]["code"], "invalid_credentials")
        self.assertEqual(data["error"]["message"], "Invalid username/email or password.")
        self.assertNotIn("sessionid", response.cookies)

    def test_unknown_identifier_is_rejected_with_generic_message(self):
        client = APIClient()
        response = login_via_api(client, "nobody@example.com")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        data = response.json()
        self.assertEqual(data["error"]["code"], "invalid_credentials")
        self.assertEqual(data["error"]["message"], "Invalid username/email or password.")

    def test_missing_fields_return_validation_error_envelope(self):
        client = APIClient()
        response = login_via_api(client, "", password="")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        data = response.json()
        self.assertEqual(data["error"]["code"], "validation_error")
        self.assertEqual(data["error"]["message"], "Request validation failed.")
        self.assertIn("identifier", data["error"]["details"])
        self.assertIn("password", data["error"]["details"])

    def test_deactivated_user_cannot_log_in_even_with_correct_password(self):
        inactive = make_user("inactive", is_active=False)
        client = APIClient()
        response = login_via_api(client, inactive.username)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        data = response.json()
        self.assertEqual(data["error"]["code"], "account_deactivated")
        self.assertIn("deactivated", data["error"]["message"].lower())
        self.assertNotIn("sessionid", response.cookies)

    def test_deactivated_user_with_wrong_password_gets_generic_error(self):
        inactive = make_user("inactive2", is_active=False)
        client = APIClient()
        response = login_via_api(client, inactive.username, password="WrongPassword!99")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.json()["error"]["code"], "invalid_credentials")

    def test_login_rejects_get_method(self):
        client = APIClient()
        response = client.get(LOGIN_URL)
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response.json()["error"]["code"], "method_not_allowed")


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class CurrentUserEndpointTests(TestCase):
    def test_current_user_requires_authentication(self):
        client = APIClient()
        response = client.get(ME_URL)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        data = response.json()
        self.assertIn("error", data)
        self.assertEqual(data["error"]["code"], "not_authenticated")

    def test_current_user_returns_profile_and_capabilities(self):
        user = make_user("bob", email="bob@example.com", role=Role.DEVELOPER)
        client = APIClient()
        login_via_api(client, user.username)

        response = client.get(ME_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()["user"]
        self.assertEqual(data["id"], user.id)
        self.assertEqual(data["username"], "bob")
        self.assertEqual(data["role"], Role.DEVELOPER)
        self.assertEqual(data["role_display"], "Developer")
        self.assertTrue(data["is_active"])
        self.assertFalse(data["capabilities"]["manage_users"])
        self.assertTrue(data["capabilities"]["update_assigned_bug"])
        self.assertNotIn("password", data)

    @override_settings(AUTHENTICATION_BACKENDS=["django.contrib.auth.backends.ModelBackend"])
    def test_all_five_roles_can_login_and_read_current_user(self):
        for role in Role.values:
            with self.subTest(role=role):
                username = f"user_{role}"
                make_user(username, role=role)
                client = APIClient()
                login_response = login_via_api(client, username)
                self.assertEqual(login_response.status_code, status.HTTP_200_OK)
                self.assertEqual(login_response.json()["user"]["role"], role)
                self.assertEqual(
                    login_response.json()["user"]["role_display"],
                    dict(Role.choices)[role],
                )

                me_response = client.get(ME_URL)
                self.assertEqual(me_response.status_code, status.HTTP_200_OK)
                self.assertEqual(me_response.json()["user"]["role"], role)
                self.assertEqual(
                    me_response.json()["user"]["capabilities"],
                    User.objects.get(username=username).capabilities,
                )

    def test_deactivated_user_session_cannot_access_current_user(self):
        user = make_user("willdeactivate")
        client = APIClient()
        login_via_api(client, user.username)

        user.is_active = False
        user.save(update_fields=["is_active"])

        response = client.get(ME_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class LogoutTests(TestCase):
    def test_logout_requires_authentication(self):
        client = APIClient()
        response = client.post(LOGOUT_URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_logout_invalidates_session(self):
        make_user("carol")
        client = APIClient()
        login_response = login_via_api(client, "carol")
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertEqual(client.get(ME_URL).status_code, status.HTTP_200_OK)

        response = client.post(LOGOUT_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["message"], "Logout successful.")

        me_response = client.get(ME_URL)
        self.assertEqual(me_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(me_response.json()["error"]["code"], "not_authenticated")


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class SessionCookieTests(TestCase):
    def test_session_cookie_is_httponly_and_samesite_lax(self):
        make_user("cookieuser")
        client = APIClient()
        response = login_via_api(client, "cookieuser")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        session_cookie = response.cookies["sessionid"]
        self.assertTrue(session_cookie.get("httponly"))
        self.assertEqual(session_cookie.get("samesite"), "Lax")

    def test_two_users_have_independent_sessions(self):
        make_user("first")
        make_user("second")
        client_one = APIClient()
        client_two = APIClient()
        login_via_api(client_one, "first")
        login_via_api(client_two, "second")

        self.assertEqual(client_one.get(ME_URL).json()["user"]["username"], "first")
        self.assertEqual(client_two.get(ME_URL).json()["user"]["username"], "second")

        client_one.post(LOGOUT_URL)
        self.assertEqual(client_one.get(ME_URL).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(client_two.get(ME_URL).status_code, status.HTTP_200_OK)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class AdminUserManagementPermissionTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin_user")
        self.other_users = {
            role: make_user(f"user_{role}", role=role)
            for role in Role.values
            if role != Role.ADMINISTRATOR
        }

    def test_all_roles_can_authenticate(self):
        for role, user in self.other_users.items():
            with self.subTest(role=role):
                client = APIClient()
                self.assertEqual(login_via_api(client, user.username).status_code, 200)
                self.assertEqual(client.get(ME_URL).status_code, 200)

    def test_non_administrators_are_forbidden_from_user_management(self):
        for role, user in self.other_users.items():
            client = APIClient()
            login_via_api(client, user.username)
            requests = [
                ("get", USERS_URL, None),
                ("post", USERS_URL, {"username": "new", "email": "new@example.com", "password": PASSWORD, "role": Role.TESTER}),
                ("get", f"{USERS_URL}{self.admin.id}/", None),
                ("patch", f"{USERS_URL}{self.admin.id}/", {"role": Role.MANAGER}),
                ("post", f"{USERS_URL}{self.admin.id}/deactivate/", None),
                ("post", f"{USERS_URL}{self.admin.id}/activate/", None),
            ]
            for method, url, payload in requests:
                with self.subTest(role=role, method=method, url=url):
                    if method == "get":
                        response = getattr(client, method)(url)
                    elif payload is None:
                        response = getattr(client, method)(url)
                    else:
                        response = getattr(client, method)(url, payload, format="json")
                    self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                    self.assertEqual(response.json()["error"]["code"], "permission_denied")
                    self.assertNotIn("password", response.content.decode())

    def test_non_administrator_cannot_change_own_role_or_privileges(self):
        user = self.other_users[Role.TESTER]
        client = APIClient()
        login_via_api(client, user.username)

        response = client.patch(
            f"{USERS_URL}{user.id}/",
            {"role": Role.ADMINISTRATOR},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        user.refresh_from_db()
        self.assertEqual(user.role, Role.TESTER)

        # /auth/me/ is read-only.
        me_patch = client.patch(ME_URL, {"role": Role.ADMINISTRATOR}, format="json")
        self.assertEqual(me_patch.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        user.refresh_from_db()
        self.assertEqual(user.role, Role.TESTER)

    def test_anonymous_requests_are_rejected(self):
        client = APIClient()
        for method, url in [
            ("get", USERS_URL),
            ("post", USERS_URL),
            ("get", f"{USERS_URL}{self.admin.id}/"),
            ("patch", f"{USERS_URL}{self.admin.id}/"),
            ("post", f"{USERS_URL}{self.admin.id}/deactivate/"),
        ]:
            with self.subTest(method=method, url=url):
                response = getattr(client, method)(url)
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.assertEqual(response.json()["error"]["code"], "not_authenticated")

    def test_administrator_can_access_user_management(self):
        client = APIClient()
        login_via_api(client, self.admin.username)

        response = client.get(USERS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 5)
        self.assertEqual(len(data["results"]), 5)
        for row in data["results"]:
            self.assertNotIn("password", row)

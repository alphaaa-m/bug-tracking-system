"""Shared helpers for accounts API tests."""

from rest_framework.test import APIClient

from apps.accounts.models import Role, User

PASSWORD = "Secur3Pass!2026"

# Fast built-in hasher used only to keep the test suite responsive. Production
# settings retain Django's default PBKDF2 hasher.
FAST_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]


def make_user(
    username,
    *,
    email=None,
    password=PASSWORD,
    role=Role.TESTER,
    is_active=True,
    **extra,
):
    email = email or f"{username}@example.com"
    user = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        role=role,
        is_active=is_active,
        **extra,
    )
    return user


def make_admin(username="admin", **extra):
    return make_user(username, role=Role.ADMINISTRATOR, **extra)


def api_client_for(user):
    """Return an APIClient authenticated as ``user``."""
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def csrf_token_for(client):
    """Fetch a CSRF cookie and return its token."""
    response = client.get("/api/v1/auth/csrf/")
    assert response.status_code == 200, response.content
    return client.cookies["csrftoken"].value


def login_via_api(client, identifier, password=PASSWORD, *, csrf=True):
    """Log in through the real login endpoint."""
    headers = {}
    if csrf:
        token = csrf_token_for(client)
        headers["HTTP_X_CSRFTOKEN"] = token
    return client.post(
        "/api/v1/auth/login/",
        {"identifier": identifier, "password": password},
        format="json",
        **headers,
    )

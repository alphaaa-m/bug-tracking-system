from datetime import datetime
from unittest.mock import patch

from django.db import OperationalError, connection
from django.test import TestCase
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.test import APIClient

from apps.core.exceptions import api_exception_handler
from apps.core.services import check_database_health

HEALTH_URL = "/api/v1/health/"


class DatabaseConnectivityTests(TestCase):
    """Verify the PostgreSQL database is actually reachable."""

    def test_connection_uses_postgresql_backend(self):
        self.assertEqual(connection.vendor, "postgresql")
        self.assertEqual(connection.settings_dict["ENGINE"], "django.db.backends.postgresql")

    def test_database_accepts_queries(self):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            self.assertEqual(cursor.fetchone(), (1,))

    def test_check_database_health_returns_ok(self):
        result = check_database_health()
        self.assertEqual(result, {"status": "ok", "engine": "postgresql"})


class HealthCheckEndpointTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_check_returns_200_and_expected_structure(self):
        response = self.client.get(HEALTH_URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/json")

        data = response.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["service"], "bug-tracking-system-api")
        self.assertEqual(data["api_version"], "v1")
        self.assertEqual(data["message"], "Backend and database are healthy.")
        self.assertEqual(data["database"], {"status": "ok", "engine": "postgresql"})
        self.assertIn("timestamp", data)
        # Timestamp must be valid ISO-8601.
        datetime.fromisoformat(data["timestamp"])

    def test_health_check_is_public(self):
        response = self.client.get(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("WWW-Authenticate", response)

    def test_health_check_returns_503_when_database_unavailable(self):
        failure = {
            "status": "error",
            "engine": "postgresql",
            "detail": "Database connection failed.",
        }
        with patch("apps.core.views.check_database_health", return_value=failure):
            response = self.client.get(HEALTH_URL)

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        data = response.json()
        self.assertEqual(data["status"], "error")
        self.assertEqual(data["database"]["status"], "error")
        self.assertIn("unavailable", data["message"].lower())

    def test_service_catches_database_errors(self):
        with patch("apps.core.services.connection.cursor", side_effect=OperationalError("down")):
            with self.assertLogs("apps.core.services", level="WARNING"):
                result = check_database_health()

        self.assertEqual(result["status"], "error")
        self.assertEqual(result["engine"], "postgresql")
        self.assertEqual(result["detail"], "Database connection failed.")

    def test_service_rejects_unexpected_query_result(self):
        class FakeCursor:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def execute(self, sql):
                return None

            def fetchone(self):
                return (0,)

        with patch("apps.core.services.connection.cursor", return_value=FakeCursor()):
            with self.assertLogs("apps.core.services", level="ERROR"):
                result = check_database_health()

        self.assertEqual(result["status"], "error")


class CorsTests(TestCase):
    def test_configured_react_origin_is_allowed(self):
        response = self.client.get(HEALTH_URL, HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Access-Control-Allow-Origin"], "http://localhost:5173")

    def test_unknown_origin_is_not_allowed(self):
        response = self.client.get(HEALTH_URL, HTTP_ORIGIN="http://evil.example")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("Access-Control-Allow-Origin", response)

    def test_preflight_request_is_allowed(self):
        response = self.client.options(
            HEALTH_URL,
            HTTP_ORIGIN="http://localhost:5173",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Access-Control-Allow-Origin"], "http://localhost:5173")


class ErrorHandlingTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_unknown_api_path_returns_json_404_envelope(self):
        for path in ("/api/v1/does-not-exist/", "/api/v1/", "/api/v1/nested/missing"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                self.assertEqual(response["Content-Type"], "application/json")
                self.assertEqual(response.json(), {
                    "error": {
                        "code": "not_found",
                        "message": "The requested resource was not found.",
                    }
                })

    def test_unexpected_exception_returns_json_500_envelope(self):
        with patch("apps.core.views.check_database_health", side_effect=RuntimeError("boom")):
            with self.assertLogs("apps.core.exceptions", level="ERROR"):
                response = self.client.get(HEALTH_URL)

        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertEqual(response.json(), {
            "error": {
                "code": "internal_server_error",
                "message": "An unexpected error occurred.",
            }
        })

    def test_validation_error_envelope(self):
        exc = ValidationError({"name": ["This field is required."]})
        response = api_exception_handler(exc, {})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"]["code"], "validation_error")
        self.assertEqual(response.data["error"]["message"], "Request validation failed.")
        self.assertIn("name", response.data["error"]["details"])

    def test_api_exception_envelope(self):
        exc = APIException("Something went wrong.")
        exc.status_code = status.HTTP_409_CONFLICT
        response = api_exception_handler(exc, {})
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["error"]["code"], "error")
        self.assertEqual(response.data["error"]["message"], "Something went wrong.")

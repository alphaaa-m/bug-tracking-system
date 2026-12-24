"""Core API views."""

from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import check_database_health

SERVICE_NAME = "bug-tracking-system-api"
API_VERSION = "v1"


class HealthCheckView(APIView):
    """Health-check endpoint that also verifies database connectivity.

    ``GET /api/v1/health/`` is public so monitoring tools and the React client
    can verify the backend and database without authentication.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        database = check_database_health()
        healthy = database.get("status") == "ok"

        payload = {
            "status": "ok" if healthy else "error",
            "service": SERVICE_NAME,
            "api_version": API_VERSION,
            "timestamp": timezone.now().isoformat(),
            "message": (
                "Backend and database are healthy."
                if healthy
                else "Backend is running but the database is unavailable."
            ),
            "database": database,
        }
        http_status = status.HTTP_200_OK if healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(payload, status=http_status)

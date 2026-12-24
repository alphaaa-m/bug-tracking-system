from django.http import JsonResponse
from django.urls import path, re_path

from .exceptions import error_payload
from .views import HealthCheckView


def api_not_found(request, *args, **kwargs):
    """Return the standard JSON 404 envelope for unknown API routes."""
    return JsonResponse(
        error_payload("not_found", "The requested resource was not found."),
        status=404,
    )


app_name = "core"

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health"),
    # Catch-all keeps API 404 responses JSON even when DEBUG=True.
    re_path(r"^.*$", api_not_found, name="api_not_found"),
]

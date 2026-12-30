"""Root URL configuration for the project.

API endpoints are versioned under /api/v1/.
"""

from django.contrib import admin
from django.urls import include, path

from apps.core.exceptions import json_404, json_500

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.projects.urls")),
    path("api/v1/", include("apps.bugs.urls")),
    path("api/v1/", include("apps.core.urls")),
]

handler404 = json_404
handler500 = json_500

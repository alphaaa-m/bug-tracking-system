from django.urls import path

from .views import (
    ProjectDetailView,
    ProjectListCreateView,
    ProjectMemberDetailView,
    ProjectMemberListCreateView,
    ProjectModuleDetailView,
    ProjectModuleListCreateView,
)

app_name = "projects"

urlpatterns = [
    path("projects/", ProjectListCreateView.as_view(), name="project-list"),
    path("projects/<int:pk>/", ProjectDetailView.as_view(), name="project-detail"),
    path(
        "projects/<int:pk>/members/",
        ProjectMemberListCreateView.as_view(),
        name="project-member-list",
    ),
    path(
        "projects/<int:pk>/members/<int:user_id>/",
        ProjectMemberDetailView.as_view(),
        name="project-member-detail",
    ),
    path(
        "projects/<int:pk>/modules/",
        ProjectModuleListCreateView.as_view(),
        name="project-module-list",
    ),
    path(
        "projects/<int:pk>/modules/<int:module_id>/",
        ProjectModuleDetailView.as_view(),
        name="project-module-detail",
    ),
]

from django.contrib import admin

from .models import Module, Project, ProjectMembership


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("name", "project_key", "start_date", "end_date", "created_by")
    search_fields = ("name", "project_key", "description")
    readonly_fields = ("created_by", "created_at", "updated_at")


@admin.register(ProjectMembership)
class ProjectMembershipAdmin(admin.ModelAdmin):
    list_display = ("project", "user", "project_role", "added_by", "created_at")
    list_filter = ("project_role",)
    search_fields = ("project__name", "user__username", "user__email")
    readonly_fields = ("added_by", "created_at")


@admin.register(Module)
class ModuleAdmin(admin.ModelAdmin):
    list_display = ("name", "project", "created_by", "created_at")
    search_fields = ("name", "description", "project__name")
    readonly_fields = ("created_by", "created_at", "updated_at")

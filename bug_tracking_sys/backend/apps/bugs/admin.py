from django.contrib import admin

from .models import Attachment, Bug


@admin.register(Bug)
class BugAdmin(admin.ModelAdmin):
    list_display = (
        "bug_id",
        "title",
        "project",
        "module",
        "severity",
        "priority",
        "status",
        "reporter",
        "created_at",
    )
    list_filter = ("severity", "priority", "status", "source_type", "project")
    search_fields = ("bug_id", "title", "description")
    readonly_fields = ("bug_id", "source_type", "created_at", "updated_at")


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = (
        "original_filename",
        "bug",
        "content_type",
        "file_size",
        "uploaded_by",
        "created_at",
    )
    search_fields = ("original_filename", "bug__bug_id")
    readonly_fields = (
        "stored_filename",
        "file",
        "content_type",
        "file_size",
        "created_at",
    )

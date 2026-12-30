"""Serializers for bug reporting, editing, duplicates, and attachments."""

from django.urls import reverse
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.projects.models import Module, Project
from apps.projects.permissions import user_can_view_project

from .models import Attachment, Bug, BugStatus, Priority, Severity, SourceType
from .permissions import can_edit_bug, can_upload_attachments

REQUIRED_MESSAGE = "This field is required."
BLANK_MESSAGE = "This field may not be blank."


def _required_text_field(*, max_length=None, multiline=False):
    kwargs = {
        "required": True,
        "allow_blank": True,  # custom validation below gives consistent messages
        "trim_whitespace": True,
        "error_messages": {"required": REQUIRED_MESSAGE, "null": REQUIRED_MESSAGE},
    }
    if max_length is not None:
        kwargs["max_length"] = max_length
    field_class = serializers.CharField
    return field_class(**kwargs)


class BugSerializer(serializers.ModelSerializer):
    """Read representation of a bug with safe related metadata."""

    severity_display = serializers.CharField(source="get_severity_display", read_only=True)
    priority_display = serializers.CharField(source="get_priority_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    source_type_display = serializers.CharField(
        source="get_source_type_display", read_only=True
    )
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_key = serializers.CharField(source="project.project_key", read_only=True)
    module_name = serializers.CharField(source="module.name", read_only=True)
    reporter_username = serializers.CharField(source="reporter.username", read_only=True)
    assignee_username = serializers.SerializerMethodField()
    attachments_count = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = Bug
        fields = [
            "id",
            "bug_id",
            "title",
            "description",
            "steps_to_reproduce",
            "expected_result",
            "actual_result",
            "severity",
            "severity_display",
            "priority",
            "priority_display",
            "status",
            "status_display",
            "environment",
            "project",
            "project_name",
            "project_key",
            "module",
            "module_name",
            "reporter",
            "reporter_username",
            "assignee",
            "assignee_username",
            "source_type",
            "source_type_display",
            "attachments_count",
            "permissions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_assignee_username(self, obj):
        return obj.assignee.username if obj.assignee_id else None

    def get_attachments_count(self, obj):
        annotated = getattr(obj, "attachment_count", None)
        if annotated is not None:
            return annotated
        return obj.attachments.count()

    def get_permissions(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        return {
            "can_edit": can_edit_bug(user, obj),
            "can_upload_attachments": can_upload_attachments(user, obj),
        }


class BugCreateSerializer(serializers.ModelSerializer):
    """Validate and create a manual bug report.

    Reporter, status, source type, bug ID, timestamps, and assignee are never
    accepted from the client; the view sets reporter/status/source type.
    """

    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        error_messages={
            "required": REQUIRED_MESSAGE,
            "null": REQUIRED_MESSAGE,
            "does_not_exist": "Project not found.",
            "incorrect_type": "Invalid project id.",
        },
    )
    module = serializers.PrimaryKeyRelatedField(
        queryset=Module.objects.all(),
        error_messages={
            "required": REQUIRED_MESSAGE,
            "null": REQUIRED_MESSAGE,
            "does_not_exist": "Invalid module.",
            "incorrect_type": "Invalid module id.",
        },
    )
    title = _required_text_field(max_length=255)
    description = _required_text_field()
    steps_to_reproduce = _required_text_field()
    expected_result = _required_text_field()
    actual_result = _required_text_field()
    environment = _required_text_field()
    severity = serializers.ChoiceField(
        choices=Severity.choices,
        error_messages={
            "required": REQUIRED_MESSAGE,
            "invalid_choice": "Invalid severity. Choose Critical, High, Medium, or Low.",
        },
    )
    priority = serializers.ChoiceField(
        choices=Priority.choices,
        error_messages={
            "required": REQUIRED_MESSAGE,
            "invalid_choice": "Invalid priority. Choose Urgent, High, Medium, or Low.",
        },
    )

    class Meta:
        model = Bug
        fields = [
            "project",
            "module",
            "title",
            "description",
            "steps_to_reproduce",
            "expected_result",
            "actual_result",
            "severity",
            "priority",
            "environment",
        ]

    def _validate_required_text(self, value, label):
        text = (value or "").strip()
        if not text:
            raise serializers.ValidationError(f"{label} is required.")
        return text

    def validate_title(self, value):
        return self._validate_required_text(value, "Title")

    def validate_description(self, value):
        return self._validate_required_text(value, "Description")

    def validate_steps_to_reproduce(self, value):
        return self._validate_required_text(value, "Steps to reproduce")

    def validate_expected_result(self, value):
        return self._validate_required_text(value, "Expected result")

    def validate_actual_result(self, value):
        return self._validate_required_text(value, "Actual result")

    def validate_environment(self, value):
        return self._validate_required_text(value, "Environment")

    def validate_project(self, project):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user_can_view_project(user, project):
            # Do not reveal whether the project exists.
            raise NotFound("The requested resource was not found.")
        return project

    def validate(self, attrs):
        project = attrs.get("project")
        module = attrs.get("module")
        if project is not None and module is not None:
            if module.project_id != project.pk:
                raise serializers.ValidationError(
                    {
                        "module": [
                            "Selected module does not belong to the selected project."
                        ]
                    }
                )
        return attrs


class BugUpdateSerializer(serializers.ModelSerializer):
    """Validate permitted partial bug updates.

    Project, bug ID, reporter, assignee, status, source type, and timestamps
    are not writable through this serializer and are silently ignored if sent.
    """

    title = _required_text_field(max_length=255)
    description = _required_text_field()
    steps_to_reproduce = _required_text_field()
    expected_result = _required_text_field()
    actual_result = _required_text_field()
    environment = _required_text_field()
    module = serializers.PrimaryKeyRelatedField(
        queryset=Module.objects.all(),
        error_messages={
            "null": "Module is required.",
            "does_not_exist": "Invalid module.",
            "incorrect_type": "Invalid module id.",
        },
    )

    class Meta:
        model = Bug
        fields = [
            "title",
            "description",
            "steps_to_reproduce",
            "expected_result",
            "actual_result",
            "severity",
            "priority",
            "environment",
            "module",
        ]
        extra_kwargs = {
            "severity": {
                "required": False,
                "error_messages": {
                    "invalid_choice": (
                        "Invalid severity. Choose Critical, High, Medium, or Low."
                    )
                },
            },
            "priority": {
                "required": False,
                "error_messages": {
                    "invalid_choice": (
                        "Invalid priority. Choose Urgent, High, Medium, or Low."
                    )
                },
            },
        }

    def _validate_required_text(self, value, label):
        text = (value or "").strip()
        if not text:
            raise serializers.ValidationError(f"{label} is required.")
        return text

    def validate_title(self, value):
        return self._validate_required_text(value, "Title")

    def validate_description(self, value):
        return self._validate_required_text(value, "Description")

    def validate_steps_to_reproduce(self, value):
        return self._validate_required_text(value, "Steps to reproduce")

    def validate_expected_result(self, value):
        return self._validate_required_text(value, "Expected result")

    def validate_actual_result(self, value):
        return self._validate_required_text(value, "Actual result")

    def validate_environment(self, value):
        return self._validate_required_text(value, "Environment")

    def validate(self, attrs):
        if "module" in attrs and self.instance is not None:
            module = attrs["module"]
            if module.project_id != self.instance.project_id:
                raise serializers.ValidationError(
                    {
                        "module": [
                            "Selected module does not belong to the selected project."
                        ]
                    }
                )
        return attrs


class DuplicateCheckSerializer(serializers.Serializer):
    """Input for advisory duplicate suggestions."""

    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        error_messages={
            "required": REQUIRED_MESSAGE,
            "null": REQUIRED_MESSAGE,
            "does_not_exist": "Project not found.",
            "incorrect_type": "Invalid project id.",
        },
    )
    module = serializers.PrimaryKeyRelatedField(
        queryset=Module.objects.all(),
        required=False,
        allow_null=True,
        error_messages={
            "does_not_exist": "Invalid module.",
            "incorrect_type": "Invalid module id.",
        },
    )
    title = serializers.CharField(
        max_length=255,
        required=True,
        allow_blank=True,
        trim_whitespace=True,
        error_messages={"required": REQUIRED_MESSAGE, "null": REQUIRED_MESSAGE},
    )
    description = serializers.CharField(
        required=False, allow_blank=True, default="", trim_whitespace=True
    )
    steps_to_reproduce = serializers.CharField(
        required=False, allow_blank=True, default="", trim_whitespace=True
    )

    def validate_project(self, project):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user_can_view_project(user, project):
            raise NotFound("The requested resource was not found.")
        return project

    def validate_title(self, value):
        title = (value or "").strip()
        if not title:
            raise serializers.ValidationError("Title is required.")
        return title

    def validate(self, attrs):
        project = attrs.get("project")
        module = attrs.get("module")
        if project is not None and module is not None:
            if module.project_id != project.pk:
                raise serializers.ValidationError(
                    {
                        "module": [
                            "Selected module does not belong to the selected project."
                        ]
                    }
                )
        return attrs


class AttachmentSerializer(serializers.ModelSerializer):
    """Safe attachment metadata; never exposes storage paths or media URLs."""

    uploaded_by_username = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = [
            "id",
            "bug",
            "original_filename",
            "content_type",
            "file_size",
            "uploaded_by",
            "uploaded_by_username",
            "download_url",
            "created_at",
        ]
        read_only_fields = fields

    def get_uploaded_by_username(self, obj):
        return obj.uploaded_by.username if obj.uploaded_by_id else None

    def get_download_url(self, obj):
        return reverse(
            "bugs:attachment-download",
            kwargs={"pk": obj.bug_id, "attachment_id": obj.pk},
        )


__all__ = [
    "AttachmentSerializer",
    "BugCreateSerializer",
    "BugSerializer",
    "BugStatus",
    "BugUpdateSerializer",
    "DuplicateCheckSerializer",
    "SourceType",
]

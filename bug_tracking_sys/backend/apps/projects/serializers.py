"""Serializers for projects, project memberships, and modules."""

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.accounts.serializers import UserSerializer

from .models import Module, Project, ProjectMembership, ProjectRole

User = get_user_model()


def _current_value(instance, field, default=None):
    if instance is None:
        return default
    return getattr(instance, field, default)


class ProjectSerializer(serializers.ModelSerializer):
    """Read representation of a project."""

    created_by_username = serializers.SerializerMethodField()
    members_count = serializers.SerializerMethodField()
    modules_count = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "description",
            "project_key",
            "start_date",
            "end_date",
            "created_by",
            "created_by_username",
            "members_count",
            "modules_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_created_by_username(self, obj):
        return obj.created_by.username if obj.created_by else None

    def get_members_count(self, obj):
        return obj.memberships.count()

    def get_modules_count(self, obj):
        return obj.modules.count()


class ProjectWriteSerializer(serializers.ModelSerializer):
    """Create or partial-update a project."""

    name = serializers.CharField(max_length=200, allow_blank=True, trim_whitespace=True)
    project_key = serializers.CharField(
        max_length=50, allow_blank=True, trim_whitespace=True
    )
    description = serializers.CharField(
        required=False, allow_blank=True, trim_whitespace=True
    )
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "description",
            "project_key",
            "start_date",
            "end_date",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]

    def validate_name(self, value):
        name = (value or "").strip()
        if not name:
            raise serializers.ValidationError("Project name is required.")
        return name

    def validate_project_key(self, value):
        key = (value or "").strip()
        if not key:
            raise serializers.ValidationError("Project key is required.")
        existing = Project.objects.filter(project_key__iexact=key)
        if self.instance is not None:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError(
                "A project with this key already exists."
            )
        return key

    def validate(self, attrs):
        start_date = attrs.get("start_date", _current_value(self.instance, "start_date"))
        if "end_date" in attrs:
            end_date = attrs.get("end_date")
        else:
            end_date = _current_value(self.instance, "end_date")
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": ["End date cannot be earlier than start date."]}
            )
        return attrs


class MemberActorSerializer(serializers.ModelSerializer):
    """Minimal safe representation of a user referenced by a membership."""

    class Meta:
        model = User
        fields = ["id", "username", "role"]
        read_only_fields = fields


class ProjectMembershipSerializer(serializers.ModelSerializer):
    """Read representation of a project membership."""

    project = serializers.IntegerField(source="project_id", read_only=True)
    user = UserSerializer(read_only=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    project_role_display = serializers.CharField(
        source="get_project_role_display", read_only=True
    )
    added_by = MemberActorSerializer(read_only=True)
    added_by_username = serializers.SerializerMethodField()

    class Meta:
        model = ProjectMembership
        fields = [
            "id",
            "project",
            "user",
            "user_id",
            "project_role",
            "project_role_display",
            "added_by",
            "added_by_username",
            "created_at",
        ]
        read_only_fields = fields

    def get_added_by_username(self, obj):
        return obj.added_by.username if obj.added_by else None


class ProjectMembershipCreateSerializer(serializers.Serializer):
    """Validate adding an existing active user to a project."""

    user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        error_messages={
            "required": "A user is required.",
            "does_not_exist": "User does not exist.",
            "incorrect_type": "Invalid user id.",
        },
    )
    project_role = serializers.CharField(
        required=False, default=ProjectRole.MEMBER
    )

    def validate_user(self, user):
        if not user.is_active:
            raise serializers.ValidationError(
                "Deactivated users cannot be added to a project."
            )
        return user

    def validate_project_role(self, value):
        role = (value or "").strip()
        if role == "administrator":
            raise serializers.ValidationError(
                "Administrator privileges cannot be assigned through project membership."
            )
        if role not in ProjectRole.values:
            raise serializers.ValidationError("Invalid project role.")
        return role

    def validate(self, attrs):
        project = self.context.get("project")
        if project is not None:
            exists = ProjectMembership.objects.filter(
                project=project, user=attrs["user"]
            ).exists()
            if exists:
                raise serializers.ValidationError(
                    {"user": ["This user is already a member of this project."]}
                )
        return attrs

    def create(self, validated_data):
        return ProjectMembership.objects.create(**validated_data)


class ModuleSerializer(serializers.ModelSerializer):
    """Read representation of a module."""

    created_by_username = serializers.SerializerMethodField()

    class Meta:
        model = Module
        fields = [
            "id",
            "project",
            "name",
            "description",
            "created_by",
            "created_by_username",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_created_by_username(self, obj):
        return obj.created_by.username if obj.created_by else None


class ModuleWriteSerializer(serializers.ModelSerializer):
    """Create or partial-update a module within a project."""

    name = serializers.CharField(max_length=150, allow_blank=True, trim_whitespace=True)
    description = serializers.CharField(
        required=False, allow_blank=True, trim_whitespace=True
    )

    class Meta:
        model = Module
        fields = [
            "id",
            "project",
            "name",
            "description",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "project", "created_by", "created_at", "updated_at"]

    def validate_name(self, value):
        name = (value or "").strip()
        if not name:
            raise serializers.ValidationError("Module name is required.")
        project = self.context.get("project")
        if project is not None:
            duplicate = Module.objects.filter(project=project, name__iexact=name)
            if self.instance is not None:
                duplicate = duplicate.exclude(pk=self.instance.pk)
            if duplicate.exists():
                raise serializers.ValidationError(
                    "A module with this name already exists in this project."
                )
        return name

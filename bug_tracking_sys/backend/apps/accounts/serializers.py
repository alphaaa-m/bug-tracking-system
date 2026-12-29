"""Serializers for authentication and administrator user management."""

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Role, User


def _validate_password_for_user(password, *, username="", email="", first_name="", last_name=""):
    candidate = User(
        username=username or "",
        email=email or "",
        first_name=first_name or "",
        last_name=last_name or "",
    )
    try:
        validate_password(password, user=candidate)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({"password": list(exc.messages)}) from exc
    return password


class UserSerializer(serializers.ModelSerializer):
    """Safe representation of a user. Never exposes password or session data."""

    role_display = serializers.CharField(source="get_role_display", read_only=True)
    capabilities = serializers.DictField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "role_display",
            "is_active",
            "capabilities",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254, trim_whitespace=True)
    password = serializers.CharField(trim_whitespace=False, write_only=True)

    def validate_identifier(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Username or email is required.")
        return value

    def validate_password(self, value):
        if value == "":
            raise serializers.ValidationError("Password is required.")
        return value


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=Role.choices)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "role_display",
            "capabilities",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_active", "role_display", "capabilities", "created_at", "updated_at"]

    def validate_username(self, value):
        username = value.strip()
        if not username:
            raise serializers.ValidationError("Username is required.")
        existing = User.objects.filter(username__iexact=username)
        if self.instance is not None:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return username

    def validate_email(self, value):
        email = value.strip()
        existing = User.objects.filter(email__iexact=email)
        if self.instance is not None:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return email

    def validate(self, attrs):
        attrs["password"] = _validate_password_for_user(
            attrs.get("password"),
            username=attrs.get("username", ""),
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User.objects.create_user(password=password, **validated_data)
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False)
    password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=False,
        trim_whitespace=False,
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "role_display",
            "capabilities",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_active", "role_display", "capabilities", "created_at", "updated_at"]
        extra_kwargs = {
            "username": {"required": False},
            "first_name": {"required": False},
            "last_name": {"required": False},
            "role": {"required": False},
        }

    def validate_username(self, value):
        username = value.strip()
        if not username:
            raise serializers.ValidationError("Username is required.")
        existing = User.objects.filter(username__iexact=username)
        if self.instance is not None:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return username

    def validate_email(self, value):
        email = value.strip()
        existing = User.objects.filter(email__iexact=email)
        if self.instance is not None:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return email

    def validate(self, attrs):
        if "password" in attrs:
            attrs["password"] = _validate_password_for_user(
                attrs["password"],
                username=attrs.get("username", self.instance.username if self.instance else ""),
                email=attrs.get("email", self.instance.email if self.instance else ""),
                first_name=attrs.get("first_name", self.instance.first_name if self.instance else ""),
                last_name=attrs.get("last_name", self.instance.last_name if self.instance else ""),
            )
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance

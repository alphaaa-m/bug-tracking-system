"""Authentication and administrator user-management API views."""

import logging

from django.contrib.auth import login as django_login
from django.contrib.auth import logout as django_logout
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Role, User, UserAuditLog
from .permissions import IsActiveAuthenticated, IsAdministrator
from .serializers import (
    LoginSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from .services import invalidate_user_sessions, log_account_action

logger = logging.getLogger(__name__)


class InvalidCredentials(APIException):
    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = "Invalid username/email or password."
    default_code = "invalid_credentials"


class AccountDeactivated(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "This account has been deactivated. Contact an administrator."
    default_code = "account_deactivated"


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfTokenView(APIView):
    """Issue a CSRF cookie so the SPA can send the X-CSRFToken header."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        from django.middleware.csrf import get_token

        return Response({"csrfToken": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    """Authenticate a user by username or email and establish a session."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        identifier = serializer.validated_data["identifier"]
        password = serializer.validated_data["password"]

        user = User.objects.filter(username__iexact=identifier).first()
        if user is None:
            user = User.objects.filter(email__iexact=identifier).first()

        if user is None or not user.check_password(password):
            logger.info("Failed login attempt for identifier=%s", identifier)
            raise InvalidCredentials()

        if not user.is_active:
            logger.info("Rejected login for deactivated account username=%s", user.username)
            raise AccountDeactivated()

        # Django's ModelBackend is explicitly selected so login() does not
        # depend on a backend attribute set by authenticate().
        django_login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        logger.info("Successful login username=%s role=%s", user.username, user.role)

        return Response({"message": "Login successful.", "user": UserSerializer(user).data})


class LogoutView(APIView):
    """End the active session and invalidate its session record."""

    permission_classes = [IsActiveAuthenticated]

    def post(self, request):
        django_logout(request)
        return Response({"message": "Logout successful."})


class MeView(APIView):
    """Return the currently authenticated user."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        return Response({"user": UserSerializer(request.user).data})


class UserListCreateView(APIView):
    """List users or create a new user. Administrator only."""

    permission_classes = [IsAdministrator]

    def get(self, request):
        queryset = User.objects.all().order_by("id")

        search = (request.query_params.get("search") or "").strip()
        if search:
            from django.db.models import Q

            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )

        role_filter = (request.query_params.get("role") or "").strip()
        if role_filter:
            if role_filter not in Role.values:
                raise ValidationError({"role": ["Unknown role filter."]})
            queryset = queryset.filter(role=role_filter)

        active_filter = (request.query_params.get("is_active") or "").strip().lower()
        if active_filter in {"true", "1"}:
            queryset = queryset.filter(is_active=True)
        elif active_filter in {"false", "0"}:
            queryset = queryset.filter(is_active=False)
        elif active_filter:
            raise ValidationError({"is_active": ["Use true or false."]})

        users = list(queryset)
        return Response(
            {
                "count": len(users),
                "results": UserSerializer(users, many=True).data,
            }
        )

    def post(self, request):
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        log_account_action(
            actor=request.user,
            target=user,
            action=UserAuditLog.Action.CREATED,
            description=f"Created user {user.username} with role {user.role_display}.",
            details={"username": user.username, "email": user.email, "role": user.role},
        )

        return Response(
            {"message": "User created successfully.", "user": UserSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )


def _active_admin_count(exclude_pk=None):
    queryset = User.objects.filter(role=Role.ADMINISTRATOR, is_active=True)
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.count()


class UserDetailView(APIView):
    """Retrieve or edit a user account. Administrator only."""

    permission_classes = [IsAdministrator]

    def get_object(self, pk):
        return get_object_or_404(User, pk=pk)

    def get(self, request, pk):
        user = self.get_object(pk)
        return Response({"user": UserSerializer(user).data})

    def patch(self, request, pk):
        user = self.get_object(pk)
        old_values = {
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
        }
        old_role = user.role

        serializer = UserUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        new_role = serializer.validated_data.get("role", user.role)
        if old_role == Role.ADMINISTRATOR and new_role != Role.ADMINISTRATOR:
            if user.pk == request.user.pk:
                raise ValidationError(
                    {"role": ["Administrators cannot remove their own administrator role."]}
                )
            if _active_admin_count(exclude_pk=user.pk) == 0:
                raise ValidationError(
                    {"role": ["At least one active administrator account must remain."]}
                )

        user = serializer.save()

        changed = {
            field: {"old": old_values[field], "new": getattr(user, field)}
            for field in old_values
            if old_values[field] != getattr(user, field)
        }
        if "password" in request.data and request.data.get("password"):
            changed["password"] = {"old": "***", "new": "***"}

        if old_role != user.role:
            log_account_action(
                actor=request.user,
                target=user,
                action=UserAuditLog.Action.ROLE_CHANGED,
                description=(
                    f"Changed role for {user.username} from {old_role} to {user.role}."
                ),
                details={"changes": changed},
            )
        elif changed:
            log_account_action(
                actor=request.user,
                target=user,
                action=UserAuditLog.Action.UPDATED,
                description=f"Updated user {user.username}.",
                details={"changes": changed},
            )

        return Response({"message": "User updated successfully.", "user": UserSerializer(user).data})


class UserActivationBaseView(APIView):
    permission_classes = [IsAdministrator]
    activate = True

    def post(self, request, pk):
        user = get_object_or_404(User, pk=pk)

        if not self.activate:
            if user.pk == request.user.pk:
                raise ValidationError(
                    {"detail": ["You cannot deactivate your own account."]}
                )
            if (
                user.is_active
                and user.role == Role.ADMINISTRATOR
                and _active_admin_count(exclude_pk=user.pk) == 0
            ):
                raise ValidationError(
                    {"detail": ["At least one active administrator account must remain."]}
                )

        changed = user.is_active != self.activate
        if changed:
            user.is_active = self.activate
            user.save(update_fields=["is_active", "updated_at"])

            if self.activate:
                log_account_action(
                    actor=request.user,
                    target=user,
                    action=UserAuditLog.Action.ACTIVATED,
                    description=f"Activated account {user.username}.",
                )
            else:
                deleted_sessions = invalidate_user_sessions(user)
                log_account_action(
                    actor=request.user,
                    target=user,
                    action=UserAuditLog.Action.DEACTIVATED,
                    description=f"Deactivated account {user.username}.",
                    details={"invalidated_sessions": deleted_sessions},
                )

        action_label = "activated" if self.activate else "deactivated"
        return Response(
            {
                "message": f"User {action_label} successfully.",
                "user": UserSerializer(user).data,
            }
        )


class UserActivateView(UserActivationBaseView):
    activate = True


class UserDeactivateView(UserActivationBaseView):
    activate = False

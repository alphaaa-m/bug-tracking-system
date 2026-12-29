"""Consistent JSON error handling for the API and the project."""

import logging

from django.core.exceptions import PermissionDenied
from django.db import DatabaseError
from django.http import Http404, JsonResponse
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response

logger = logging.getLogger(__name__)

GENERIC_ERROR_MESSAGE = "Request could not be processed."


def error_payload(code: str, message: str, details=None) -> dict:
    """Build the standard error response envelope.

    Shape::

        {"error": {"code": "...", "message": "...", "details": ...}}
    """
    error = {"code": code, "message": message}
    if details is not None:
        error["details"] = details
    return {"error": error}


def api_exception_handler(exc, context):
    """DRF exception handler that returns a consistent JSON error envelope."""
    if isinstance(exc, Http404):
        return Response(
            error_payload("not_found", "The requested resource was not found."),
            status=status.HTTP_404_NOT_FOUND,
        )

    if isinstance(exc, PermissionDenied):
        return Response(
            error_payload(
                "permission_denied",
                "You do not have permission to perform this action.",
            ),
            status=status.HTTP_403_FORBIDDEN,
        )

    if isinstance(exc, ValidationError):
        return Response(
            error_payload(
                "validation_error",
                "Request validation failed.",
                exc.detail,
            ),
            status=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(exc, APIException):
        code = getattr(exc, "default_code", None) or "api_error"
        detail = exc.detail
        details = None

        if isinstance(detail, dict) and len(detail) == 1 and "detail" in detail:
            message = str(detail["detail"])
        elif isinstance(detail, (dict, list)):
            message = GENERIC_ERROR_MESSAGE
            details = detail
        else:
            message = str(detail)

        return Response(
            error_payload(code, message, details),
            status=exc.status_code,
        )

    if isinstance(exc, DatabaseError):
        logger.error(
            "Database error while handling API request",
            exc_info=(type(exc), exc, exc.__traceback__),
        )
        return Response(
            error_payload(
                "database_error",
                "A database error occurred. Please try again later.",
            ),
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    logger.error(
        "Unhandled API exception",
        exc_info=(type(exc), exc, exc.__traceback__),
    )
    return Response(
        error_payload("internal_server_error", "An unexpected error occurred."),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


def csrf_failure(request, reason=""):
    """JSON handler for CSRF verification failures."""
    return JsonResponse(
        error_payload(
            "csrf_failed",
            "CSRF verification failed. Refresh the page and try again.",
        ),
        status=403,
    )


def json_404(request, exception=None):
    """JSON handler for unmatched URLs when DEBUG is False."""
    return JsonResponse(
        error_payload("not_found", "The requested resource was not found."),
        status=404,
    )


def json_500(request):
    """JSON handler for unhandled server errors when DEBUG is False."""
    return JsonResponse(
        error_payload("internal_server_error", "An unexpected error occurred."),
        status=500,
    )

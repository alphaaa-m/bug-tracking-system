"""Account services: session invalidation and audit logging."""

import logging

from django.contrib.sessions.models import Session
from django.utils import timezone

from .models import UserAuditLog

logger = logging.getLogger(__name__)


def invalidate_user_sessions(user) -> int:
    """Delete every active session belonging to ``user``.

    Called when an account is deactivated so existing sessions cannot continue
    to be used even if they were created before the change. Returns the number
    of deleted sessions.
    """
    deleted = 0
    user_id = str(user.pk)

    for session in Session.objects.filter(expire_date__gte=timezone.now()).iterator():
        try:
            data = session.get_decoded()
        except Exception:  # noqa: BLE001 - corrupt sessions are ignored
            continue
        if data.get("_auth_user_id") == user_id:
            session.delete()
            deleted += 1

    return deleted


def log_account_action(actor, target, action, description="", details=None) -> UserAuditLog:
    """Persist an administrative audit record for user management actions."""
    entry = UserAuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        target=target,
        action=action,
        description=description[:255],
        details=details or {},
    )
    logger.info(
        "Account audit: action=%s target=%s actor=%s",
        action,
        target.username,
        actor.username if getattr(actor, "is_authenticated", False) else "system",
    )
    return entry

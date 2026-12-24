"""Core service functions."""

import logging

from django.db import connection

logger = logging.getLogger(__name__)


def check_database_health() -> dict:
    """Verify the configured database is reachable by running ``SELECT 1``.

    Returns a JSON-serializable dictionary describing the database status.
    Connection errors are logged server-side and never exposed to the client.
    """
    engine = connection.vendor

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            row = cursor.fetchone()
    except Exception as exc:  # noqa: BLE001 - health checks must never raise
        logger.warning("Database health check failed: %s", exc)
        return {
            "status": "error",
            "engine": engine,
            "detail": "Database connection failed.",
        }

    if not row or row[0] != 1:
        logger.error("Database health check returned an unexpected result: %r", row)
        return {
            "status": "error",
            "engine": engine,
            "detail": "Database health check returned an unexpected result.",
        }

    return {"status": "ok", "engine": engine}

"""Shared helpers for Phase 4 bug API tests."""

from django.core.files.uploadedfile import SimpleUploadedFile

from apps.accounts.models import Role
from apps.accounts.tests.utils import (
    FAST_HASHERS,
    PASSWORD,
    api_client_for,
    csrf_token_for,
    login_via_api,
    make_admin,
    make_user,
)
from apps.bugs.models import Bug
from apps.projects.models import ProjectRole
from apps.projects.tests.utils import (
    add_member,
    make_module,
    make_project,
    member_url,
    members_url,
    module_url,
    modules_url,
    project_url,
)

BUGS_URL = "/api/v1/bugs/"
CHECK_DUPLICATES_URL = "/api/v1/bugs/check-duplicates/"
FILTER_OPTIONS_URL = "/api/v1/bugs/filter-options/"

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 24
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 24
PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
TXT_BYTES = b"Step 1: open the settings page.\nStep 2: save.\n"


def bug_url(bug):
    return f"{BUGS_URL}{bug.pk}/"


def attachments_url(bug):
    return f"{BUGS_URL}{bug.pk}/attachments/"


def attachment_download_url(bug, attachment):
    return f"{BUGS_URL}{bug.pk}/attachments/{attachment.pk}/download/"


def make_bug(
    *,
    project,
    module,
    reporter,
    title="Login button does nothing",
    description="Clicking the login button on the sign-in page has no effect.",
    steps_to_reproduce="1. Open /login\n2. Enter valid credentials\n3. Click Login",
    expected_result="The user is signed in and redirected to the dashboard.",
    actual_result="Nothing happens and the page stays on /login.",
    environment="Chrome 125 on Windows 11",
    severity="high",
    priority="high",
    status="new",
    source_type="manual",
    assignee=None,
):
    return Bug.objects.create(
        project=project,
        module=module,
        reporter=reporter,
        title=title,
        description=description,
        steps_to_reproduce=steps_to_reproduce,
        expected_result=expected_result,
        actual_result=actual_result,
        environment=environment,
        severity=severity,
        priority=priority,
        status=status,
        source_type=source_type,
        assignee=assignee,
    )


def bug_payload(project, module, **overrides):
    payload = {
        "project": project.pk,
        "module": module.pk,
        "title": "Checkout total is calculated incorrectly",
        "description": "The cart total does not include the shipping fee.",
        "steps_to_reproduce": "1. Add an item\n2. Go to checkout\n3. Review the total",
        "expected_result": "The total includes the shipping fee.",
        "actual_result": "The shipping fee is missing from the total.",
        "environment": "Firefox 126 on Ubuntu 24.04",
        "severity": "medium",
        "priority": "high",
    }
    payload.update(overrides)
    return payload


def png_upload(name="screenshot.png", data=PNG_BYTES):
    return SimpleUploadedFile(name, data, content_type="image/png")


def jpeg_upload(name="photo.jpg", data=JPEG_BYTES):
    return SimpleUploadedFile(name, data, content_type="image/jpeg")


def pdf_upload(name="report.pdf", data=PDF_BYTES):
    return SimpleUploadedFile(name, data, content_type="application/pdf")


def txt_upload(name="notes.txt", data=TXT_BYTES):
    return SimpleUploadedFile(name, data, content_type="text/plain")


__all__ = [
    "BUGS_URL",
    "CHECK_DUPLICATES_URL",
    "FAST_HASHERS",
    "FILTER_OPTIONS_URL",
    "JPEG_BYTES",
    "PASSWORD",
    "PDF_BYTES",
    "PNG_BYTES",
    "Role",
    "TXT_BYTES",
    "add_member",
    "api_client_for",
    "attachment_download_url",
    "attachments_url",
    "bug_payload",
    "bug_url",
    "csrf_token_for",
    "jpeg_upload",
    "login_via_api",
    "make_admin",
    "make_bug",
    "make_module",
    "make_project",
    "make_user",
    "member_url",
    "members_url",
    "module_url",
    "modules_url",
    "pdf_upload",
    "png_upload",
    "project_url",
    "ProjectRole",
    "txt_upload",
]

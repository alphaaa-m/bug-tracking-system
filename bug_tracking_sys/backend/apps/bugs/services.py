"""Attachment validation and transactional storage helpers (Phase 4).

Security model:
- Only configured, safe extensions/types are accepted (default PNG, JPG/JPEG,
  PDF, plain text).
- Both the client-declared content type and the actual file bytes are checked
  against the extension before anything is written to storage.
- Server-generated random filenames are used; client paths are discarded.
- Files are written through Django's configured default storage and never
  executed. Multiple attachments are validated completely before any record
  is created, and database writes occur in a single transaction.
"""

import uuid
from dataclasses import dataclass
from pathlib import PurePosixPath

from django.conf import settings
from django.core.files.base import ContentFile
from rest_framework.exceptions import ValidationError

from .models import Attachment

DEFAULT_ALLOWED_EXTENSIONS = ("png", "jpg", "jpeg", "pdf", "txt")
DEFAULT_MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
DEFAULT_MAX_FILES_PER_BUG = 10

# MIME types each extension is allowed to declare or resolve to.
EXTENSION_SPECS = {
    "png": {"mime": "image/png", "kind": "png"},
    "jpg": {"mime": "image/jpeg", "kind": "jpeg"},
    "jpeg": {"mime": "image/jpeg", "kind": "jpeg"},
    "pdf": {"mime": "application/pdf", "kind": "pdf"},
    "txt": {"mime": "text/plain", "kind": "text"},
}

MIME_ALIASES = {
    "image/jpg": "image/jpeg",
    "image/pjpeg": "image/jpeg",
    "text/plain": "text/plain",
}


@dataclass(frozen=True)
class ValidatedUpload:
    original_filename: str
    extension: str
    content_type: str
    data: bytes
    size: int


def allowed_extensions() -> list[str]:
    raw = getattr(
        settings,
        "BUG_ATTACHMENT_ALLOWED_EXTENSIONS",
        DEFAULT_ALLOWED_EXTENSIONS,
    )
    if isinstance(raw, str):
        raw = raw.split(",")
    result = []
    for item in raw:
        extension = str(item).strip().lower().lstrip(".")
        if extension in EXTENSION_SPECS and extension not in result:
            result.append(extension)
    return result


def max_file_size_bytes() -> int:
    value = getattr(settings, "BUG_ATTACHMENT_MAX_SIZE_BYTES", DEFAULT_MAX_SIZE_BYTES)
    try:
        value = int(value)
    except (TypeError, ValueError):
        value = DEFAULT_MAX_SIZE_BYTES
    return value if value > 0 else DEFAULT_MAX_SIZE_BYTES


def max_files_per_bug() -> int:
    value = getattr(
        settings, "BUG_ATTACHMENT_MAX_FILES_PER_BUG", DEFAULT_MAX_FILES_PER_BUG
    )
    try:
        value = int(value)
    except (TypeError, ValueError):
        value = DEFAULT_MAX_FILES_PER_BUG
    return value if value > 0 else DEFAULT_MAX_FILES_PER_BUG


def attachment_limits() -> dict:
    return {
        "allowed_extensions": allowed_extensions(),
        "max_size_bytes": max_file_size_bytes(),
        "max_files_per_bug": max_files_per_bug(),
    }


def sanitize_original_filename(filename: str) -> str:
    """Keep a display-only basename and strip traversal/control characters."""

    name = str(filename or "").replace("\\", "/")
    name = PurePosixPath(name).name
    name = "".join(
        char
        for char in name
        if char.isprintable() and char not in {'"', "'", "<", ">", "|", ":", "*", "?"}
    )
    name = name.strip().strip(".")
    if len(name) > 255:
        stem, dot, suffix = name.rpartition(".")
        if dot and len(suffix) <= 10:
            name = f"{stem[: 255 - len(suffix) - 1]}.{suffix}"
        else:
            name = name[:255]
    return name or "attachment"


def _normalize_mime(value: str) -> str:
    mime = (value or "").split(";", 1)[0].strip().lower()
    return MIME_ALIASES.get(mime, mime)


def _validate_bytes(kind: str, data: bytes, extension: str) -> None:
    if kind == "png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("File content is not a valid PNG image.")
        return
    if kind == "jpeg":
        if not data.startswith(b"\xff\xd8\xff"):
            raise ValueError("File content is not a valid JPEG image.")
        return
    if kind == "pdf":
        if not data.startswith(b"%PDF-"):
            raise ValueError("File content is not a valid PDF document.")
        return
    if kind == "text":
        if b"\x00" in data:
            raise ValueError("Text files cannot contain binary data.")
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError("Text files must be valid UTF-8.") from exc
        for char in text:
            if ord(char) < 32 and char not in {"\n", "\r", "\t", "\f"}:
                raise ValueError("Text files cannot contain binary control characters.")
        return
    raise ValueError(f"Unsupported file type: .{extension}")


def validate_upload(uploaded_file) -> ValidatedUpload:
    """Validate one uploaded file and return safe metadata plus its bytes."""

    original_filename = sanitize_original_filename(
        getattr(uploaded_file, "name", "") or ""
    )
    extension = PurePosixPath(original_filename).suffix.lower().lstrip(".")
    configured = allowed_extensions()
    spec = EXTENSION_SPECS.get(extension)
    if not extension or spec is None or extension not in configured:
        allowed_label = ", ".join(f".{item}" for item in configured) or "none"
        raise ValidationError(
            f"Unsupported file type. Allowed types: {allowed_label}."
        )

    limit = max_file_size_bytes()
    declared_size = getattr(uploaded_file, "size", None)
    if declared_size is not None and declared_size > limit:
        raise ValidationError(_size_message(limit))
    if declared_size == 0:
        raise ValidationError("File is empty.")

    if hasattr(uploaded_file, "seek"):
        uploaded_file.seek(0)
    data = uploaded_file.read(limit + 1)
    if len(data) > limit:
        raise ValidationError(_size_message(limit))
    if not data:
        raise ValidationError("File is empty.")

    expected_mime = spec["mime"]
    declared_mime = _normalize_mime(getattr(uploaded_file, "content_type", ""))
    if declared_mime and declared_mime not in {
        expected_mime,
        "application/octet-stream",
    }:
        raise ValidationError(
            "File content type does not match the file extension."
        )

    try:
        _validate_bytes(spec["kind"], data, extension)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc

    return ValidatedUpload(
        original_filename=original_filename,
        extension=extension,
        content_type=expected_mime,
        data=data,
        size=len(data),
    )


def _size_message(limit: int) -> str:
    if limit % (1024 * 1024) == 0:
        readable = f"{limit // (1024 * 1024)} MB"
    elif limit % 1024 == 0:
        readable = f"{limit // 1024} KB"
    else:
        readable = f"{limit} bytes"
    return f"File exceeds the maximum allowed size of {readable}."


def validate_upload_batch(bug, files) -> list[ValidatedUpload]:
    if not files:
        raise ValidationError(
            {"files": ["Select at least one file to upload."]}
        )

    limit = max_files_per_bug()
    existing_count = bug.attachments.count()
    if existing_count + len(files) > limit:
        remaining = max(0, limit - existing_count)
        raise ValidationError(
            {
                "files": [
                    f"A bug can have at most {limit} attachments "
                    f"({remaining} remaining)."
                ]
            }
        )

    validated = []
    errors = []
    for uploaded_file in files:
        try:
            validated.append(validate_upload(uploaded_file))
        except ValidationError as exc:
            detail = exc.detail
            if isinstance(detail, list):
                message = str(detail[0])
            else:
                message = str(detail)
            display_name = sanitize_original_filename(
                getattr(uploaded_file, "name", "") or "file"
            )
            errors.append(f"{display_name}: {message}")
    if errors:
        raise ValidationError({"files": errors})
    return validated


def create_attachments(bug, user, files) -> list[Attachment]:
    """Validate and persist attachments atomically for a bug."""

    validated = validate_upload_batch(bug, files)
    from django.db import transaction

    created: list[Attachment] = []
    stored_names: list[str] = []
    try:
        with transaction.atomic():
            for upload in validated:
                stored_filename = f"{uuid.uuid4().hex}.{upload.extension}"
                attachment = Attachment(
                    bug=bug,
                    uploaded_by=user,
                    original_filename=upload.original_filename,
                    stored_filename=stored_filename,
                    content_type=upload.content_type,
                    file_size=upload.size,
                )
                attachment.file.save(
                    stored_filename,
                    ContentFile(upload.data, name=stored_filename),
                    save=False,
                )
                stored_names.append(attachment.file.name)
                final_name = PurePosixPath(attachment.file.name).name
                attachment.stored_filename = final_name
                attachment.save()
                created.append(attachment)
    except Exception:
        storage = Attachment._meta.get_field("file").storage
        for name in stored_names:
            try:
                storage.delete(name)
            except Exception:
                pass
        raise
    return created

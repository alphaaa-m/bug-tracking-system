"""Bug reporting, search, attachment, and duplicate-suggestion API views."""

import datetime

from django.db import transaction
from django.db.models import Case, Count, F, IntegerField, Q, When
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsActiveAuthenticated
from apps.projects.models import Module
from apps.projects.permissions import projects_visible_to
from apps.projects.serializers import ModuleSerializer, ProjectSerializer

from .duplicates import find_duplicate_suggestions
from .models import Attachment, Bug, BugStatus, Priority, Severity, SourceType
from .permissions import (
    bugs_visible_to,
    can_edit_bug,
    can_report_bugs,
    can_upload_attachments,
    get_visible_bug_or_404,
)
from .serializers import (
    AttachmentSerializer,
    BugCreateSerializer,
    BugSerializer,
    BugUpdateSerializer,
    DuplicateCheckSerializer,
)
from .services import attachment_limits, create_attachments

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100

PRIORITY_RANK = Case(
    When(priority=Priority.URGENT, then=0),
    When(priority=Priority.HIGH, then=1),
    When(priority=Priority.MEDIUM, then=2),
    When(priority=Priority.LOW, then=3),
    default=4,
    output_field=IntegerField(),
)

SEVERITY_RANK = Case(
    When(severity=Severity.CRITICAL, then=0),
    When(severity=Severity.HIGH, then=1),
    When(severity=Severity.MEDIUM, then=2),
    When(severity=Severity.LOW, then=3),
    default=4,
    output_field=IntegerField(),
)

STATUS_RANK = Case(
    When(status=BugStatus.NEW, then=0),
    When(status=BugStatus.ASSIGNED, then=1),
    When(status=BugStatus.IN_PROGRESS, then=2),
    When(status=BugStatus.FIXED, then=3),
    When(status=BugStatus.VERIFIED, then=4),
    When(status=BugStatus.CLOSED, then=5),
    When(status=BugStatus.REOPENED, then=6),
    When(status=BugStatus.DUPLICATE, then=7),
    When(status=BugStatus.REJECTED, then=8),
    default=9,
    output_field=IntegerField(),
)


def _parse_int(raw, field_name, *, minimum=1, maximum=None, default=None):
    value = (raw or "").strip()
    if not value:
        return default
    try:
        parsed = int(value)
    except ValueError as exc:
        raise ValidationError({field_name: [f"Invalid {field_name}."]}) from exc
    if parsed < minimum:
        raise ValidationError(
            {field_name: [f"{field_name} must be at least {minimum}."]}
        )
    if maximum is not None and parsed > maximum:
        raise ValidationError(
            {field_name: [f"{field_name} must be at most {maximum}."]}
        )
    return parsed


def _parse_date(raw, field_name):
    value = (raw or "").strip()
    if not value:
        return None
    try:
        return datetime.date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationError(
            {field_name: ["Use a valid date in YYYY-MM-DD format."]}
        ) from exc


def _validate_choice_filter(raw, field_name, choices, label):
    value = (raw or "").strip().lower()
    if not value:
        return None
    if value not in choices:
        allowed = ", ".join(choices)
        raise ValidationError({field_name: [f"Invalid {label}. Choose: {allowed}."]})
    return value


def _apply_bug_filters(queryset, params):
    search = (params.get("search") or params.get("q") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(bug_id__icontains=search)
            | Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(steps_to_reproduce__icontains=search)
            | Q(expected_result__icontains=search)
            | Q(actual_result__icontains=search)
            | Q(environment__icontains=search)
        )

    status_filter = _validate_choice_filter(
        params.get("status"), "status", BugStatus.values, "status filter"
    )
    if status_filter:
        queryset = queryset.filter(status=status_filter)

    severity_filter = _validate_choice_filter(
        params.get("severity"), "severity", Severity.values, "severity filter"
    )
    if severity_filter:
        queryset = queryset.filter(severity=severity_filter)

    priority_filter = _validate_choice_filter(
        params.get("priority"), "priority", Priority.values, "priority filter"
    )
    if priority_filter:
        queryset = queryset.filter(priority=priority_filter)

    source_filter = _validate_choice_filter(
        params.get("source_type"),
        "source_type",
        SourceType.values,
        "source type filter",
    )
    if source_filter:
        queryset = queryset.filter(source_type=source_filter)

    assignee_raw = (params.get("assignee") or "").strip()
    if assignee_raw:
        if assignee_raw.lower() in {"unassigned", "none", "null"}:
            queryset = queryset.filter(assignee__isnull=True)
        else:
            assignee_id = _parse_int(assignee_raw, "assignee")
            queryset = queryset.filter(assignee_id=assignee_id)

    reporter_id = _parse_int(params.get("reporter"), "reporter", default=None)
    if reporter_id is not None:
        queryset = queryset.filter(reporter_id=reporter_id)

    project_id = _parse_int(params.get("project"), "project", default=None)
    if project_id is not None:
        queryset = queryset.filter(project_id=project_id)

    module_id = _parse_int(params.get("module"), "module", default=None)
    if module_id is not None:
        queryset = queryset.filter(module_id=module_id)

    created_from = _parse_date(
        params.get("created_from") or params.get("date_from"), "created_from"
    )
    if created_from is not None:
        queryset = queryset.filter(created_at__date__gte=created_from)

    created_to = _parse_date(
        params.get("created_to") or params.get("date_to"), "created_to"
    )
    if created_to is not None:
        queryset = queryset.filter(created_at__date__lte=created_to)

    if created_from and created_to and created_from > created_to:
        raise ValidationError(
            {"created_to": ["created_to cannot be earlier than created_from."]}
        )
    return queryset


def _apply_bug_sorting(queryset, params):
    raw = (params.get("sort") or params.get("ordering") or "-created_at").strip()
    if not raw:
        raw = "-created_at"
    descending = raw.startswith("-")
    field = raw.lstrip("+-").strip()
    if field not in {"created_at", "updated_at", "priority", "severity", "status", "title", "bug_id"}:
        raise ValidationError(
            {
                "sort": [
                    "Invalid sort field. Choose created_at, updated_at, priority, "
                    "severity, status, title, or bug_id (optionally prefixed with '-')."
                ]
            }
        )

    if field == "created_at":
        order = ["-created_at", "-id"] if descending else ["created_at", "id"]
        return queryset.order_by(*order)
    if field == "priority":
        rank = PRIORITY_RANK.desc() if descending else PRIORITY_RANK.asc()
        return queryset.order_by(rank, "-created_at", "-id")
    if field == "severity":
        rank = SEVERITY_RANK.desc() if descending else SEVERITY_RANK.asc()
        return queryset.order_by(rank, "-created_at", "-id")
    if field == "status":
        rank = STATUS_RANK.desc() if descending else STATUS_RANK.asc()
        return queryset.order_by(rank, "-created_at", "-id")

    column = F(field)
    ordered = column.desc() if descending else column.asc()
    return queryset.order_by(ordered, "-created_at", "-id")


class BugListCreateView(APIView):
    """List/search bugs visible to the user or create a manual bug report."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        # Authorization is applied first so search, filters, counts, and
        # pagination always operate only on the user's visible bugs.
        queryset = bugs_visible_to(request.user).select_related(
            "project", "module", "reporter", "assignee"
        )
        queryset = _apply_bug_filters(queryset, request.query_params)
        queryset = _apply_bug_sorting(queryset, request.query_params)
        queryset = queryset.annotate(attachment_count=Count("attachments"))

        page = _parse_int(request.query_params.get("page"), "page", default=1)
        page_size = _parse_int(
            request.query_params.get("page_size"),
            "page_size",
            default=DEFAULT_PAGE_SIZE,
            maximum=MAX_PAGE_SIZE,
        )

        count = queryset.count()
        total_pages = (count + page_size - 1) // page_size if count else 0
        max_allowed_page = max(total_pages, 1)
        if page > max_allowed_page:
            raise NotFound("Page not found.")

        offset = (page - 1) * page_size
        results = queryset[offset : offset + page_size]
        serializer = BugSerializer(
            results, many=True, context={"request": request}
        )
        return Response(
            {
                "count": count,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "next": page + 1 if page < total_pages else None,
                "previous": page - 1 if page > 1 else None,
                "results": serializer.data,
            }
        )

    def post(self, request):
        if not can_report_bugs(request.user):
            raise PermissionDenied("Your role is not permitted to report bugs.")

        serializer = BugCreateSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            bug = serializer.save(
                reporter=request.user,
                status=BugStatus.NEW,
                source_type=SourceType.MANUAL,
            )
        bug = (
            Bug.objects.select_related("project", "module", "reporter", "assignee")
            .annotate(attachment_count=Count("attachments"))
            .get(pk=bug.pk)
        )
        return Response(
            {
                "message": "Bug created successfully.",
                "bug": BugSerializer(bug, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class BugDetailView(APIView):
    """Retrieve or partially update a visible bug."""

    permission_classes = [IsActiveAuthenticated]

    def _bug_queryset(self):
        return bugs_visible_to(self.request.user).select_related(
            "project", "module", "reporter", "assignee"
        )

    def get(self, request, pk):
        bug = get_object_or_404(self._bug_queryset(), pk=pk)
        bug = self._bug_queryset().annotate(attachment_count=Count("attachments")).get(
            pk=bug.pk
        )
        return Response({"bug": BugSerializer(bug, context={"request": request}).data})

    def patch(self, request, pk):
        bug = get_object_or_404(self._bug_queryset(), pk=pk)
        if not can_edit_bug(request.user, bug):
            raise PermissionDenied("You do not have permission to edit this bug.")

        serializer = BugUpdateSerializer(
            bug,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            bug = serializer.save()

        bug = (
            self._bug_queryset()
            .annotate(attachment_count=Count("attachments"))
            .get(pk=bug.pk)
        )
        return Response(
            {
                "message": "Bug updated successfully.",
                "bug": BugSerializer(bug, context={"request": request}).data,
            }
        )


class BugAttachmentListCreateView(APIView):
    """List attachments for a visible bug or upload validated attachments."""

    permission_classes = [IsActiveAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, pk):
        bug = get_visible_bug_or_404(request.user, pk)
        attachments = (
            Attachment.objects.filter(bug=bug)
            .select_related("uploaded_by")
            .order_by("created_at", "id")
        )
        return Response(
            {
                "count": attachments.count(),
                "results": AttachmentSerializer(attachments, many=True).data,
            }
        )

    def post(self, request, pk):
        bug = get_visible_bug_or_404(request.user, pk)
        if not can_upload_attachments(request.user, bug):
            raise PermissionDenied(
                "You do not have permission to upload attachments to this bug."
            )

        files = request.FILES.getlist("files")
        if not files:
            files = request.FILES.getlist("file")
        if not files:
            files = request.FILES.getlist("attachments")
        if not files and request.FILES:
            # Accept a single file sent under any multipart field name.
            files = list(request.FILES.values())

        attachments = create_attachments(bug, request.user, files)
        return Response(
            {
                "message": "Attachments uploaded successfully.",
                "attachments": AttachmentSerializer(attachments, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AttachmentDownloadView(APIView):
    """Stream an attachment to an authorized viewer with safe headers."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk, attachment_id):
        bug = get_visible_bug_or_404(request.user, pk)
        attachment = get_object_or_404(Attachment, pk=attachment_id, bug=bug)
        try:
            file_handle = attachment.file.open("rb")
        except (FileNotFoundError, OSError) as exc:
            raise Http404("Attachment file is unavailable.") from exc

        response = FileResponse(
            file_handle,
            as_attachment=True,
            filename=attachment.original_filename,
            content_type=attachment.content_type,
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response


class BugFilterOptionsView(APIView):
    """Return authorized filter choices and attachment limits for the UI."""

    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        user = request.user
        projects = projects_visible_to(user).order_by("name", "id")
        modules = (
            Module.objects.filter(project__in=projects)
            .select_related("project")
            .order_by("project__name", "name", "id")
        )
        assignees = (
            user.__class__.objects.filter(
                bugs_assigned__in=bugs_visible_to(user)
            )
            .distinct()
            .order_by("username", "id")
        )
        return Response(
            {
                "projects": ProjectSerializer(projects, many=True).data,
                "modules": ModuleSerializer(modules, many=True).data,
                "assignees": [
                    {
                        "id": account.pk,
                        "username": account.username,
                        "first_name": account.first_name,
                        "last_name": account.last_name,
                    }
                    for account in assignees
                ],
                "statuses": [
                    {"value": value, "label": label}
                    for value, label in BugStatus.choices
                ],
                "severities": [
                    {"value": value, "label": label}
                    for value, label in Severity.choices
                ],
                "priorities": [
                    {"value": value, "label": label}
                    for value, label in Priority.choices
                ],
                "source_types": [
                    {"value": value, "label": label}
                    for value, label in SourceType.choices
                ],
                "attachment_limits": attachment_limits(),
            }
        )


class DuplicateCheckView(APIView):
    """Return advisory duplicate suggestions before a report is submitted."""

    permission_classes = [IsActiveAuthenticated]

    def post(self, request):
        if not can_report_bugs(request.user):
            raise PermissionDenied("Your role is not permitted to report bugs.")

        serializer = DuplicateCheckSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        suggestions = find_duplicate_suggestions(
            project=data["project"],
            module=data.get("module"),
            title=data["title"],
            description=data.get("description", ""),
            steps_to_reproduce=data.get("steps_to_reproduce", ""),
        )
        payload = [suggestion.to_dict() for suggestion in suggestions]
        return Response(
            {
                "count": len(payload),
                "suggestions": payload,
                "results": payload,
                "advisory": True,
                "message": (
                    "Possible duplicates are suggestions only. "
                    "You can still submit this report."
                ),
            }
        )

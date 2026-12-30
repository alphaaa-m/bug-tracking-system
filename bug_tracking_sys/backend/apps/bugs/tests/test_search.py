import datetime

from django.test import TestCase, override_settings

from apps.bugs.models import Bug
from apps.bugs.tests.utils import (
    BUGS_URL,
    FAST_HASHERS,
    FILTER_OPTIONS_URL,
    add_member,
    api_client_for,
    make_admin,
    make_bug,
    make_module,
    make_project,
    make_user,
)


def utc(year, month, day, hour=10):
    return datetime.datetime(year, month, day, hour, 0, tzinfo=datetime.timezone.utc)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugSearchFilterSortPaginationTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.beta = make_project(
            name="Beta", project_key="BETA", created_by=self.admin
        )
        self.auth = make_module(self.alpha, name="Auth")
        self.billing = make_module(self.alpha, name="Billing")
        self.core = make_module(self.beta, name="Core")

        self.tester = make_user("tester_alpha", role="tester")
        add_member(self.alpha, self.tester, added_by=self.admin)
        self.dev = make_user("dev_alpha", role="developer")
        add_member(self.alpha, self.dev, added_by=self.admin)
        self.lead = make_user("lead_alpha", role="team_lead")
        add_member(self.alpha, self.lead, added_by=self.admin)
        self.manager = make_user("manager_alpha", role="manager")
        add_member(self.alpha, self.manager, added_by=self.admin)
        self.outsider = make_user("outsider_beta", role="developer")
        add_member(self.beta, self.outsider, added_by=self.admin)

        self.b1 = make_bug(
            project=self.alpha,
            module=self.auth,
            reporter=self.tester,
            title="Login crash on empty password",
            description="Application crashes when the password field is empty.",
            steps_to_reproduce="Open login page and submit an empty password.",
            expected_result="A validation error is displayed.",
            actual_result="Server returns 500 error.",
            environment="Chrome on Windows",
            severity="critical",
            priority="urgent",
            status="new",
            source_type="manual",
        )
        self.b2 = make_bug(
            project=self.alpha,
            module=self.billing,
            reporter=self.dev,
            title="Invoice PDF missing total",
            description="Generated invoice PDF has no total row.",
            steps_to_reproduce="Generate invoice PDF from billing page.",
            expected_result="Invoice total is shown at the bottom.",
            actual_result="Bottom of invoice is blank.",
            environment="Firefox on Linux",
            severity="high",
            priority="high",
            status="in_progress",
            source_type="manual",
            assignee=self.dev,
        )
        self.b3 = make_bug(
            project=self.alpha,
            module=self.auth,
            reporter=self.lead,
            title="Session expires too early",
            description="User is logged out after five minutes.",
            steps_to_reproduce="Login and wait ten minutes without activity.",
            expected_result="Session stays active for thirty minutes.",
            actual_result="User is logged out early.",
            environment="Safari on macOS",
            severity="medium",
            priority="medium",
            status="closed",
            source_type="auto",
            assignee=self.lead,
        )
        self.b4 = make_bug(
            project=self.beta,
            module=self.core,
            reporter=self.outsider,
            title="Duplicate login crash report in beta",
            description="Login crash appears on the beta environment too.",
            steps_to_reproduce="Open beta login and submit empty password.",
            expected_result="Validation error appears.",
            actual_result="Server returns 500 error.",
            environment="Edge on Windows",
            severity="low",
            priority="low",
            status="new",
            source_type="manual",
            assignee=self.outsider,
        )

        Bug.objects.filter(pk=self.b1.pk).update(created_at=utc(2025, 1, 1))
        Bug.objects.filter(pk=self.b2.pk).update(created_at=utc(2025, 1, 2))
        Bug.objects.filter(pk=self.b3.pk).update(created_at=utc(2025, 1, 3))
        Bug.objects.filter(pk=self.b4.pk).update(created_at=utc(2025, 1, 4))

        self.admin_client = api_client_for(self.admin)
        self.tester_client = api_client_for(self.tester)

    def _ids(self, response):
        return [item["id"] for item in response.json()["results"]]

    def _get(self, client, **params):
        return client.get(BUGS_URL, params)

    # ------------------------------------------------------------------
    # Search
    # ------------------------------------------------------------------
    def test_search_matches_bug_id(self):
        response = self._get(self.admin_client, search=self.b2.bug_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._ids(response), [self.b2.pk])

    def test_search_matches_title_description_steps_expected_actual_and_environment(self):
        cases = [
            ("missing total", [self.b2.pk]),  # title
            ("logged out after five", [self.b3.pk]),  # description
            ("submit an empty password", [self.b1.pk]),  # steps
            ("validation error is displayed", [self.b1.pk]),  # expected
            ("returns 500", [self.b1.pk, self.b4.pk]),  # actual
            ("Safari on macOS", [self.b3.pk]),  # environment
        ]
        for term, expected in cases:
            with self.subTest(term=term):
                response = self._get(self.admin_client, search=term)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(set(self._ids(response)), set(expected))

    def test_search_is_case_insensitive_and_supports_q_alias(self):
        upper = self._get(self.admin_client, search="INVOICE PDF")
        lower = self._get(self.admin_client, q="invoice pdf")
        self.assertEqual(self._ids(upper), [self.b2.pk])
        self.assertEqual(self._ids(lower), [self.b2.pk])

    def test_search_is_scoped_to_visible_projects(self):
        response = self._get(self.tester_client, search="beta environment")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 0)
        self.assertEqual(response.json()["results"], [])

        admin_response = self._get(self.admin_client, search="beta environment")
        self.assertEqual(self._ids(admin_response), [self.b4.pk])

    # ------------------------------------------------------------------
    # Filters
    # ------------------------------------------------------------------
    def test_filter_by_status(self):
        response = self._get(self.admin_client, status="new")
        self.assertEqual(set(self._ids(response)), {self.b1.pk, self.b4.pk})
        self.assertEqual(response.json()["count"], 2)

        response = self._get(self.admin_client, status="closed")
        self.assertEqual(self._ids(response), [self.b3.pk])

    def test_filter_by_severity_priority_and_source_type(self):
        self.assertEqual(
            self._ids(self._get(self.admin_client, severity="critical")),
            [self.b1.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, priority="medium")),
            [self.b3.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, source_type="auto")),
            [self.b3.pk],
        )
        self.assertEqual(
            set(self._ids(self._get(self.admin_client, source_type="manual"))),
            {self.b1.pk, self.b2.pk, self.b4.pk},
        )

    def test_filter_by_assignee_id_and_unassigned(self):
        unassigned = self._get(self.admin_client, assignee="unassigned")
        self.assertEqual(self._ids(unassigned), [self.b1.pk])

        for alias in ("none", "null", "NONE"):
            with self.subTest(alias=alias):
                self.assertEqual(
                    self._ids(self._get(self.admin_client, assignee=alias)),
                    [self.b1.pk],
                )

        assigned = self._get(self.admin_client, assignee=self.dev.pk)
        self.assertEqual(self._ids(assigned), [self.b2.pk])

    def test_filter_by_reporter_project_and_module(self):
        self.assertEqual(
            set(self._ids(self._get(self.admin_client, reporter=self.lead.pk))),
            {self.b3.pk},
        )
        self.assertEqual(
            set(self._ids(self._get(self.admin_client, project=self.alpha.pk))),
            {self.b1.pk, self.b2.pk, self.b3.pk},
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, module=self.billing.pk)),
            [self.b2.pk],
        )
        self.assertEqual(
            set(self._ids(self._get(self.admin_client, module=self.auth.pk))),
            {self.b1.pk, self.b3.pk},
        )

    def test_filter_by_created_date_and_range(self):
        from_only = self._get(self.admin_client, created_from="2025-01-03")
        self.assertEqual(set(self._ids(from_only)), {self.b3.pk, self.b4.pk})

        to_only = self._get(self.admin_client, created_to="2025-01-02")
        self.assertEqual(set(self._ids(to_only)), {self.b1.pk, self.b2.pk})

        exact = self._get(
            self.admin_client, created_from="2025-01-02", created_to="2025-01-02"
        )
        self.assertEqual(self._ids(exact), [self.b2.pk])

        aliases = self._get(
            self.admin_client, date_from="2025-01-02", date_to="2025-01-03"
        )
        self.assertEqual(set(self._ids(aliases)), {self.b2.pk, self.b3.pk})

    def test_project_filter_does_not_leak_hidden_project_bugs(self):
        response = self._get(self.tester_client, project=self.beta.pk)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 0)
        self.assertEqual(response.json()["results"], [])

        hidden_module = self._get(self.tester_client, module=self.core.pk)
        self.assertEqual(hidden_module.json()["count"], 0)

    def test_combined_filters(self):
        response = self._get(
            self.admin_client,
            project=self.alpha.pk,
            module=self.billing.pk,
            status="in_progress",
            severity="high",
            priority="high",
            assignee=self.dev.pk,
            reporter=self.dev.pk,
            search="invoice",
            created_from="2025-01-02",
            created_to="2025-01-02",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._ids(response), [self.b2.pk])

        narrowed = self._get(
            self.admin_client,
            project=self.alpha.pk,
            status="new",
            severity="high",
        )
        self.assertEqual(narrowed.json()["count"], 0)

    def test_invalid_filters_return_field_errors(self):
        cases = [
            ({"status": "unknown"}, "status"),
            ({"severity": "blocker"}, "severity"),
            ({"priority": "whenever"}, "priority"),
            ({"source_type": "guess"}, "source_type"),
            ({"assignee": "not-an-id"}, "assignee"),
            ({"reporter": "abc"}, "reporter"),
            ({"project": "abc"}, "project"),
            ({"module": "abc"}, "module"),
            ({"created_from": "01/02/2025"}, "created_from"),
            ({"created_to": "2025-13-40"}, "created_to"),
        ]
        for params, field in cases:
            with self.subTest(params=params):
                response = self._get(self.admin_client, **params)
                self.assertEqual(response.status_code, 400)
                details = response.json()["error"]["details"]
                self.assertIn(field, details)

    def test_date_range_with_from_after_to_is_rejected(self):
        response = self._get(
            self.admin_client, created_from="2025-01-05", created_to="2025-01-01"
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("created_to", response.json()["error"]["details"])

    # ------------------------------------------------------------------
    # Sorting
    # ------------------------------------------------------------------
    def test_default_sort_is_newest_first(self):
        response = self._get(self.admin_client)
        self.assertEqual(
            self._ids(response),
            [self.b4.pk, self.b3.pk, self.b2.pk, self.b1.pk],
        )

    def test_sort_by_created_at_ascending_and_descending(self):
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="created_at")),
            [self.b1.pk, self.b2.pk, self.b3.pk, self.b4.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="-created_at")),
            [self.b4.pk, self.b3.pk, self.b2.pk, self.b1.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, ordering="created_at")),
            [self.b1.pk, self.b2.pk, self.b3.pk, self.b4.pk],
        )

    def test_sort_by_priority_uses_semantic_rank(self):
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="priority")),
            [self.b1.pk, self.b2.pk, self.b3.pk, self.b4.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="-priority")),
            [self.b4.pk, self.b3.pk, self.b2.pk, self.b1.pk],
        )

    def test_sort_by_severity_uses_semantic_rank(self):
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="severity")),
            [self.b1.pk, self.b2.pk, self.b3.pk, self.b4.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="-severity")),
            [self.b4.pk, self.b3.pk, self.b2.pk, self.b1.pk],
        )

    def test_sort_by_status_uses_workflow_rank(self):
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="status")),
            [self.b4.pk, self.b1.pk, self.b2.pk, self.b3.pk],
        )
        self.assertEqual(
            self._ids(self._get(self.admin_client, sort="-status")),
            [self.b3.pk, self.b2.pk, self.b4.pk, self.b1.pk],
        )

    def test_sort_by_title_and_bug_id(self):
        by_title = self._ids(self._get(self.admin_client, sort="title"))
        self.assertEqual(
            by_title,
            [self.b4.pk, self.b2.pk, self.b1.pk, self.b3.pk],
        )
        by_title_desc = self._ids(self._get(self.admin_client, sort="-title"))
        self.assertEqual(
            by_title_desc,
            [self.b3.pk, self.b1.pk, self.b2.pk, self.b4.pk],
        )
        by_bug_id = self._ids(self._get(self.admin_client, sort="bug_id"))
        self.assertEqual(by_bug_id, [self.b1.pk, self.b2.pk, self.b3.pk, self.b4.pk])
        by_bug_id_desc = self._ids(self._get(self.admin_client, sort="-bug_id"))
        self.assertEqual(
            by_bug_id_desc, [self.b4.pk, self.b3.pk, self.b2.pk, self.b1.pk]
        )

    def test_invalid_sort_field_is_rejected(self):
        for value in ("password", "-unknown", "reporter;drop", "title,id"):
            with self.subTest(value=value):
                response = self._get(self.admin_client, sort=value)
                self.assertEqual(response.status_code, 400)
                self.assertIn("sort", response.json()["error"]["details"])

    # ------------------------------------------------------------------
    # Pagination
    # ------------------------------------------------------------------
    def test_pagination_metadata_and_pages(self):
        first = self._get(self.admin_client, page_size=2)
        self.assertEqual(first.status_code, 200)
        body = first.json()
        self.assertEqual(body["count"], 4)
        self.assertEqual(body["page"], 1)
        self.assertEqual(body["page_size"], 2)
        self.assertEqual(body["total_pages"], 2)
        self.assertEqual(body["next"], 2)
        self.assertIsNone(body["previous"])
        self.assertEqual([item["id"] for item in body["results"]], [self.b4.pk, self.b3.pk])

        second = self._get(self.admin_client, page_size=2, page=2)
        body = second.json()
        self.assertEqual(body["count"], 4)
        self.assertEqual(body["page"], 2)
        self.assertEqual(body["total_pages"], 2)
        self.assertIsNone(body["next"])
        self.assertEqual(body["previous"], 1)
        self.assertEqual([item["id"] for item in body["results"]], [self.b2.pk, self.b1.pk])

    def test_default_page_size_and_max_page_size(self):
        response = self._get(self.admin_client)
        self.assertEqual(response.json()["page"], 1)
        self.assertEqual(response.json()["page_size"], 20)
        self.assertEqual(self._get(self.admin_client, page_size=100).status_code, 200)

        too_large = self._get(self.admin_client, page_size=101)
        self.assertEqual(too_large.status_code, 400)
        self.assertIn("page_size", too_large.json()["error"]["details"])

    def test_invalid_page_parameters_are_rejected(self):
        cases = [
            ({"page": "0"}, "page"),
            ({"page": "-1"}, "page"),
            ({"page": "abc"}, "page"),
            ({"page_size": "0"}, "page_size"),
            ({"page_size": "abc"}, "page_size"),
        ]
        for params, field in cases:
            with self.subTest(params=params):
                response = self._get(self.admin_client, **params)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json()["error"]["details"])

    def test_page_out_of_range_returns_404(self):
        response = self._get(self.admin_client, page_size=2, page=3)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_empty_result_pagination_metadata(self):
        response = self._get(self.admin_client, search="no-such-text-anywhere")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 0)
        self.assertEqual(body["page"], 1)
        self.assertEqual(body["total_pages"], 0)
        self.assertIsNone(body["next"])
        self.assertIsNone(body["previous"])
        self.assertEqual(body["results"], [])

        beyond = self._get(self.admin_client, search="no-such-text-anywhere", page=2)
        self.assertEqual(beyond.status_code, 404)

    def test_pagination_is_applied_after_authorization(self):
        page_one = self._get(self.tester_client, page_size=2, page=1)
        self.assertEqual(page_one.json()["count"], 3)
        self.assertEqual(page_one.json()["total_pages"], 2)
        self.assertEqual([item["id"] for item in page_one.json()["results"]], [self.b3.pk, self.b2.pk])

        page_two = self._get(self.tester_client, page_size=2, page=2)
        self.assertEqual([item["id"] for item in page_two.json()["results"]], [self.b1.pk])
        self.assertIsNone(page_two.json()["next"])

        hidden_page = self._get(self.tester_client, page_size=2, page=3)
        self.assertEqual(hidden_page.status_code, 404)

    def test_pagination_is_stable_across_pages(self):
        page1 = self._get(self.admin_client, sort="priority", page_size=2, page=1)
        page2 = self._get(self.admin_client, sort="priority", page_size=2, page=2)
        combined = [item["id"] for item in page1.json()["results"]] + [
            item["id"] for item in page2.json()["results"]
        ]
        full = self._ids(self._get(self.admin_client, sort="priority"))
        self.assertEqual(combined, full)
        self.assertEqual(len(set(combined)), 4)

    def test_list_includes_attachment_counts_and_permissions(self):
        response = self._get(self.tester_client)
        self.assertEqual(response.status_code, 200)
        for item in response.json()["results"]:
            self.assertEqual(item["attachments_count"], 0)
        by_id = {item["id"]: item for item in response.json()["results"]}
        self.assertEqual(
            by_id[self.b1.pk]["permissions"],
            {"can_edit": True, "can_upload_attachments": True},
        )
        self.assertEqual(
            by_id[self.b2.pk]["permissions"],
            {"can_edit": False, "can_upload_attachments": True},
        )

    # ------------------------------------------------------------------
    # Filter options
    # ------------------------------------------------------------------
    def test_filter_options_are_scoped_to_visible_projects(self):
        response = self.tester_client.get(FILTER_OPTIONS_URL)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual([p["id"] for p in body["projects"]], [self.alpha.pk])
        self.assertEqual(
            {m["id"] for m in body["modules"]}, {self.auth.pk, self.billing.pk}
        )
        self.assertEqual(
            {a["username"] for a in body["assignees"]},
            {"dev_alpha", "lead_alpha"},
        )
        self.assertIn({"value": "new", "label": "New"}, body["statuses"])
        self.assertIn({"value": "critical", "label": "Critical"}, body["severities"])
        self.assertIn({"value": "urgent", "label": "Urgent"}, body["priorities"])
        self.assertEqual(
            body["attachment_limits"],
            {
                "allowed_extensions": ["png", "jpg", "jpeg", "pdf", "txt"],
                "max_size_bytes": 5 * 1024 * 1024,
                "max_files_per_bug": 10,
            },
        )

    def test_filter_options_for_admin_include_all_projects(self):
        body = self.admin_client.get(FILTER_OPTIONS_URL).json()
        self.assertEqual(
            {p["id"] for p in body["projects"]}, {self.alpha.pk, self.beta.pk}
        )
        self.assertEqual(
            {m["id"] for m in body["modules"]},
            {self.auth.pk, self.billing.pk, self.core.pk},
        )
        self.assertEqual(
            {a["username"] for a in body["assignees"]},
            {"dev_alpha", "lead_alpha", "outsider_beta"},
        )

    @override_settings(
        BUG_ATTACHMENT_ALLOWED_EXTENSIONS=["png", "txt"],
        BUG_ATTACHMENT_MAX_SIZE_BYTES=1024,
        BUG_ATTACHMENT_MAX_FILES_PER_BUG=3,
    )
    def test_filter_options_reflect_attachment_settings(self):
        body = self.tester_client.get(FILTER_OPTIONS_URL).json()
        self.assertEqual(
            body["attachment_limits"],
            {
                "allowed_extensions": ["png", "txt"],
                "max_size_bytes": 1024,
                "max_files_per_bug": 3,
            },
        )

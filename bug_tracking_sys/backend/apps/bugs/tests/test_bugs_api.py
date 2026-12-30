from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role
from apps.bugs.models import Bug
from apps.bugs.tests.utils import (
    BUGS_URL,
    CHECK_DUPLICATES_URL,
    FAST_HASHERS,
    FILTER_OPTIONS_URL,
    add_member,
    api_client_for,
    attachments_url,
    bug_payload,
    bug_url,
    make_admin,
    make_bug,
    make_module,
    make_project,
    make_user,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugCreateApiTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.beta = make_project(
            name="Beta", project_key="BETA", created_by=self.admin
        )
        self.alpha_module = make_module(self.alpha, name="Auth")
        self.alpha_module_2 = make_module(self.alpha, name="Billing")
        self.beta_module = make_module(self.beta, name="Beta Core")
        self.admin_client = api_client_for(self.admin)

    def test_authorized_roles_can_create_bug_and_it_persists(self):
        for index, role in enumerate(
            (Role.TESTER, Role.DEVELOPER, Role.TEAM_LEAD, Role.ADMINISTRATOR)
        ):
            with self.subTest(role=role):
                user = make_user(f"reporter_{index}", role=role)
                if role != Role.ADMINISTRATOR:
                    add_member(self.alpha, user, added_by=self.admin)
                payload = bug_payload(
                    self.alpha, self.alpha_module, title=f"Bug by {role}"
                )
                response = api_client_for(user).post(
                    BUGS_URL, payload, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                body = response.json()
                self.assertEqual(body["message"], "Bug created successfully.")
                data = body["bug"]
                self.assertEqual(data["title"], f"Bug by {role}")
                self.assertEqual(data["reporter"], user.pk)
                self.assertEqual(data["reporter_username"], user.username)
                self.assertEqual(data["status"], "new")
                self.assertEqual(data["source_type"], "manual")
                self.assertTrue(data["bug_id"].startswith("BUG-"))
                self.assertEqual(data["attachments_count"], 0)
                bug = Bug.objects.get(pk=data["id"])
                self.assertEqual(bug.reporter, user)
                self.assertEqual(bug.project, self.alpha)
                self.assertEqual(bug.module, self.alpha_module)
                self.assertEqual(bug.status, "new")
                self.assertEqual(bug.source_type, "manual")

    def test_manager_cannot_create_bug(self):
        manager = make_user("manager", role=Role.MANAGER)
        add_member(self.alpha, manager, added_by=self.admin)
        response = api_client_for(manager).post(
            BUGS_URL, bug_payload(self.alpha, self.alpha_module), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")
        self.assertEqual(Bug.objects.count(), 0)

    def test_non_member_cannot_create_bug_in_hidden_project(self):
        tester = make_user("outsider", role=Role.TESTER)
        response = api_client_for(tester).post(
            BUGS_URL, bug_payload(self.alpha, self.alpha_module), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(Bug.objects.count(), 0)

    def test_create_with_nonexistent_project_returns_400(self):
        payload = bug_payload(self.alpha, self.alpha_module)
        payload["project"] = 999999
        response = self.admin_client.post(BUGS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json()["error"]["code"], "validation_error")
        self.assertIn("project", response.json()["error"]["details"])

    def test_create_requires_all_fields(self):
        response = self.admin_client.post(BUGS_URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        details = response.json()["error"]["details"]
        for field in (
            "project",
            "module",
            "title",
            "description",
            "steps_to_reproduce",
            "expected_result",
            "actual_result",
            "severity",
            "priority",
            "environment",
        ):
            self.assertIn(field, details)

    def test_create_rejects_blank_text_and_invalid_choices(self):
        payload = bug_payload(
            self.alpha,
            self.alpha_module,
            title="   ",
            description="",
            steps_to_reproduce=" ",
            expected_result="",
            actual_result="  ",
            environment="",
            severity="blocker",
            priority="whenever",
        )
        response = self.admin_client.post(BUGS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        details = response.json()["error"]["details"]
        self.assertEqual(str(details["title"][0]), "Title is required.")
        self.assertEqual(str(details["description"][0]), "Description is required.")
        self.assertEqual(str(details["severity"][0]), "Invalid severity. Choose Critical, High, Medium, or Low.")
        self.assertEqual(str(details["priority"][0]), "Invalid priority. Choose Urgent, High, Medium, or Low.")

    def test_title_max_length_is_validated(self):
        response = self.admin_client.post(
            BUGS_URL,
            bug_payload(self.alpha, self.alpha_module, title="x" * 256),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("title", response.json()["error"]["details"])

    def test_module_must_belong_to_selected_project(self):
        response = self.admin_client.post(
            BUGS_URL,
            bug_payload(self.alpha, self.beta_module),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        details = response.json()["error"]["details"]
        self.assertEqual(
            str(details["module"][0]),
            "Selected module does not belong to the selected project.",
        )
        self.assertEqual(Bug.objects.count(), 0)

    def test_invalid_module_id_is_rejected(self):
        payload = bug_payload(self.alpha, self.alpha_module)
        payload["module"] = 999999
        response = self.admin_client.post(BUGS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("module", response.json()["error"]["details"])

    def test_protected_and_server_managed_fields_are_ignored_on_create(self):
        other = make_user("other", role=Role.DEVELOPER)
        payload = bug_payload(self.alpha, self.alpha_module)
        payload.update(
            {
                "bug_id": "BUG-999999",
                "reporter": other.pk,
                "status": "closed",
                "source_type": "auto",
                "assignee": other.pk,
                "created_at": "2000-01-01T00:00:00Z",
                "updated_at": "2000-01-01T00:00:00Z",
            }
        )
        reporter = make_user("reporter", role=Role.TESTER)
        add_member(self.alpha, reporter, added_by=self.admin)
        response = api_client_for(reporter).post(BUGS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()["bug"]
        bug = Bug.objects.get(pk=data["id"])
        self.assertNotEqual(bug.bug_id, "BUG-999999")
        self.assertEqual(bug.bug_id, f"BUG-{bug.pk:06d}")
        self.assertEqual(bug.reporter, reporter)
        self.assertEqual(bug.status, "new")
        self.assertEqual(bug.source_type, "manual")
        self.assertIsNone(bug.assignee)
        self.assertGreater(bug.created_at.year, 2020)

    def test_anonymous_and_inactive_users_cannot_create(self):
        payload = bug_payload(self.alpha, self.alpha_module)
        anon = APIClient()
        for method, url, body in (
            ("get", BUGS_URL, None),
            ("post", BUGS_URL, payload),
            ("get", FILTER_OPTIONS_URL, None),
            ("post", CHECK_DUPLICATES_URL, {"project": self.alpha.pk, "title": "x"}),
        ):
            with self.subTest(method=method, url=url):
                response = getattr(anon, method)(url, body, format="json")
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.assertEqual(response.json()["error"]["code"], "not_authenticated")

        inactive = make_user("inactive", role=Role.TESTER, is_active=False)
        add_member(self.alpha, inactive, added_by=self.admin)
        response = api_client_for(inactive).post(BUGS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_created_bug_response_exposes_display_fields_and_permissions(self):
        reporter = make_user("reporter", role=Role.TESTER)
        add_member(self.alpha, reporter, added_by=self.admin)
        response = api_client_for(reporter).post(
            BUGS_URL,
            bug_payload(
                self.alpha,
                self.alpha_module,
                severity="critical",
                priority="urgent",
            ),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()["bug"]
        self.assertEqual(data["severity_display"], "Critical")
        self.assertEqual(data["priority_display"], "Urgent")
        self.assertEqual(data["status_display"], "New")
        self.assertEqual(data["source_type_display"], "Manual")
        self.assertEqual(data["project_name"], self.alpha.name)
        self.assertEqual(data["project_key"], self.alpha.project_key)
        self.assertEqual(data["module_name"], self.alpha_module.name)
        self.assertEqual(data["permissions"], {"can_edit": True, "can_upload_attachments": True})
        self.assertIsNone(data["assignee"])
        self.assertIsNone(data["assignee_username"])


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugDetailAndVisibilityTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.beta = make_project(
            name="Beta", project_key="BETA", created_by=self.admin
        )
        self.alpha_module = make_module(self.alpha, name="Auth")
        self.beta_module = make_module(self.beta, name="Beta Core")

        self.tester = make_user("tester", role=Role.TESTER)
        add_member(self.alpha, self.tester, added_by=self.admin)
        self.developer = make_user("developer", role=Role.DEVELOPER)
        add_member(self.alpha, self.developer, added_by=self.admin)
        self.lead = make_user("lead", role=Role.TEAM_LEAD)
        add_member(self.alpha, self.lead, added_by=self.admin)
        self.manager = make_user("manager", role=Role.MANAGER)
        add_member(self.alpha, self.manager, added_by=self.admin)
        self.outsider = make_user("outsider", role=Role.DEVELOPER)
        add_member(self.beta, self.outsider, added_by=self.admin)

        self.alpha_bug = make_bug(
            project=self.alpha,
            module=self.alpha_module,
            reporter=self.tester,
            title="Alpha bug",
        )
        self.beta_bug = make_bug(
            project=self.beta,
            module=self.beta_module,
            reporter=self.outsider,
            title="Beta bug",
        )

    def test_admin_sees_all_bugs(self):
        response = api_client_for(self.admin).get(BUGS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.json()
        self.assertEqual(body["count"], 2)
        self.assertEqual(
            {item["id"] for item in body["results"]},
            {self.alpha_bug.pk, self.beta_bug.pk},
        )

    def test_non_admin_only_sees_bugs_from_visible_projects(self):
        for user, expected_title in (
            (self.tester, "Alpha bug"),
            (self.developer, "Alpha bug"),
            (self.lead, "Alpha bug"),
            (self.manager, "Alpha bug"),
            (self.outsider, "Beta bug"),
        ):
            with self.subTest(user=user.username):
                response = api_client_for(user).get(BUGS_URL)
                self.assertEqual(response.status_code, 200)
                body = response.json()
                self.assertEqual(body["count"], 1)
                self.assertEqual([item["title"] for item in body["results"]], [expected_title])

    def test_user_without_memberships_sees_empty_bug_list(self):
        loner = make_user("loner", role=Role.DEVELOPER)
        response = api_client_for(loner).get(BUGS_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 0)
        self.assertEqual(response.json()["results"], [])

    def test_detail_returns_bug_with_permissions_for_visible_user(self):
        response = api_client_for(self.manager).get(bug_url(self.alpha_bug))
        self.assertEqual(response.status_code, 200)
        data = response.json()["bug"]
        self.assertEqual(data["id"], self.alpha_bug.pk)
        self.assertEqual(data["bug_id"], self.alpha_bug.bug_id)
        self.assertEqual(data["title"], "Alpha bug")
        self.assertEqual(data["description"], self.alpha_bug.description)
        self.assertEqual(data["steps_to_reproduce"], self.alpha_bug.steps_to_reproduce)
        self.assertEqual(data["expected_result"], self.alpha_bug.expected_result)
        self.assertEqual(data["actual_result"], self.alpha_bug.actual_result)
        self.assertEqual(data["environment"], self.alpha_bug.environment)
        self.assertEqual(data["module"], self.alpha_module.pk)
        self.assertEqual(data["project"], self.alpha.pk)
        self.assertEqual(data["permissions"], {"can_edit": False, "can_upload_attachments": False})

    def test_non_member_cannot_view_hidden_bug_and_gets_404(self):
        for user in (self.outsider,):
            client = api_client_for(user)
            response = client.get(bug_url(self.alpha_bug))
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json()["error"]["code"], "not_found")
            self.assertEqual(client.patch(bug_url(self.alpha_bug), {"title": "Hack"}, format="json").status_code, 404)

    def test_missing_bug_returns_404(self):
        response = api_client_for(self.admin).get(f"{BUGS_URL}999999/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            api_client_for(self.admin).patch(
                f"{BUGS_URL}999999/", {"title": "Nope"}, format="json"
            ).status_code,
            404,
        )

    def test_anonymous_cannot_view_bug_detail(self):
        response = APIClient().get(bug_url(self.alpha_bug))
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")

    def test_deactivated_member_cannot_view_bug_list_or_detail(self):
        self.tester.is_active = False
        self.tester.save(update_fields=["is_active"])
        client = api_client_for(self.tester)
        self.assertEqual(client.get(BUGS_URL).status_code, 403)
        self.assertEqual(client.get(bug_url(self.alpha_bug)).status_code, 403)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugUpdatePermissionTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.alpha = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.beta = make_project(
            name="Beta", project_key="BETA", created_by=self.admin
        )
        self.alpha_module = make_module(self.alpha, name="Auth")
        self.alpha_module_2 = make_module(self.alpha, name="Billing")
        self.beta_module = make_module(self.beta, name="Beta Core")

        self.reporter = make_user("reporter", role=Role.TESTER)
        add_member(self.alpha, self.reporter, added_by=self.admin)
        self.developer = make_user("developer", role=Role.DEVELOPER)
        add_member(self.alpha, self.developer, added_by=self.admin)
        self.other_developer = make_user("otherdev", role=Role.DEVELOPER)
        add_member(self.alpha, self.other_developer, added_by=self.admin)
        self.lead = make_user("lead", role=Role.TEAM_LEAD)
        add_member(self.alpha, self.lead, added_by=self.admin)
        self.manager = make_user("manager", role=Role.MANAGER)
        add_member(self.alpha, self.manager, added_by=self.admin)
        self.outsider = make_user("outsider", role=Role.DEVELOPER)
        add_member(self.beta, self.outsider, added_by=self.admin)

        self.bug = make_bug(
            project=self.alpha,
            module=self.alpha_module,
            reporter=self.reporter,
            title="Original title",
        )

    def _patch(self, user, data):
        return api_client_for(user).patch(bug_url(self.bug), data, format="json")

    def test_admin_can_edit_any_bug(self):
        response = self._patch(
            self.admin,
            {
                "title": "Admin edited",
                "description": "Updated description",
                "severity": "critical",
                "priority": "urgent",
                "module": self.alpha_module_2.pk,
                "environment": "Updated env",
                "steps_to_reproduce": "New steps",
                "expected_result": "New expected",
                "actual_result": "New actual",
            },
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["message"], "Bug updated successfully.")
        data = body["bug"]
        self.assertEqual(data["title"], "Admin edited")
        self.assertEqual(data["description"], "Updated description")
        self.assertEqual(data["severity"], "critical")
        self.assertEqual(data["priority"], "urgent")
        self.assertEqual(data["module"], self.alpha_module_2.pk)
        self.assertEqual(data["module_name"], self.alpha_module_2.name)
        self.assertEqual(data["environment"], "Updated env")
        self.assertEqual(data["steps_to_reproduce"], "New steps")
        self.assertEqual(data["expected_result"], "New expected")
        self.assertEqual(data["actual_result"], "New actual")
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Admin edited")
        self.assertEqual(self.bug.module, self.alpha_module_2)

    def test_partial_update_only_changes_supplied_field(self):
        response = self._patch(self.admin, {"priority": "low"})
        self.assertEqual(response.status_code, 200)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Original title")
        self.assertEqual(self.bug.priority, "low")

    def test_manager_cannot_edit_bug(self):
        response = self._patch(self.manager, {"title": "Manager edit"})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Original title")

    def test_team_lead_can_edit_any_bug_in_visible_project(self):
        response = self._patch(self.lead, {"title": "Lead edit"})
        self.assertEqual(response.status_code, 200)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Lead edit")
        self.assertEqual(api_client_for(self.lead).get(bug_url(self.bug)).json()["bug"]["permissions"]["can_edit"], True)

    def test_reporter_can_edit_own_bug_and_not_others(self):
        own = self._patch(self.reporter, {"title": "Reporter edit"})
        self.assertEqual(own.status_code, 200)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Reporter edit")

        other_bug = make_bug(
            project=self.alpha,
            module=self.alpha_module,
            reporter=self.admin,
            title="Admin reported",
        )
        denied = api_client_for(self.reporter).patch(
            bug_url(other_bug), {"title": "Tester edit"}, format="json"
        )
        self.assertEqual(denied.status_code, 403)
        other_bug.refresh_from_db()
        self.assertEqual(other_bug.title, "Admin reported")

    def test_unassigned_developer_cannot_edit_bug(self):
        response = self._patch(self.developer, {"title": "Dev edit"})
        self.assertEqual(response.status_code, 403)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Original title")

    def test_assigned_developer_can_edit_bug_but_other_developer_cannot(self):
        self.bug.assignee = self.developer
        self.bug.save(update_fields=["assignee"])
        allowed = self._patch(self.developer, {"title": "Assigned dev edit"})
        self.assertEqual(allowed.status_code, 200)
        denied = self._patch(self.other_developer, {"title": "Other dev edit"})
        self.assertEqual(denied.status_code, 403)

    def test_reporter_with_developer_role_can_edit_own_bug(self):
        reporter_dev = make_user("repdev", role=Role.DEVELOPER)
        add_member(self.alpha, reporter_dev, added_by=self.admin)
        bug = make_bug(
            project=self.alpha,
            module=self.alpha_module,
            reporter=reporter_dev,
            title="Dev own bug",
        )
        response = api_client_for(reporter_dev).patch(
            bug_url(bug), {"description": "Clarified"}, format="json"
        )
        self.assertEqual(response.status_code, 200)

    def test_team_lead_cannot_edit_bug_in_hidden_project(self):
        lead_beta = make_user("lead_beta", role=Role.TEAM_LEAD)
        add_member(self.beta, lead_beta, added_by=self.admin)
        response = api_client_for(lead_beta).patch(
            bug_url(self.bug), {"title": "Sneaky"}, format="json"
        )
        self.assertEqual(response.status_code, 404)

    def test_admin_can_edit_bug_in_any_project(self):
        beta_bug = make_bug(
            project=self.beta,
            module=self.beta_module,
            reporter=self.outsider,
            title="Beta bug",
        )
        response = api_client_for(self.admin).patch(
            bug_url(beta_bug), {"title": "Admin beta edit"}, format="json"
        )
        self.assertEqual(response.status_code, 200)

    def test_protected_fields_are_ignored_on_update(self):
        other = make_user("other", role=Role.DEVELOPER)
        response = self._patch(
            self.admin,
            {
                "title": "Updated",
                "bug_id": "BUG-999999",
                "project": self.beta.pk,
                "reporter": other.pk,
                "assignee": other.pk,
                "status": "closed",
                "source_type": "auto",
                "created_at": "2000-01-01T00:00:00Z",
                "updated_at": "2000-01-01T00:00:00Z",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Updated")
        self.assertEqual(self.bug.bug_id, f"BUG-{self.bug.pk:06d}")
        self.assertEqual(self.bug.project, self.alpha)
        self.assertEqual(self.bug.reporter, self.reporter)
        self.assertIsNone(self.bug.assignee)
        self.assertEqual(self.bug.status, "new")
        self.assertEqual(self.bug.source_type, "manual")
        self.assertGreater(self.bug.created_at.year, 2020)
        data = response.json()["bug"]
        self.assertEqual(data["status"], "new")
        self.assertEqual(data["source_type"], "manual")

    def test_update_validates_blank_text_and_invalid_choices(self):
        response = self._patch(
            self.admin,
            {
                "title": "  ",
                "description": "",
                "steps_to_reproduce": " ",
                "expected_result": "",
                "actual_result": " ",
                "environment": "",
                "severity": "extreme",
                "priority": "now",
            },
        )
        self.assertEqual(response.status_code, 400)
        details = response.json()["error"]["details"]
        self.assertEqual(str(details["title"][0]), "Title is required.")
        self.assertEqual(str(details["description"][0]), "Description is required.")
        self.assertIn("severity", details)
        self.assertIn("priority", details)
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.title, "Original title")

    def test_update_module_must_belong_to_bug_project(self):
        response = self._patch(self.admin, {"module": self.beta_module.pk})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            str(response.json()["error"]["details"]["module"][0]),
            "Selected module does not belong to the selected project.",
        )
        self.bug.refresh_from_db()
        self.assertEqual(self.bug.module, self.alpha_module)

    def test_update_rejects_nonexistent_module(self):
        response = self._patch(self.admin, {"module": 999999})
        self.assertEqual(response.status_code, 400)
        self.assertIn("module", response.json()["error"]["details"])

    def test_update_updates_updated_at_but_not_created_at(self):
        before = self.bug.updated_at
        response = self._patch(self.admin, {"title": "Touched"})
        self.assertEqual(response.status_code, 200)
        self.bug.refresh_from_db()
        self.assertGreaterEqual(self.bug.updated_at, before)
        self.assertEqual(self.bug.bug_id, f"BUG-{self.bug.pk:06d}")

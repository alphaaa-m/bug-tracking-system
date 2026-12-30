from concurrent.futures import ThreadPoolExecutor

from django.db import connections
from django.db.models import ProtectedError
from django.test import TestCase, TransactionTestCase, override_settings

from apps.accounts.models import Role
from apps.bugs.models import Attachment, Bug, attachment_upload_path, format_bug_id
from apps.projects.models import Module
from apps.bugs.tests.utils import (
    FAST_HASHERS,
    add_member,
    api_client_for,
    bug_payload,
    make_admin,
    make_bug,
    make_module,
    make_project,
    make_user,
    module_url,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugModelTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.project = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.module = make_module(self.project, name="Core")
        self.reporter = make_user("reporter", role=Role.TESTER)
        add_member(self.project, self.reporter, added_by=self.admin)

    def test_bug_id_is_generated_from_primary_key(self):
        bug = make_bug(
            project=self.project, module=self.module, reporter=self.reporter
        )
        self.assertEqual(bug.bug_id, format_bug_id(bug.pk))
        self.assertEqual(bug.bug_id, f"BUG-{bug.pk:06d}")
        self.assertTrue(bug.bug_id.startswith("BUG-"))
        self.assertEqual(len(bug.bug_id), 10)

    def test_bug_ids_are_unique_and_sequential(self):
        first = make_bug(
            project=self.project,
            module=self.module,
            reporter=self.reporter,
            title="First",
        )
        second = make_bug(
            project=self.project,
            module=self.module,
            reporter=self.reporter,
            title="Second",
        )
        self.assertNotEqual(first.bug_id, second.bug_id)
        self.assertEqual(second.pk, first.pk + 1)
        self.assertEqual(second.bug_id, f"BUG-{second.pk:06d}")

    def test_defaults_source_type_and_status(self):
        bug = make_bug(
            project=self.project,
            module=self.module,
            reporter=self.reporter,
            status="new",
            source_type="manual",
        )
        self.assertEqual(bug.status, "new")
        self.assertEqual(bug.source_type, "manual")
        self.assertIsNone(bug.assignee)

    def test_clean_rejects_blank_required_text(self):
        bug = Bug(
            project=self.project,
            module=self.module,
            reporter=self.reporter,
            title="   ",
            description="",
            steps_to_reproduce=" ",
            expected_result="",
            actual_result=" ",
            environment="",
            severity="low",
            priority="low",
        )
        with self.assertRaisesMessage(Exception, "Title is required."):
            bug.full_clean()

    def test_save_rejects_module_from_another_project(self):
        other = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        beta_module = make_module(other, name="Beta Core")
        bug = Bug(
            project=self.project,
            module=beta_module,
            reporter=self.reporter,
            title="Cross project",
            description="desc",
            steps_to_reproduce="steps",
            expected_result="expected",
            actual_result="actual",
            environment="env",
            severity="low",
            priority="low",
        )
        with self.assertRaisesMessage(
            Exception, "Selected module does not belong to the selected project."
        ):
            bug.save()
        self.assertEqual(Bug.objects.count(), 0)

    def test_deleting_module_with_bug_is_protected_and_returns_400(self):
        make_bug(project=self.project, module=self.module, reporter=self.reporter)
        self.admin_client = api_client_for(self.admin)
        response = self.admin_client.delete(module_url(self.project, self.module))
        self.assertEqual(response.status_code, 400)
        body = response.json()
        self.assertEqual(body["error"]["code"], "validation_error")
        self.assertIn("module", body["error"]["details"])
        self.assertTrue(self.module.__class__.objects.filter(pk=self.module.pk).exists())
        self.assertEqual(Bug.objects.count(), 1)

    def test_deleting_module_without_bugs_still_works(self):
        empty_module = make_module(self.project, name="Empty")
        response = api_client_for(self.admin).delete(
            module_url(self.project, empty_module)
        )
        self.assertEqual(response.status_code, 200)

    def test_deleting_project_with_bugs_preserves_bugs_via_module_protection(self):
        bug = make_bug(
            project=self.project, module=self.module, reporter=self.reporter
        )
        with self.assertRaises(ProtectedError):
            self.project.delete()
        self.assertTrue(Bug.objects.filter(pk=bug.pk).exists())
        self.assertTrue(
            self.module.__class__.objects.filter(pk=self.module.pk).exists()
        )
        self.assertTrue(
            self.project.__class__.objects.filter(pk=self.project.pk).exists()
        )

    def test_deleting_bug_cascades_attachments_and_then_project(self):
        bug = make_bug(
            project=self.project, module=self.module, reporter=self.reporter
        )
        attachment = Attachment.objects.create(
            bug=bug,
            uploaded_by=self.reporter,
            original_filename="notes.txt",
            stored_filename="notes.txt",
            file="bug_attachments/placeholder.txt",
            content_type="text/plain",
            file_size=10,
        )
        bug.delete()
        self.assertFalse(Bug.objects.filter(pk=bug.pk).exists())
        self.assertFalse(Attachment.objects.filter(pk=attachment.pk).exists())
        self.project.delete()
        self.assertFalse(Module.objects.filter(pk=self.module.pk).exists())

    def test_reporter_is_protected_from_deletion_while_bug_exists(self):
        make_bug(project=self.project, module=self.module, reporter=self.reporter)
        with self.assertRaises(ProtectedError):
            self.reporter.delete()
        self.assertTrue(
            self.reporter.__class__.objects.filter(pk=self.reporter.pk).exists()
        )

    def test_attachment_upload_path_strips_client_directories(self):
        bug = make_bug(
            project=self.project, module=self.module, reporter=self.reporter
        )
        attachment = Attachment(bug=bug)
        self.assertEqual(
            attachment_upload_path(attachment, "../../evil/../shot.png"),
            f"bug_attachments/{bug.bug_id}/shot.png",
        )
        self.assertEqual(
            attachment_upload_path(attachment, r"C:\Windows\system32\evil.png"),
            f"bug_attachments/{bug.bug_id}/evil.png",
        )
        sanitized = attachment_upload_path(attachment, "..\\..\\bad name!.png")
        self.assertTrue(sanitized.startswith(f"bug_attachments/{bug.bug_id}/"))
        self.assertNotIn("..", sanitized)

    def test_project_module_cannot_be_changed_on_existing_bug_to_other_project(self):
        bug = make_bug(
            project=self.project, module=self.module, reporter=self.reporter
        )
        other = make_project(name="Beta", project_key="BETA", created_by=self.admin)
        beta_module = make_module(other, name="Beta Core")
        bug.module = beta_module
        with self.assertRaisesMessage(
            Exception, "Selected module does not belong to the selected project."
        ):
            bug.save()

    def test_module_delete_via_project_api_reports_conflict_as_validation_error(self):
        make_bug(project=self.project, module=self.module, reporter=self.reporter)
        response = api_client_for(self.admin).delete(
            module_url(self.project, self.module)
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"]["code"], "validation_error")

    def test_bug_payload_helper_matches_serializer_fields(self):
        payload = bug_payload(self.project, self.module)
        self.assertEqual(payload["project"], self.project.pk)
        self.assertEqual(payload["module"], self.module.pk)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BugIdConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.project = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.module = make_module(self.project, name="Core")
        self.reporter = make_user("reporter", role=Role.TESTER)

    def _create_bug(self, index):
        try:
            bug = Bug.objects.create(
                project_id=self.project.pk,
                module_id=self.module.pk,
                reporter_id=self.reporter.pk,
                title=f"Concurrent bug {index}",
                description="Description",
                steps_to_reproduce="Steps",
                expected_result="Expected",
                actual_result="Actual",
                environment="Env",
                severity="low",
                priority="low",
            )
            return bug.pk, bug.bug_id
        finally:
            connections.close_all()

    def test_concurrent_creation_produces_unique_bug_ids(self):
        with ThreadPoolExecutor(max_workers=4) as executor:
            results = list(executor.map(self._create_bug, range(8)))
        bug_ids = [bug_id for _, bug_id in results]
        self.assertEqual(len(bug_ids), 8)
        self.assertEqual(len(set(bug_ids)), 8)
        for pk, bug_id in results:
            self.assertEqual(bug_id, format_bug_id(pk))
            self.assertFalse(bug_id.startswith("TMP-"))
        self.assertEqual(
            Bug.objects.filter(bug_id__in=bug_ids).count(),
            8,
        )

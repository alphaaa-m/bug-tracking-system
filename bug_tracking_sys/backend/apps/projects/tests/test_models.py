from datetime import date

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings

from apps.projects.models import Module, Project, ProjectMembership, ProjectRole

from .utils import (
    FAST_HASHERS,
    add_member,
    make_admin,
    make_module,
    make_project,
    make_user,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectModelTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")

    def test_project_str_and_timestamps(self):
        project = make_project(created_by=self.admin)
        self.assertEqual(str(project), "Alpha Project (ALPHA)")
        self.assertIsNotNone(project.created_at)
        self.assertIsNotNone(project.updated_at)
        self.assertEqual(project.created_by, self.admin)

    def test_end_date_before_start_date_is_rejected_by_database(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Project.objects.create(
                    name="Invalid Dates",
                    project_key="INVALID-DATES",
                    start_date=date(2026, 5, 10),
                    end_date=date(2026, 5, 9),
                )

    def test_model_clean_rejects_end_date_before_start_date(self):
        project = Project(
            name="Invalid Dates",
            project_key="INVALID-CLEAN",
            start_date=date(2026, 5, 10),
            end_date=date(2026, 5, 9),
        )
        with self.assertRaises(ValidationError) as context:
            project.full_clean()
        self.assertIn("end_date", context.exception.message_dict)

    def test_project_key_is_unique_case_insensitively(self):
        make_project(name="First", project_key="AlphaKey")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Project.objects.create(
                    name="Second",
                    project_key="alphakey",
                    start_date=date(2026, 1, 1),
                )

    def test_project_clean_rejects_blank_name_and_key(self):
        blank = Project(name=" ", project_key=" ", start_date=date(2026, 1, 1))
        with self.assertRaises(ValidationError) as context:
            blank.full_clean()
        self.assertIn("name", context.exception.message_dict)
        self.assertIn("project_key", context.exception.message_dict)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ProjectMembershipModelTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.project = make_project(created_by=self.admin)
        self.user = make_user("dev", role="developer")

    def test_membership_records_added_by_and_default_role(self):
        membership = ProjectMembership.objects.create(
            project=self.project,
            user=self.user,
            added_by=self.admin,
        )
        self.assertEqual(membership.project_role, ProjectRole.MEMBER)
        self.assertEqual(membership.added_by, self.admin)
        self.assertIsNotNone(membership.created_at)
        self.assertTrue(
            self.user.project_memberships.filter(project=self.project).exists()
        )

    def test_duplicate_membership_is_rejected_by_database(self):
        add_member(self.project, self.user, added_by=self.admin)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ProjectMembership.objects.create(
                    project=self.project,
                    user=self.user,
                    project_role=ProjectRole.TESTER,
                )

    def test_removing_membership_does_not_delete_user(self):
        membership = add_member(self.project, self.user, added_by=self.admin)
        user_id = self.user.pk
        membership.delete()
        self.assertFalse(ProjectMembership.objects.filter(pk=membership.pk).exists())
        self.user.refresh_from_db()
        self.assertEqual(self.user.pk, user_id)
        self.assertTrue(self.user.is_active)

    def test_administrator_project_role_is_not_a_valid_choice(self):
        self.assertNotIn("administrator", ProjectRole.values)
        membership = ProjectMembership(
            project=self.project,
            user=self.user,
            project_role="administrator",
        )
        with self.assertRaises(ValidationError):
            membership.full_clean()

    def test_user_can_belong_to_multiple_projects(self):
        other = make_project(name="Beta", project_key="BETA")
        add_member(self.project, self.user, added_by=self.admin)
        add_member(other, self.user, added_by=self.admin)
        self.assertEqual(self.user.project_memberships.count(), 2)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class ModuleModelTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.project = make_project(created_by=self.admin)
        self.other_project = make_project(name="Beta", project_key="BETA")

    def test_multiple_modules_per_project(self):
        first = make_module(self.project, name="Authentication", created_by=self.admin)
        second = make_module(self.project, name="Reporting", created_by=self.admin)
        self.assertEqual(self.project.modules.count(), 2)
        self.assertEqual(list(self.project.modules.all()), [first, second])
        self.assertEqual(str(first), "Authentication (ALPHA)")

    def test_module_name_is_unique_within_project_case_insensitively(self):
        make_module(self.project, name="Payments")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Module.objects.create(project=self.project, name="payments")

    def test_same_module_name_allowed_in_different_projects(self):
        make_module(self.project, name="Payments")
        other = make_module(self.other_project, name="payments")
        self.assertEqual(other.project, self.other_project)

    def test_module_requires_existing_project(self):
        orphan = Module(project_id=999999, name="Orphan")
        with self.assertRaises(ValidationError) as context:
            orphan.full_clean()
        self.assertIn("project", context.exception.message_dict)

    def test_blank_module_name_rejected_by_clean(self):
        module = Module(project=self.project, name="   ")
        with self.assertRaises(ValidationError) as context:
            module.full_clean()
        self.assertIn("name", context.exception.message_dict)

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings

from apps.accounts.models import Role, User

from .utils import FAST_HASHERS, PASSWORD, make_user


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class UserModelTests(TestCase):
    def test_all_five_roles_are_defined(self):
        self.assertEqual(
            set(Role.values),
            {"tester", "developer", "team_lead", "manager", "administrator"},
        )

    @override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.PBKDF2PasswordHasher"])
    def test_create_user_hashes_password_and_assigns_default_role(self):
        user = User.objects.create_user(
            username="alice",
            email="alice@example.com",
            password=PASSWORD,
        )

        self.assertEqual(user.role, Role.TESTER)
        self.assertTrue(user.is_active)
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.password.startswith("pbkdf2_sha256$"))
        self.assertTrue(user.check_password(PASSWORD))
        self.assertFalse(user.check_password("wrong-password"))

    def test_create_superuser_uses_administrator_role(self):
        admin = User.objects.create_superuser(
            username="root",
            email="root@example.com",
            password=PASSWORD,
        )
        self.assertEqual(admin.role, Role.ADMINISTRATOR)
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_administrator)

    def test_role_helpers_and_capabilities(self):
        admin = make_user("admin1", role=Role.ADMINISTRATOR)
        tester = make_user("tester1", role=Role.TESTER)

        self.assertTrue(admin.is_administrator)
        self.assertTrue(admin.capabilities["manage_users"])
        self.assertTrue(admin.capabilities["system_wide_access"])
        self.assertFalse(tester.is_administrator)
        self.assertFalse(tester.capabilities["manage_users"])
        self.assertTrue(tester.capabilities["report_bugs"])
        self.assertTrue(tester.has_role(Role.TESTER, Role.DEVELOPER))
        self.assertFalse(tester.has_role(Role.ADMINISTRATOR))

    def test_email_must_be_unique_case_insensitively(self):
        make_user("user1", email="Same@Example.com")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                User.objects.create_user(
                    username="user2",
                    email="same@example.com",
                    password=PASSWORD,
                )

    def test_username_must_be_unique_case_insensitively(self):
        make_user("UniqueName")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                User.objects.create_user(
                    username="uniquename",
                    email="other@example.com",
                    password=PASSWORD,
                )

    def test_model_field_validation_rejects_invalid_email(self):
        user = User(
            username="validname",
            email="not-an-email",
            role=Role.TESTER,
        )
        with self.assertRaises(ValidationError):
            user.full_clean()

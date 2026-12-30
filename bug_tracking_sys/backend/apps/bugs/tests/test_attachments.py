import os
import shutil
import tempfile
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.files.storage import default_storage
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import Role
from apps.bugs.models import Attachment
from apps.bugs.services import (
    attachment_limits,
    sanitize_original_filename,
    validate_upload,
)
from apps.bugs.tests.utils import (
    BUGS_URL,
    FAST_HASHERS,
    JPEG_BYTES,
    PDF_BYTES,
    PNG_BYTES,
    TXT_BYTES,
    add_member,
    api_client_for,
    attachment_download_url,
    attachments_url,
    bug_url,
    jpeg_upload,
    make_admin,
    make_bug,
    make_module,
    make_project,
    make_user,
    pdf_upload,
    png_upload,
    txt_upload,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class AttachmentTestCase(TestCase):
    def setUp(self):
        self.media_root = tempfile.mkdtemp(prefix="bug-attachments-test-")
        self._media_override = override_settings(MEDIA_ROOT=self.media_root)
        self._media_override.enable()
        self.addCleanup(self._media_override.disable)
        self.addCleanup(shutil.rmtree, self.media_root, True)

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

        self.bug = make_bug(
            project=self.alpha,
            module=self.alpha_module,
            reporter=self.tester,
            title="Bug with attachments",
        )
        self.beta_bug = make_bug(
            project=self.beta,
            module=self.beta_module,
            reporter=self.outsider,
            title="Beta bug",
        )

        self.admin_client = api_client_for(self.admin)
        self.tester_client = api_client_for(self.tester)
        self.manager_client = api_client_for(self.manager)
        self.outsider_client = api_client_for(self.outsider)

    def upload(self, client, files, *, bug=None, field="files"):
        bug = bug or self.bug
        if isinstance(files, (list, tuple)):
            data = {field: list(files)}
        else:
            data = {field: files}
        return client.post(attachments_url(bug), data, format="multipart")

    def stored_files(self):
        found = []
        for root, _dirs, filenames in os.walk(self.media_root):
            for filename in filenames:
                found.append(os.path.join(root, filename))
        return found


class AttachmentUploadTests(AttachmentTestCase):
    def test_member_can_upload_all_allowed_file_types(self):
        response = self.upload(
            self.tester_client,
            [png_upload(), jpeg_upload(), pdf_upload(), txt_upload()],
        )
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["message"], "Attachments uploaded successfully.")
        self.assertEqual(len(body["attachments"]), 4)
        expected_types = {
            "screenshot.png": "image/png",
            "photo.jpg": "image/jpeg",
            "report.pdf": "application/pdf",
            "notes.txt": "text/plain",
        }
        attachments = Attachment.objects.filter(bug=self.bug).order_by("id")
        self.assertEqual(attachments.count(), 4)
        for attachment in attachments:
            self.assertEqual(
                attachment.content_type, expected_types[attachment.original_filename]
            )
            self.assertEqual(attachment.uploaded_by, self.tester)
            self.assertEqual(attachment.file_size, len(attachment.file.read()))
            attachment.file.seek(0)
            self.assertTrue(attachment.file_path.startswith(f"bug_attachments/{self.bug.bug_id}/"))
            self.assertRegex(attachment.stored_filename, r"^[0-9a-f]{32}\.(png|jpg|pdf|txt)$")
            self.assertNotEqual(attachment.stored_filename, attachment.original_filename)
            self.assertEqual(os.path.basename(attachment.file.name), attachment.stored_filename)
            self.assertTrue(os.path.isfile(attachment.file.path))

        for item in body["attachments"]:
            self.assertEqual(set(item.keys()), {
                "id",
                "bug",
                "original_filename",
                "content_type",
                "file_size",
                "uploaded_by",
                "uploaded_by_username",
                "download_url",
                "created_at",
            })
            self.assertEqual(item["uploaded_by"], self.tester.pk)
            self.assertEqual(item["uploaded_by_username"], "tester")
            self.assertEqual(
                item["download_url"],
                f"/api/v1/bugs/{self.bug.pk}/attachments/{item['id']}/download/",
            )

    def test_jpeg_extension_and_case_insensitive_extension_are_accepted(self):
        jpeg_file = SimpleUploadedFile("photo.JPEG", JPEG_BYTES, content_type="image/jpeg")
        png_file = SimpleUploadedFile("shot.PNG", PNG_BYTES, content_type="image/png")
        response = self.upload(self.tester_client, [jpeg_file, png_file])
        self.assertEqual(response.status_code, 201)
        names = [a.original_filename for a in Attachment.objects.filter(bug=self.bug)]
        self.assertEqual(names, ["photo.JPEG", "shot.PNG"])
        for attachment in Attachment.objects.filter(bug=self.bug):
            self.assertRegex(attachment.stored_filename, r"^[0-9a-f]{32}\.(jpeg|png)$")

    def test_upload_accepts_various_multipart_field_names(self):
        for field, upload in (
            ("file", png_upload("one.png")),
            ("attachments", jpeg_upload("two.jpg")),
            ("upload", pdf_upload("three.pdf")),
        ):
            with self.subTest(field=field):
                response = self.upload(self.tester_client, upload, field=field)
                self.assertEqual(response.status_code, 201)
        self.assertEqual(Attachment.objects.filter(bug=self.bug).count(), 3)

    def test_upload_without_files_is_rejected(self):
        response = self.tester_client.post(attachments_url(self.bug), {}, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertIn("files", response.json()["error"]["details"])
        self.assertEqual(Attachment.objects.count(), 0)

    def test_admin_can_upload_to_any_bug(self):
        response = self.upload(self.admin_client, png_upload(), bug=self.beta_bug)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Attachment.objects.get().uploaded_by, self.admin)

    def test_manager_cannot_upload_even_as_project_member(self):
        response = self.upload(self.manager_client, png_upload())
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")
        self.assertEqual(Attachment.objects.count(), 0)
        self.assertEqual(self.stored_files(), [])

    def test_developer_and_team_lead_members_can_upload(self):
        response = self.upload(api_client_for(self.developer), txt_upload())
        self.assertEqual(response.status_code, 201)
        response = self.upload(api_client_for(self.lead), txt_upload("lead.txt"))
        self.assertEqual(response.status_code, 201)

    def test_non_member_cannot_upload_and_gets_404(self):
        response = self.upload(self.outsider_client, png_upload())
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")
        self.assertEqual(Attachment.objects.count(), 0)

    def test_upload_to_missing_bug_returns_404(self):
        fake_bug = type("FakeBug", (), {"pk": 999999})()
        response = self.tester_client.post(
            attachments_url(fake_bug), {"files": [png_upload()]}, format="multipart"
        )
        self.assertEqual(response.status_code, 404)

    def test_anonymous_and_inactive_users_cannot_upload(self):
        anon = APIClient()
        response = anon.post(
            attachments_url(self.bug), {"files": [png_upload()]}, format="multipart"
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")

        self.tester.is_active = False
        self.tester.save(update_fields=["is_active"])
        response = self.upload(api_client_for(self.tester), png_upload())
        self.assertEqual(response.status_code, 403)

    def test_disallowed_extensions_are_rejected(self):
        disallowed = [
            ("malware.exe", b"MZ\x90\x00", "application/x-msdownload"),
            ("script.py", b"print('hi')", "text/x-python"),
            ("shell.sh", b"#!/bin/sh\necho hi", "application/x-sh"),
            ("page.html", b"<html><script>alert(1)</script></html>", "text/html"),
            ("image.svg", b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", "image/svg+xml"),
            ("archive.zip", b"PK\x03\x04" + b"\x00" * 20, "application/zip"),
            ("noextension", PNG_BYTES, "image/png"),
        ]
        for name, data, content_type in disallowed:
            with self.subTest(name=name):
                file = SimpleUploadedFile(name, data, content_type=content_type)
                response = self.upload(self.tester_client, file)
                self.assertEqual(response.status_code, 400)
                error = response.json()["error"]
                self.assertEqual(error["code"], "validation_error")
                self.assertIn("files", error["details"])
        self.assertEqual(Attachment.objects.count(), 0)
        self.assertEqual(self.stored_files(), [])

    def test_extension_must_be_configured_in_allowlist(self):
        with self.settings(BUG_ATTACHMENT_ALLOWED_EXTENSIONS=["txt"]):
            png_response = self.upload(self.tester_client, png_upload())
            self.assertEqual(png_response.status_code, 400)
            self.assertIn("files", png_response.json()["error"]["details"])
            self.assertIn("png", str(png_response.json()))
            self.assertIn("txt", str(png_response.json()))
            self.assertEqual(Attachment.objects.count(), 0)

            txt_response = self.upload(self.tester_client, txt_upload())
            self.assertEqual(txt_response.status_code, 201)

    def test_content_must_match_extension_even_when_declared_type_is_valid(self):
        fake_png = SimpleUploadedFile(
            "fake.png", b"<html><body>not an image</body></html>", content_type="image/png"
        )
        response = self.upload(self.tester_client, fake_png)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Attachment.objects.count(), 0)

        fake_pdf = SimpleUploadedFile(
            "fake.pdf", b"plain text pretending to be a pdf", content_type="application/pdf"
        )
        response = self.upload(self.tester_client, fake_pdf)
        self.assertEqual(response.status_code, 400)

        fake_jpg = SimpleUploadedFile(
            "fake.jpg", PNG_BYTES, content_type="image/jpeg"
        )
        response = self.upload(self.tester_client, fake_jpg)
        self.assertEqual(response.status_code, 400)

        self.assertEqual(Attachment.objects.count(), 0)
        self.assertEqual(self.stored_files(), [])

    def test_declared_content_type_must_match_extension(self):
        mismatch = SimpleUploadedFile("shot.png", PNG_BYTES, content_type="text/html")
        response = self.upload(self.tester_client, mismatch)
        self.assertEqual(response.status_code, 400)
        self.assertIn("content type", str(response.json()).lower())

        pdf_as_text = SimpleUploadedFile("report.pdf", PDF_BYTES, content_type="text/plain")
        response = self.upload(self.tester_client, pdf_as_text)
        self.assertEqual(response.status_code, 400)

    def test_generic_octet_stream_content_type_is_accepted_when_bytes_match(self):
        generic = SimpleUploadedFile(
            "generic.png", PNG_BYTES, content_type="application/octet-stream"
        )
        response = self.upload(self.tester_client, generic)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["attachments"][0]["content_type"], "image/png")

    def test_binary_or_invalid_text_files_are_rejected(self):
        binary_txt = SimpleUploadedFile(
            "binary.txt", b"\x00\x01\x02binary", content_type="text/plain"
        )
        self.assertEqual(self.upload(self.tester_client, binary_txt).status_code, 400)

        invalid_utf8 = SimpleUploadedFile(
            "bad.txt", b"\xff\xfe\xfd", content_type="text/plain"
        )
        self.assertEqual(self.upload(self.tester_client, invalid_utf8).status_code, 400)

        control_txt = SimpleUploadedFile(
            "ctrl.txt", b"hello\x07world", content_type="text/plain"
        )
        self.assertEqual(self.upload(self.tester_client, control_txt).status_code, 400)

        empty_txt = SimpleUploadedFile("empty.txt", b"", content_type="text/plain")
        self.assertEqual(self.upload(self.tester_client, empty_txt).status_code, 400)

        self.assertEqual(Attachment.objects.count(), 0)

    def test_utf8_text_file_with_unicode_is_accepted(self):
        content = "Erro ao salvar — passo 1\n".encode("utf-8")
        file = SimpleUploadedFile("notes-pt.txt", content, content_type="text/plain")
        response = self.upload(self.tester_client, file)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["attachments"][0]["file_size"], len(content))

    def test_size_limit_is_enforced(self):
        with self.settings(BUG_ATTACHMENT_MAX_SIZE_BYTES=32):
            too_big = SimpleUploadedFile(
                "big.txt", b"a" * 33, content_type="text/plain"
            )
            response = self.upload(self.tester_client, too_big)
            self.assertEqual(response.status_code, 400)
            self.assertIn("maximum allowed size", str(response.json()).lower())
            self.assertEqual(Attachment.objects.count(), 0)
            self.assertEqual(self.stored_files(), [])

            exact = SimpleUploadedFile(
                "exact.txt", b"a" * 32, content_type="text/plain"
            )
            response = self.upload(self.tester_client, exact)
            self.assertEqual(response.status_code, 201)

    def test_max_attachments_per_bug_is_enforced(self):
        with self.settings(BUG_ATTACHMENT_MAX_FILES_PER_BUG=2):
            response = self.upload(
                self.tester_client, [png_upload("a.png"), png_upload("b.png")]
            )
            self.assertEqual(response.status_code, 201)

            extra = self.upload(self.tester_client, png_upload("c.png"))
            self.assertEqual(extra.status_code, 400)
            self.assertIn("at most 2 attachments", str(extra.json()))
            self.assertEqual(Attachment.objects.filter(bug=self.bug).count(), 2)

            batch = self.upload(
                self.tester_client, [png_upload("d.png"), png_upload("e.png")]
            )
            self.assertEqual(batch.status_code, 400)
            self.assertEqual(Attachment.objects.filter(bug=self.bug).count(), 2)

    def test_batch_is_atomic_when_one_file_is_invalid(self):
        good = png_upload("good.png")
        bad = SimpleUploadedFile("evil.exe", b"MZ", content_type="application/x-msdownload")
        response = self.upload(self.tester_client, [good, bad])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Attachment.objects.count(), 0)
        self.assertEqual(self.stored_files(), [])

    def test_batch_validation_error_lists_every_invalid_file(self):
        response = self.upload(
            self.tester_client,
            [
                SimpleUploadedFile("bad.exe", b"MZ", content_type="application/octet-stream"),
                SimpleUploadedFile("bad.html", b"<html></html>", content_type="text/html"),
            ],
        )
        self.assertEqual(response.status_code, 400)
        details = response.json()["error"]["details"]["files"]
        self.assertEqual(len(details), 2)
        self.assertTrue(any("bad.exe" in item for item in details))
        self.assertTrue(any("bad.html" in item for item in details))

    def test_storage_is_cleaned_up_when_database_save_fails(self):
        with mock.patch.object(
            Attachment, "save", side_effect=RuntimeError("database unavailable")
        ):
            response = self.upload(
                self.tester_client, [png_upload("a.png"), png_upload("b.png")]
            )
        self.assertEqual(response.status_code, 500)
        self.assertEqual(Attachment.objects.count(), 0)
        self.assertEqual(self.stored_files(), [])

    def test_generated_storage_names_are_unique_for_identical_uploads(self):
        response = self.upload(
            self.tester_client, [png_upload("same.png"), png_upload("same.png")]
        )
        self.assertEqual(response.status_code, 201)
        attachments = list(Attachment.objects.filter(bug=self.bug))
        self.assertEqual(len(attachments), 2)
        self.assertNotEqual(attachments[0].stored_filename, attachments[1].stored_filename)
        self.assertNotEqual(attachments[0].file.name, attachments[1].file.name)

    def test_malicious_filename_is_sanitized_and_stored_inside_bug_directory(self):
        malicious = png_upload("safe.png")
        malicious._name = "../../../etc/passwd.png"
        response = self.upload(self.tester_client, malicious)
        self.assertEqual(response.status_code, 201)
        attachment = Attachment.objects.get()
        self.assertNotIn("..", attachment.original_filename)
        self.assertNotIn("/", attachment.original_filename)
        self.assertNotIn("\\", attachment.original_filename)
        self.assertEqual(attachment.original_filename, "passwd.png")
        self.assertTrue(
            attachment.file.name.startswith(f"bug_attachments/{self.bug.bug_id}/")
        )
        self.assertNotIn("..", attachment.file.name)
        real_path = os.path.realpath(attachment.file.path)
        self.assertTrue(real_path.startswith(os.path.realpath(self.media_root)))

    def test_sanitize_original_filename_removes_paths_and_control_characters(self):
        self.assertEqual(sanitize_original_filename("../../evil.png"), "evil.png")
        self.assertEqual(sanitize_original_filename(r"C:\tmp\photo.jpg"), "photo.jpg")
        self.assertEqual(sanitize_original_filename("bad\x00name<>.png"), "badname.png")
        self.assertEqual(sanitize_original_filename("   "), "attachment")
        self.assertEqual(sanitize_original_filename(""), "attachment")
        self.assertEqual(sanitize_original_filename("..."), "attachment")
        self.assertLessEqual(len(sanitize_original_filename("a" * 400 + ".png")), 255)

    def test_double_extension_keeps_original_name_but_stores_generated_safe_name(self):
        file = SimpleUploadedFile("evil.php.png", PNG_BYTES, content_type="image/png")
        response = self.upload(self.tester_client, file)
        self.assertEqual(response.status_code, 201)
        attachment = Attachment.objects.get()
        self.assertEqual(attachment.original_filename, "evil.php.png")
        self.assertRegex(attachment.stored_filename, r"^[0-9a-f]{32}\.png$")

    def test_uploaded_file_uses_django_configured_storage_and_is_not_executed(self):
        field = Attachment._meta.get_field("file")
        self.assertIs(field.storage, default_storage)
        response = self.upload(self.tester_client, txt_upload())
        self.assertEqual(response.status_code, 201)
        attachment = Attachment.objects.get()
        with open(attachment.file.path, "rb") as handle:
            stored = handle.read()
        self.assertEqual(stored, TXT_BYTES)


class AttachmentReadAndDownloadTests(AttachmentTestCase):
    def setUp(self):
        super().setUp()
        response = self.upload(self.tester_client, png_upload("screenshot.png"))
        self.assertEqual(response.status_code, 201)
        self.attachment = Attachment.objects.get()
        self.attachment_data = response.json()["attachments"][0]

    def test_list_attachments_for_visible_bug(self):
        for user in (self.admin, self.tester, self.developer, self.lead, self.manager):
            with self.subTest(user=user.username):
                response = api_client_for(user).get(attachments_url(self.bug))
                self.assertEqual(response.status_code, 200)
                body = response.json()
                self.assertEqual(body["count"], 1)
                item = body["results"][0]
                self.assertEqual(item["id"], self.attachment.pk)
                self.assertEqual(item["original_filename"], "screenshot.png")
                self.assertEqual(item["content_type"], "image/png")
                self.assertEqual(item["file_size"], len(PNG_BYTES))
                self.assertEqual(
                    item["download_url"],
                    f"/api/v1/bugs/{self.bug.pk}/attachments/{self.attachment.pk}/download/",
                )

    def test_attachment_metadata_never_exposes_storage_details(self):
        response = self.tester_client.get(attachments_url(self.bug))
        payload = response.json()
        serialized = str(payload)
        item = payload["results"][0]
        for forbidden in (
            "file_path",
            "stored_filename",
            "file",
            "media/",
            "bug_attachments",
            self.attachment.stored_filename,
            self.attachment.file.name,
        ):
            self.assertNotIn(forbidden, item)
        self.assertNotIn("media/", serialized)
        self.assertNotIn("bug_attachments", serialized)
        self.assertNotIn(self.attachment.stored_filename, serialized)
        self.assertNotIn("MEDIA_URL", serialized)

    def test_non_member_cannot_list_attachments(self):
        response = self.outsider_client.get(attachments_url(self.bug))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_download_streams_file_with_safe_headers(self):
        response = self.tester_client.get(
            attachment_download_url(self.bug, self.attachment)
        )
        self.assertEqual(response.status_code, 200)
        body = b"".join(response.streaming_content)
        self.assertEqual(body, PNG_BYTES)
        self.assertEqual(response["Content-Type"], "image/png")
        self.assertIn("attachment", response["Content-Disposition"])
        self.assertIn("screenshot.png", response["Content-Disposition"])
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertEqual(response["Cache-Control"], "private, no-store")
        self.assertNotIn("bug_attachments", response["Content-Disposition"])

    def test_manager_member_and_admin_can_download(self):
        for user in (self.admin, self.manager, self.lead, self.developer):
            with self.subTest(user=user.username):
                response = api_client_for(user).get(
                    attachment_download_url(self.bug, self.attachment)
                )
                self.assertEqual(response.status_code, 200)
                b"".join(response.streaming_content)

    def test_non_member_cannot_download_and_gets_404(self):
        response = self.outsider_client.get(
            attachment_download_url(self.bug, self.attachment)
        )
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_anonymous_cannot_download(self):
        response = APIClient().get(
            attachment_download_url(self.bug, self.attachment)
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")

    def test_attachment_must_belong_to_bug_in_url(self):
        response = self.tester_client.get(
            attachment_download_url(self.beta_bug, self.attachment)
        )
        self.assertEqual(response.status_code, 404)
        response = self.admin_client.get(
            attachment_download_url(self.beta_bug, self.attachment)
        )
        self.assertEqual(response.status_code, 404)

    def test_missing_download_attachment_or_bug_returns_404(self):
        self.assertEqual(
            self.tester_client.get(
                f"{BUGS_URL}{self.bug.pk}/attachments/999999/download/"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.tester_client.get(
                f"{BUGS_URL}999999/attachments/{self.attachment.pk}/download/"
            ).status_code,
            404,
        )

    def test_missing_file_on_disk_returns_404(self):
        os.remove(self.attachment.file.path)
        response = self.tester_client.get(
            attachment_download_url(self.bug, self.attachment)
        )
        self.assertEqual(response.status_code, 404)

    def test_download_url_reverses_with_expected_route(self):
        self.assertEqual(
            reverse(
                "bugs:attachment-download",
                kwargs={"pk": self.bug.pk, "attachment_id": self.attachment.pk},
            ),
            f"/api/v1/bugs/{self.bug.pk}/attachments/{self.attachment.pk}/download/",
        )


class AttachmentServiceTests(AttachmentTestCase):
    def test_validate_upload_returns_expected_metadata(self):
        upload = validate_upload(pdf_upload("doc.pdf"))
        self.assertEqual(upload.original_filename, "doc.pdf")
        self.assertEqual(upload.extension, "pdf")
        self.assertEqual(upload.content_type, "application/pdf")
        self.assertEqual(upload.data, PDF_BYTES)
        self.assertEqual(upload.size, len(PDF_BYTES))

    @override_settings(
        BUG_ATTACHMENT_ALLOWED_EXTENSIONS="png,txt",
        BUG_ATTACHMENT_MAX_SIZE_BYTES=2048,
        BUG_ATTACHMENT_MAX_FILES_PER_BUG=4,
    )
    def test_attachment_limits_reads_settings(self):
        self.assertEqual(
            attachment_limits(),
            {
                "allowed_extensions": ["png", "txt"],
                "max_size_bytes": 2048,
                "max_files_per_bug": 4,
            },
        )

    @override_settings(
        BUG_ATTACHMENT_ALLOWED_EXTENSIONS=[".PNG", "bogus", "png"],
    )
    def test_allowed_extensions_normalizes_and_ignores_unsupported(self):
        self.assertEqual(attachment_limits()["allowed_extensions"], ["png"])

    def test_validate_upload_rejects_unsupported_extension(self):
        from rest_framework.exceptions import ValidationError as DRFValidationError

        with self.assertRaises(DRFValidationError):
            validate_upload(SimpleUploadedFile("bad.exe", b"MZ", content_type="application/octet-stream"))

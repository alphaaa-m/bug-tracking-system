from django.test import TestCase, override_settings

from apps.bugs.duplicates import (
    DEFAULT_THRESHOLD,
    WEIGHTS,
    find_duplicate_suggestions,
    score_candidate,
    text_similarity,
    tokenize,
)
from apps.bugs.models import Bug
from apps.bugs.tests.utils import (
    BUGS_URL,
    CHECK_DUPLICATES_URL,
    FAST_HASHERS,
    add_member,
    api_client_for,
    bug_payload,
    make_admin,
    make_bug,
    make_module,
    make_project,
    make_user,
)


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class DuplicateCheckApiTests(TestCase):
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
        self.beta_core = make_module(self.beta, name="Beta Core")

        self.tester = make_user("tester", role="tester")
        add_member(self.alpha, self.tester, added_by=self.admin)
        self.developer = make_user("developer", role="developer")
        add_member(self.alpha, self.developer, added_by=self.admin)
        self.lead = make_user("lead", role="team_lead")
        add_member(self.alpha, self.lead, added_by=self.admin)
        self.manager = make_user("manager", role="manager")
        add_member(self.alpha, self.manager, added_by=self.admin)
        self.outsider = make_user("outsider", role="developer")
        add_member(self.beta, self.outsider, added_by=self.admin)

        self.existing = make_bug(
            project=self.alpha,
            module=self.auth,
            reporter=self.tester,
            title="Login crash when password field is empty",
            description=(
                "Submitting the login form with an empty password crashes the "
                "authentication service with a 500 error."
            ),
            steps_to_reproduce=(
                "1. Open the login page\n2. Leave the password blank\n"
                "3. Click the login button"
            ),
        )
        self.beta_existing = make_bug(
            project=self.beta,
            module=self.beta_core,
            reporter=self.outsider,
            title="Login crash when password field is empty",
            description=(
                "Submitting the login form with an empty password crashes the "
                "authentication service with a 500 error."
            ),
            steps_to_reproduce=(
                "1. Open the login page\n2. Leave the password blank\n"
                "3. Click the login button"
            ),
        )

    def _check(self, client, **overrides):
        payload = {
            "project": self.alpha.pk,
            "module": self.auth.pk,
            "title": "Login crash when the password field is empty",
            "description": (
                "Submitting the login form while the password field is empty "
                "crashes the authentication service with a 500 error."
            ),
            "steps_to_reproduce": (
                "1. Open login page\n2. Leave password blank\n3. Click login"
            ),
        }
        payload.update(overrides)
        return client.post(CHECK_DUPLICATES_URL, payload, format="json")

    def test_similar_bug_is_returned_as_advisory_suggestion(self):
        response = self._check(api_client_for(self.tester))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["advisory"])
        self.assertIn("can still submit", body["message"])
        self.assertEqual(body["count"], 1)
        self.assertEqual(body["suggestions"], body["results"])
        suggestion = body["suggestions"][0]
        self.assertEqual(suggestion["id"], self.existing.pk)
        self.assertEqual(suggestion["bug_id"], self.existing.bug_id)
        self.assertEqual(suggestion["title"], self.existing.title)
        self.assertEqual(suggestion["status"], "new")
        self.assertEqual(suggestion["status_display"], "New")
        self.assertEqual(suggestion["severity"], "high")
        self.assertEqual(suggestion["severity_display"], "High")
        self.assertEqual(suggestion["priority"], "high")
        self.assertEqual(suggestion["module"], self.auth.pk)
        self.assertEqual(suggestion["module_name"], "Auth")
        self.assertGreaterEqual(suggestion["similarity_score"], DEFAULT_THRESHOLD)
        self.assertLessEqual(suggestion["similarity_score"], 1.0)
        breakdown = suggestion["breakdown"]
        self.assertGreater(breakdown["title"], 0.5)
        self.assertGreater(breakdown["description"], 0.5)
        self.assertGreater(breakdown["steps"], 0.5)
        self.assertTrue(breakdown["module_match"])

    def test_other_project_bugs_are_not_suggested(self):
        beta_client = api_client_for(self.outsider)
        response = self._check(
            beta_client,
            project=self.beta.pk,
            module=self.beta_core.pk,
        )
        self.assertEqual(response.status_code, 200)
        suggestions = response.json()["suggestions"]
        self.assertEqual([s["id"] for s in suggestions], [self.beta_existing.pk])
        self.assertNotIn(self.existing.pk, [s["id"] for s in suggestions])

    def test_unrelated_report_returns_no_suggestions(self):
        response = self._check(
            api_client_for(self.tester),
            module=self.billing.pk,
            title="Invoice total formatting is wrong",
            description="Currency symbol is missing on the invoice total row.",
            steps_to_reproduce="Open invoices and view the total.",
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 0)
        self.assertEqual(body["suggestions"], [])

    def test_suggestions_match_visible_project_and_are_scoped(self):
        hidden = Bug.objects.get(pk=self.beta_existing.pk)
        response = self._check(api_client_for(self.tester))
        self.assertNotIn(hidden.bug_id, [s["bug_id"] for s in response.json()["suggestions"]])

        response = self._check(
            api_client_for(self.tester), project=self.beta.pk
        )
        self.assertEqual(response.status_code, 404)

    def test_duplicate_check_requires_reporting_role(self):
        response = self._check(api_client_for(self.manager))
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "permission_denied")

        detail = response.json()["error"]
        self.assertNotIn("suggestions", response.json())

        for user in (self.tester, self.developer, self.lead, self.admin):
            with self.subTest(user=user.username):
                response = self._check(api_client_for(user))
                self.assertEqual(response.status_code, 200)

    def test_duplicate_check_validates_input(self):
        client = api_client_for(self.tester)
        response = self._check(client, title="   ")
        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json()["error"]["details"])

        response = self._check(client, title=None)
        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json()["error"]["details"])

        payload = {"project": self.alpha.pk}
        response = client.post(CHECK_DUPLICATES_URL, payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json()["error"]["details"])

        response = self._check(client, project=999999)
        self.assertEqual(response.status_code, 400)
        self.assertIn("project", response.json()["error"]["details"])

    def test_duplicate_check_module_must_belong_to_project(self):
        response = self._check(api_client_for(self.tester), module=self.beta_core.pk)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            str(response.json()["error"]["details"]["module"][0]),
            "Selected module does not belong to the selected project.",
        )

    def test_module_is_optional_for_duplicate_check(self):
        response = self._check(api_client_for(self.tester), module=None)
        self.assertEqual(response.status_code, 200)
        suggestions = response.json()["suggestions"]
        self.assertGreaterEqual(len(suggestions), 1)
        self.assertFalse(suggestions[0]["breakdown"]["module_match"])

    def test_duplicate_check_is_deterministic(self):
        client = api_client_for(self.tester)
        first = self._check(client).json()
        second = self._check(client).json()
        self.assertEqual(first, second)

    def test_duplicate_check_never_creates_or_rejects_bugs(self):
        client = api_client_for(self.tester)
        before = Bug.objects.count()
        check = self._check(client)
        self.assertEqual(check.status_code, 200)
        self.assertGreaterEqual(check.json()["count"], 1)
        self.assertEqual(Bug.objects.count(), before)

        # Suggestions are advisory: the user can still submit the report.
        payload = bug_payload(
            self.alpha,
            self.auth,
            title="Login crash when the password field is empty",
            description="Submitting the login form with an empty password crashes the authentication service with a 500 error.",
            steps_to_reproduce="1. Open the login page\n2. Leave the password blank\n3. Click the login button",
        )
        created = client.post(BUGS_URL, payload, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(Bug.objects.count(), before + 1)
        self.assertEqual(created.json()["bug"]["status"], "new")

    def test_results_are_sorted_by_similarity_then_bug_id_and_limited(self):
        closely_related = [
            make_bug(
                project=self.alpha,
                module=self.auth,
                reporter=self.tester,
                title="Login crash when password field is empty",
                description="Submitting the login form with an empty password crashes the authentication service.",
                steps_to_reproduce="1. Open the login page\n2. Leave the password blank\n3. Click login",
            )
            for _ in range(6)
        ]
        self.assertTrue(closely_related)
        response = self._check(api_client_for(self.tester))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 5)
        self.assertEqual(len(body["suggestions"]), 5)
        suggestions = body["suggestions"]
        scores = [item["similarity_score"] for item in suggestions]
        self.assertEqual(scores, sorted(scores, reverse=True))
        # Stably ordered by bug_id for equal scores.
        for first, second in zip(suggestions, suggestions[1:]):
            if first["similarity_score"] == second["similarity_score"]:
                self.assertLess(first["bug_id"], second["bug_id"])
        near_ids = {bug.bug_id for bug in closely_related}
        self.assertTrue(
            {item["bug_id"] for item in suggestions}.issubset(
                near_ids | {self.existing.bug_id}
            )
        )

    def test_suggestion_exposes_current_status_and_severity(self):
        self.existing.status = "closed"
        self.existing.severity = "critical"
        self.existing.save(update_fields=["status", "severity"])
        response = self._check(api_client_for(self.admin))
        suggestion = next(
            item
            for item in response.json()["suggestions"]
            if item["id"] == self.existing.pk
        )
        self.assertEqual(suggestion["status"], "closed")
        self.assertEqual(suggestion["status_display"], "Closed")
        self.assertEqual(suggestion["severity"], "critical")
        self.assertEqual(suggestion["severity_display"], "Critical")

    def test_anonymous_cannot_check_duplicates(self):
        from rest_framework.test import APIClient

        response = APIClient().post(
            CHECK_DUPLICATES_URL,
            {"project": self.alpha.pk, "title": "Login crash"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "not_authenticated")


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class DuplicateScoringUnitTests(TestCase):
    def setUp(self):
        self.admin = make_admin("admin")
        self.project = make_project(
            name="Alpha", project_key="ALPHA", created_by=self.admin
        )
        self.module = make_module(self.project, name="Auth")
        self.other_module = make_module(self.project, name="Billing")
        self.reporter = make_user("reporter", role="tester")
        add_member(self.project, self.reporter, added_by=self.admin)
        self.candidate = make_bug(
            project=self.project,
            module=self.module,
            reporter=self.reporter,
            title="Save button freezes the editor",
            description="Clicking save freezes the editor for ten seconds.",
            steps_to_reproduce="Open editor, type text, click save.",
        )

    def test_tokenize_removes_stopwords_and_punctuation(self):
        self.assertEqual(
            tokenize("The login form is BROKEN, and it fails!"),
            ["login", "form", "broken", "fails"],
        )
        self.assertEqual(tokenize(""), [])
        self.assertEqual(tokenize("a an is"), ["a", "an", "is"])

    def test_text_similarity_is_symmetric_and_bounded(self):
        a = "Save button freezes the editor"
        b = "The editor freezes when clicking save"
        self.assertEqual(text_similarity(a, b), text_similarity(b, a))
        self.assertGreaterEqual(text_similarity(a, b), 0.0)
        self.assertLessEqual(text_similarity(a, b), 1.0)
        self.assertEqual(text_similarity(a, a), 1.0)
        self.assertEqual(text_similarity("", a), 0.0)

    def test_identical_text_scores_one(self):
        score = score_candidate(
            self.candidate,
            title=self.candidate.title,
            description=self.candidate.description,
            steps_to_reproduce=self.candidate.steps_to_reproduce,
            module_id=self.module.pk,
        )
        self.assertAlmostEqual(score.similarity_score, 1.0, places=6)
        self.assertTrue(score.module_match)

    def test_module_match_contributes_configured_weight(self):
        with_module = score_candidate(
            self.candidate,
            title="unrelated words here",
            description="nothing similar at all",
            steps_to_reproduce="different steps entirely",
            module_id=self.module.pk,
        )
        without_module = score_candidate(
            self.candidate,
            title="unrelated words here",
            description="nothing similar at all",
            steps_to_reproduce="different steps entirely",
            module_id=self.other_module.pk,
        )
        self.assertAlmostEqual(
            with_module.similarity_score - without_module.similarity_score,
            WEIGHTS["module"],
            places=6,
        )
        self.assertFalse(without_module.module_match)

    def test_weights_sum_to_one(self):
        self.assertAlmostEqual(sum(WEIGHTS.values()), 1.0, places=6)

    def test_find_duplicate_suggestions_respects_threshold(self):
        none = find_duplicate_suggestions(
            project=self.project,
            module=self.module,
            title="Completely unrelated billing issue",
            description="The invoice currency symbol is missing.",
            steps_to_reproduce="Open invoice page.",
            threshold=0.9,
        )
        self.assertEqual(none, [])

        results = find_duplicate_suggestions(
            project=self.project,
            module=self.module,
            title="Save button freezes the editor",
            description="Clicking save freezes the editor.",
            steps_to_reproduce="Open editor, click save.",
            threshold=0.4,
        )
        self.assertEqual([item.bug.pk for item in results], [self.candidate.pk])

    def test_to_dict_rounds_scores(self):
        result = find_duplicate_suggestions(
            project=self.project,
            module=self.module,
            title="Save button freezes editor",
            description="Clicking save freezes the editor for ten seconds.",
            steps_to_reproduce="Open editor, type text, click save.",
        )[0]
        payload = result.to_dict()
        self.assertEqual(payload["similarity_score"], round(result.similarity_score, 4))
        self.assertEqual(payload["breakdown"]["title"], round(result.title_similarity, 4))
        self.assertEqual(payload["breakdown"]["description"], round(result.description_similarity, 4))
        self.assertEqual(payload["breakdown"]["steps"], round(result.steps_similarity, 4))
        self.assertEqual(payload["breakdown"]["module_match"], True)

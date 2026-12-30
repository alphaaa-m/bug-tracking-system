"""Deterministic, advisory duplicate-bug suggestions (Phase 4).

The implementation uses only Python's standard library (token Jaccard overlap
plus ``difflib`` sequence similarity) so it is deterministic, fast, testable,
and requires no external AI services. Suggestions are purely advisory: callers
must never reject a bug report because suggestions were found.
"""

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

from .models import Bug

TOKEN_PATTERN = re.compile(r"[a-z0-9]+")
STOP_WORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "but",
        "by",
        "for",
        "from",
        "has",
        "have",
        "in",
        "into",
        "is",
        "it",
        "its",
        "of",
        "on",
        "or",
        "that",
        "the",
        "their",
        "then",
        "there",
        "these",
        "this",
        "to",
        "was",
        "were",
        "when",
        "with",
    }
)

DEFAULT_THRESHOLD = 0.40
DEFAULT_LIMIT = 5
MAX_CANDIDATES = 500

WEIGHTS = {
    "title": 0.45,
    "description": 0.25,
    "steps": 0.20,
    "module": 0.10,
}


def tokenize(text: str) -> list[str]:
    tokens = TOKEN_PATTERN.findall((text or "").lower())
    filtered = [token for token in tokens if token not in STOP_WORDS and len(token) > 1]
    return filtered or tokens


def text_similarity(left: str, right: str) -> float:
    """Return a deterministic similarity score between 0.0 and 1.0."""

    left_tokens = tokenize(left)
    right_tokens = tokenize(right)
    if not left_tokens or not right_tokens:
        return 0.0

    left_set = set(left_tokens)
    right_set = set(right_tokens)
    intersection = len(left_set & right_set)
    union = len(left_set | right_set)
    jaccard = intersection / union if union else 0.0
    sequence = SequenceMatcher(
        None, " ".join(left_tokens), " ".join(right_tokens)
    ).ratio()
    return (0.5 * jaccard) + (0.5 * sequence)


@dataclass(frozen=True)
class DuplicateSuggestion:
    bug: Bug
    similarity_score: float
    title_similarity: float
    description_similarity: float
    steps_similarity: float
    module_match: bool

    def to_dict(self) -> dict:
        bug = self.bug
        return {
            "id": bug.pk,
            "bug_id": bug.bug_id,
            "title": bug.title,
            "status": bug.status,
            "status_display": bug.get_status_display(),
            "severity": bug.severity,
            "severity_display": bug.get_severity_display(),
            "priority": bug.priority,
            "priority_display": bug.get_priority_display(),
            "module": bug.module_id,
            "module_name": bug.module.name if bug.module_id else None,
            "similarity_score": round(self.similarity_score, 4),
            "breakdown": {
                "title": round(self.title_similarity, 4),
                "description": round(self.description_similarity, 4),
                "steps": round(self.steps_similarity, 4),
                "module_match": self.module_match,
            },
        }


def score_candidate(
    candidate: Bug,
    *,
    title: str,
    description: str,
    steps_to_reproduce: str,
    module_id,
) -> DuplicateSuggestion:
    title_similarity = text_similarity(title, candidate.title)
    description_similarity = text_similarity(description, candidate.description)
    steps_similarity = text_similarity(steps_to_reproduce, candidate.steps_to_reproduce)
    module_match = bool(module_id is not None and candidate.module_id == module_id)

    score = (
        WEIGHTS["title"] * title_similarity
        + WEIGHTS["description"] * description_similarity
        + WEIGHTS["steps"] * steps_similarity
        + WEIGHTS["module"] * (1.0 if module_match else 0.0)
    )
    return DuplicateSuggestion(
        bug=candidate,
        similarity_score=score,
        title_similarity=title_similarity,
        description_similarity=description_similarity,
        steps_similarity=steps_similarity,
        module_match=module_match,
    )


def find_duplicate_suggestions(
    *,
    project,
    module=None,
    title: str,
    description: str = "",
    steps_to_reproduce: str = "",
    threshold: float = DEFAULT_THRESHOLD,
    limit: int = DEFAULT_LIMIT,
) -> list[DuplicateSuggestion]:
    """Return likely duplicate bugs from the same project, best match first."""

    candidates = (
        Bug.objects.filter(project_id=project.pk)
        .select_related("module")
        .order_by("-created_at", "-id")[:MAX_CANDIDATES]
    )

    module_id = module.pk if module is not None else None
    suggestions = [
        scored
        for candidate in candidates
        if (
            scored := score_candidate(
                candidate,
                title=title,
                description=description,
                steps_to_reproduce=steps_to_reproduce,
                module_id=module_id,
            )
        ).similarity_score
        >= threshold
    ]
    suggestions.sort(key=lambda item: (-item.similarity_score, item.bug.bug_id))
    return suggestions[:limit]

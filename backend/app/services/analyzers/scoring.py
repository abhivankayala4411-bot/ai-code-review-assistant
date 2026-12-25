from __future__ import annotations

from typing import Any


GRADE_THRESHOLDS = (
    (90, "A"),
    (80, "B"),
    (70, "C"),
    (60, "D"),
)


def score_grade(score: int) -> str:
    for threshold, grade in GRADE_THRESHOLDS:
        if score >= threshold:
            return grade
    return "F"


def complexity_grade(complexity: int) -> str:
    if complexity <= 5:
        return "A"
    if complexity <= 10:
        return "B"
    if complexity <= 20:
        return "C"
    if complexity <= 30:
        return "D"
    if complexity <= 40:
        return "E"
    return "F"


_COMPLEXITY_PENALTIES = {"A": 0, "B": 2, "C": 8, "D": 15, "E": 25, "F": 40}
_BANDIT_PENALTIES = {"HIGH": 25, "MEDIUM": 10, "LOW": 3}


def compute_scores(
    *,
    pylint_score: float,
    bandit_issues: list[dict[str, Any]],
    maintainability_index: float,
    complexity_blocks: list[dict[str, Any]],
    syntax_error: str | None = None,
) -> dict[str, Any]:
    """Deterministic 0-100 scores. The AI reviewer never changes these numbers."""
    if syntax_error:
        return {
            "overall_score": 0,
            "quality_score": 0,
            "security_score": 0,
            "maintainability_score": 0,
            "complexity_score": 0,
            "grade": "F",
        }

    quality_score = int(round(max(0.0, min(10.0, float(pylint_score))) * 10))

    security_penalty = sum(
        _BANDIT_PENALTIES.get(str(issue.get("severity") or "").upper(), 3)
        for issue in bandit_issues
    )
    security_score = max(0, min(100, 100 - security_penalty))
    maintainability_score = max(0, min(100, int(round(maintainability_index))))

    complexity_penalty = 0
    for block in complexity_blocks or []:
        if block.get("kind") == "Class":
            continue
        grade = complexity_grade(int(block.get("complexity") or 1))
        complexity_penalty += _COMPLEXITY_PENALTIES[grade]
    complexity_score = max(0, min(100, 100 - complexity_penalty))

    overall_score = int(
        round(
            quality_score * 0.35
            + security_score * 0.30
            + maintainability_score * 0.20
            + complexity_score * 0.15
        )
    )
    return {
        "overall_score": overall_score,
        "quality_score": quality_score,
        "security_score": security_score,
        "maintainability_score": maintainability_score,
        "complexity_score": complexity_score,
        "grade": score_grade(overall_score),
    }

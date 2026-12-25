from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.services.analyzers.scoring import complexity_grade, compute_scores

WORKER_PATH = Path(__file__).with_name("worker.py")
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
MAX_PYLINT_FINDINGS = 200

_MAINTAINABILITY_WARNINGS = {
    "unused-import",
    "unused-variable",
    "unused-argument",
    "unused-wildcard-import",
    "wildcard-import",
    "redefined-outer-name",
    "redefined-builtin",
    "too-many-arguments",
    "too-many-locals",
    "too-many-branches",
    "too-many-statements",
    "too-many-public-methods",
    "too-few-public-methods",
    "duplicate-code",
}


def _empty_result(message: str, source: str) -> dict[str, Any]:
    return {
        "metrics": {
            "loc": len(source.splitlines()),
            "sloc": len(source.splitlines()),
            "logical_lines": 0,
            "comments": 0,
            "blank": 0,
            "functions": 0,
            "classes": 0,
            "avg_function_length": 0,
            "max_complexity": 0,
            "avg_complexity": 0,
            "maintainability_index": 0,
            "complexity_grades": {},
            "syntax_error": None,
        },
        "static_findings": [],
        "scores": {
            "overall_score": 0,
            "quality_score": 0,
            "security_score": 0,
            "maintainability_score": 0,
            "complexity_score": 0,
            "grade": "F",
        },
        "syntax_error": None,
        "warnings": [message],
    }


def _map_pylint(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for message in messages:
        msg_type = str(message.get("type") or "info")
        symbol = str(message.get("symbol") or "pylint-message")
        if msg_type in {"fatal", "error"}:
            severity, category = "high", "bug"
        elif msg_type == "warning":
            severity = "medium"
            category = (
                "maintainability"
                if symbol in _MAINTAINABILITY_WARNINGS
                else "bug"
            )
        elif msg_type == "refactor":
            severity, category = "low", "maintainability"
        elif msg_type == "convention":
            severity, category = "info", "style"
        else:
            severity, category = "info", "style"

        line = message.get("line")
        column = message.get("column")
        findings.append(
            {
                "source": "pylint",
                "rule_id": message.get("message-id"),
                "title": symbol.replace("-", " ").replace("_", " ").title(),
                "message": str(message.get("message") or ""),
                "severity": severity,
                "category": category,
                "line": int(line) if isinstance(line, int) and line > 0 else None,
                "column": int(column) if isinstance(column, int) and column >= 0 else None,
                "symbol": symbol,
            }
        )
    return findings


def _map_bandit(issues: list[dict[str, Any]]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for issue in issues:
        severity = str(issue.get("severity") or "MEDIUM").lower()
        if severity not in {"high", "medium", "low"}:
            severity = "medium"
        test_name = str(issue.get("test_name") or "security issue")
        line = issue.get("line_number")
        findings.append(
            {
                "source": "bandit",
                "rule_id": issue.get("test_id"),
                "title": test_name.replace("_", " ").title(),
                "message": str(issue.get("text") or ""),
                "severity": severity,
                "category": "security",
                "line": int(line) if isinstance(line, int) and line > 0 else None,
                "column": int(issue["column"]) if isinstance(issue.get("column"), int) else None,
                "symbol": test_name,
            }
        )
    return findings


def _radon_complexity_findings(blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for block in blocks:
        if block.get("kind") == "Class":
            continue
        complexity = int(block.get("complexity") or 1)
        if complexity <= 10:
            continue
        grade = complexity_grade(complexity)
        findings.append(
            {
                "source": "radon",
                "rule_id": f"RADON-{grade}",
                "title": f"High complexity in {block.get('name') or 'function'}",
                "message": (
                    f"Cyclomatic complexity is {complexity} (grade {grade}). "
                    "Consider splitting this function into smaller, focused functions."
                ),
                "severity": "high" if complexity >= 21 else "medium",
                "category": "complexity",
                "line": int(block["lineno"]) if block.get("lineno") else None,
                "column": None,
                "symbol": block.get("name"),
            }
        )
    return findings


def _invoke_worker(source: str) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="acr-analysis-") as tmp:
        file_path = Path(tmp) / "submission.py"
        file_path.write_text(source, encoding="utf-8", newline="\n")
        completed = subprocess.run(
            [sys.executable, str(WORKER_PATH), str(file_path)],
            cwd=tmp,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=settings.STATIC_TIMEOUT_SECONDS,
            check=False,
        )
    raw = (completed.stdout or "").strip()
    start, end = raw.find("{"), raw.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise RuntimeError(
            f"Analyzer worker produced no JSON (exit {completed.returncode}). "
            f"{(completed.stderr or '')[:300]}"
        )
    return json.loads(raw[start : end + 1])


def analyze_code(source: str) -> dict[str, Any]:
    """Run Pylint, Bandit, Radon and AST metrics over normalized Python source."""
    try:
        payload = _invoke_worker(source)
    except subprocess.TimeoutExpired:
        return _empty_result(
            f"Static analysis timed out after {settings.STATIC_TIMEOUT_SECONDS}s.", source
        )
    except Exception as exc:  # noqa: BLE001
        return _empty_result(f"Static analysis could not run: {exc}", source)

    if payload.get("fatal_error"):
        return _empty_result(f"Static analysis failed: {payload['fatal_error']}", source)

    warnings: list[str] = []
    syntax_error = payload.get("syntax_error")

    pylint_data = payload.get("pylint") or {}
    if not pylint_data.get("ok"):
        warnings.append(f"Pylint failed: {pylint_data.get('error', 'unknown error')}")
        pylint_messages: list[dict[str, Any]] = []
        pylint_score = 0.0
    else:
        pylint_messages = pylint_data.get("messages") or []
        pylint_score = float(pylint_data.get("score") or 0.0)

    bandit_data = payload.get("bandit") or {}
    if not bandit_data.get("ok"):
        warnings.append(f"Bandit failed: {bandit_data.get('error', 'unknown error')}")
        bandit_issues: list[dict[str, Any]] = []
    else:
        bandit_issues = bandit_data.get("issues") or []

    radon_data = payload.get("radon") or {}
    if not radon_data.get("ok"):
        warnings.append(f"Radon failed: {radon_data.get('error', 'unknown error')}")
        radon_blocks: list[dict[str, Any]] = []
        raw_metrics: dict[str, Any] = {}
        maintainability_index = 0.0
    else:
        radon_blocks = radon_data.get("blocks") or []
        raw_metrics = radon_data.get("raw") or {}
        maintainability_index = float(radon_data.get("maintainability_index") or 0.0)

    ast_data = payload.get("ast") or {}
    if not ast_data.get("ok") and not syntax_error:
        warnings.append(f"AST metrics failed: {ast_data.get('error', 'unknown error')}")

    function_blocks = [b for b in radon_blocks if b.get("kind") != "Class"]
    complexities = [int(b.get("complexity") or 1) for b in function_blocks]
    grades: dict[str, int] = {}
    for complexity in complexities:
        grade = complexity_grade(complexity)
        grades[grade] = grades.get(grade, 0) + 1

    metrics = {
        "loc": int(raw_metrics.get("loc", len(source.splitlines()))),
        "sloc": int(raw_metrics.get("sloc", len(source.splitlines()))),
        "logical_lines": int(raw_metrics.get("lloc", 0)),
        "comments": int(raw_metrics.get("comments", 0)),
        "blank": int(raw_metrics.get("blank", 0)),
        "functions": int(ast_data.get("functions", 0)) if ast_data.get("ok") else 0,
        "classes": int(ast_data.get("classes", 0)) if ast_data.get("ok") else 0,
        "avg_function_length": float(ast_data.get("avg_function_length", 0))
        if ast_data.get("ok")
        else 0,
        "max_complexity": max(complexities, default=0),
        "avg_complexity": round(sum(complexities) / len(complexities), 1)
        if complexities
        else 0,
        "maintainability_index": round(maintainability_index, 1),
        "complexity_grades": grades,
        "syntax_error": syntax_error,
    }

    scores = compute_scores(
        pylint_score=pylint_score,
        bandit_issues=bandit_issues,
        maintainability_index=maintainability_index,
        complexity_blocks=radon_blocks,
        syntax_error=syntax_error,
    )

    static_findings = _map_pylint(pylint_messages)
    if len(static_findings) > MAX_PYLINT_FINDINGS:
        static_findings = static_findings[:MAX_PYLINT_FINDINGS]
        warnings.append(
            f"Pylint reported more than {MAX_PYLINT_FINDINGS} findings; the list was truncated."
        )
    static_findings.extend(_map_bandit(bandit_issues))
    static_findings.extend(_radon_complexity_findings(radon_blocks))
    static_findings.sort(
        key=lambda f: (
            SEVERITY_ORDER.get(f["severity"], 9),
            f["line"] if f["line"] is not None else 10**9,
        )
    )

    return {
        "metrics": metrics,
        "static_findings": static_findings,
        "scores": scores,
        "syntax_error": syntax_error,
        "warnings": warnings,
    }

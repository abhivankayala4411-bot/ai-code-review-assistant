"""Isolated static-analysis worker.

Run as a subprocess so third-party analyzers can never interfere with the API
process and so submitted code is only ever parsed, never executed.
"""

from __future__ import annotations

import ast
import contextlib
import io
import json
import sys
from typing import Any


def _run_pylint(path: str) -> dict[str, Any]:
    from pylint.lint import Run
    from pylint.reporters import JSONReporter

    output = io.StringIO()
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        run = Run(
            [path, "--reports=n", "--score=n", "--persistent=n"],
            reporter=JSONReporter(output),
            exit=False,
        )
    raw = output.getvalue().strip()
    messages: list[dict[str, Any]] = []
    if raw:
        start, end = raw.find("["), raw.rfind("]")
        if start != -1 and end != -1:
            messages = json.loads(raw[start : end + 1])
    score = float(getattr(run.linter.stats, "global_note", 0.0) or 0.0)
    return {"ok": True, "score": score, "messages": messages}


def _run_bandit(path: str) -> dict[str, Any]:
    from bandit.core import config as bandit_config
    from bandit.core import manager as bandit_manager

    manager = bandit_manager.BanditManager(bandit_config.BanditConfig(), "json")
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        manager.discover_files([path], True)
        manager.run_tests()
    issues = []
    for issue in manager.get_issue_list():
        data = issue.as_dict()
        issues.append(
            {
                "test_id": data.get("test_id"),
                "test_name": data.get("test_name"),
                "severity": data.get("issue_severity"),
                "confidence": data.get("issue_confidence"),
                "text": data.get("issue_text"),
                "line_number": data.get("line_number"),
                "column": data.get("col_offset"),
                "cwe": (data.get("issue_cwe") or {}).get("id"),
            }
        )
    return {"ok": True, "issues": issues}


def _run_radon(source: str) -> dict[str, Any]:
    from radon.complexity import cc_visit
    from radon.metrics import mi_visit
    from radon.raw import analyze

    blocks = []
    for block in cc_visit(source):
        blocks.append(
            {
                "name": getattr(block, "fullname", None) or block.name,
                "kind": type(block).__name__,
                "complexity": int(block.complexity),
                "lineno": int(block.lineno),
                "endline": int(getattr(block, "endline", block.lineno) or block.lineno),
            }
        )
    raw = analyze(source)
    return {
        "ok": True,
        "blocks": blocks,
        "maintainability_index": float(mi_visit(source, True)),
        "raw": {
            "loc": int(raw.loc),
            "lloc": int(raw.lloc),
            "sloc": int(raw.sloc),
            "comments": int(getattr(raw, "comments", 0)),
            "multi": int(getattr(raw, "multi", 0)),
            "blank": int(raw.blank),
        },
    }


def _run_ast(source: str) -> dict[str, Any]:
    tree = ast.parse(source)
    functions = []
    classes = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            end = getattr(node, "end_lineno", None) or node.lineno
            functions.append(
                {
                    "name": node.name,
                    "line": node.lineno,
                    "length": end - node.lineno + 1,
                    "has_docstring": ast.get_docstring(node) is not None,
                }
            )
        elif isinstance(node, ast.ClassDef):
            classes.append(
                {
                    "name": node.name,
                    "line": node.lineno,
                    "has_docstring": ast.get_docstring(node) is not None,
                }
            )
    lengths = [fn["length"] for fn in functions]
    return {
        "ok": True,
        "functions": len(functions),
        "classes": len(classes),
        "avg_function_length": round(sum(lengths) / len(lengths), 1) if lengths else 0,
        "function_details": functions,
        "class_details": classes,
    }


def run(path: str) -> dict[str, Any]:
    source = open(path, "r", encoding="utf-8").read()
    result: dict[str, Any] = {}

    try:
        ast.parse(source)
        syntax_error = None
    except SyntaxError as exc:
        syntax_error = f"{exc.msg} (line {exc.lineno})"
    result["syntax_error"] = syntax_error

    for key, runner in (
        ("pylint", lambda: _run_pylint(path)),
        ("bandit", lambda: _run_bandit(path)),
        ("radon", lambda: _run_radon(source)),
        ("ast", lambda: _run_ast(source)),
    ):
        try:
            result[key] = runner()
        except Exception as exc:  # noqa: BLE001 - report tool failures in the payload
            result[key] = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}

    return result


def main() -> None:
    real_stdout = sys.stdout
    try:
        payload = run(sys.argv[1])
    except Exception as exc:  # noqa: BLE001
        payload = {"fatal_error": f"{type(exc).__name__}: {exc}"}
    real_stdout.write(json.dumps(payload, ensure_ascii=False))
    real_stdout.flush()


if __name__ == "__main__":
    main()

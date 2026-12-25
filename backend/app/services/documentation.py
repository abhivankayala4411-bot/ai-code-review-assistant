from __future__ import annotations

import ast
from typing import Any


def _signature(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
    args = ast.unparse(node.args) if node.args else ""
    returns = f" -> {ast.unparse(node.returns)}" if node.returns is not None else ""
    return f"{prefix} {node.name}({args}){returns}"


def _summary_for(docstring: str | None, kind: str, name: str) -> str:
    if docstring:
        first_paragraph = docstring.strip().split("\n\n", 1)[0].strip()
        first_line = first_paragraph.splitlines()[0].strip()
        if first_line:
            return first_line
    readable = name.replace("_", " ").strip() or name
    return f"Inferred {kind}: {readable}."


def _describe_function(node: ast.FunctionDef | ast.AsyncFunctionDef) -> dict[str, Any]:
    doc = ast.get_docstring(node)
    end = getattr(node, "end_lineno", None) or node.lineno
    return {
        "name": node.name,
        "signature": _signature(node),
        "line": node.lineno,
        "end_line": end,
        "docstring": doc,
        "summary": _summary_for(doc, "function", node.name),
        "is_async": isinstance(node, ast.AsyncFunctionDef),
    }


def _describe_class(node: ast.ClassDef) -> dict[str, Any]:
    doc = ast.get_docstring(node)
    methods = [
        _describe_function(item)
        for item in node.body
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    return {
        "name": node.name,
        "line": node.lineno,
        "bases": [ast.unparse(base) for base in node.bases],
        "docstring": doc,
        "summary": _summary_for(doc, "class", node.name),
        "methods": methods,
    }


def _build_readme(module_name: str, module_doc: str | None, functions: list[dict], classes: list[dict]) -> str:
    lines = [f"# `{module_name}`", ""]
    if module_doc:
        lines.append(module_doc.strip())
    else:
        lines.append(
            f"Module `{module_name}` contains {len(functions)} top-level function(s) "
            f"and {len(classes)} class(es)."
        )
    lines.append("")

    if classes:
        lines.extend(["## Classes", ""])
        for cls in classes:
            bases = f"({', '.join(cls['bases'])})" if cls["bases"] else ""
            lines.append(f"### `{cls['name']}{bases}`")
            lines.append("")
            lines.append(cls["summary"])
            lines.append("")
            for method in cls["methods"]:
                lines.append(f"- `{method['signature']}` (line {method['line']}) — {method['summary']}")
            lines.append("")

    if functions:
        lines.extend(["## Functions", ""])
        for fn in functions:
            lines.append(f"### `{fn['name']}`")
            lines.append("")
            lines.append(f"```python\n{fn['signature']}\n```")
            lines.append("")
            lines.append(fn["summary"])
            lines.append("")
    if not functions and not classes:
        lines.append("No top-level functions or classes were found.")
        lines.append("")
    return "\n".join(lines).strip() + "\n"


def generate_documentation(code: str, module_name: str = "submission") -> dict[str, Any]:
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        error = f"Line {exc.lineno}: {exc.msg}"
        return {
            "available": False,
            "error": error,
            "module": {"name": module_name, "docstring": None, "summary": "Documentation unavailable."},
            "classes": [],
            "functions": [],
            "readme": f"# `{module_name}`\n\nDocumentation could not be generated: {error}\n",
        }

    module_doc = ast.get_docstring(tree)
    functions = [
        _describe_function(item)
        for item in tree.body
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    classes = [
        _describe_class(item) for item in tree.body if isinstance(item, ast.ClassDef)
    ]
    return {
        "available": True,
        "error": None,
        "module": {
            "name": module_name,
            "docstring": module_doc,
            "summary": module_doc.strip() if module_doc else f"Module `{module_name}`.",
        },
        "classes": classes,
        "functions": functions,
        "readme": _build_readme(module_name, module_doc, functions, classes),
    }

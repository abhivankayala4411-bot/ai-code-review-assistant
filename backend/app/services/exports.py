from __future__ import annotations

import html
import io
import re
from datetime import timezone
from xml.sax.saxutils import escape as xml_escape

import markdown as md
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.services.analyzers.scoring import score_grade


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------


def _etext(value: object) -> str:
    """Escape dynamic text for safe use inside generated Markdown/HTML prose."""
    return html.escape(str(value if value is not None else ""), quote=False)


def _cell(value: object) -> str:
    text = _etext(value).replace("|", "\\|")
    return re.sub(r"\s+", " ", text).strip()


def _format_date(value) -> str:
    if value is None:
        return "Unknown"
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc)
    return value.strftime("%Y-%m-%d %H:%M UTC")


def _fence(code: str) -> str:
    longest = max((len(m.group(0)) for m in re.finditer(r"`+", code)), default=0)
    return "`" * max(3, longest + 1)


def _md_code_block(code: str, language: str = "python") -> str:
    fence = _fence(code)
    return f"{fence}{language}\n{code}\n{fence}"


def _safe_filename(value: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9._-]+", "-", value).strip("-._")
    return slug[:60] or "review"


def export_filename(review, extension: str) -> str:
    return f"code-review-{_safe_filename(review.file_name.rsplit('.', 1)[0])}-{str(review.id)[:8]}.{extension}"


def _line_label(start, end) -> str:
    if start is None:
        return "General"
    if end is not None and end != start:
        return f"Lines {start}-{end}"
    return f"Line {start}"


def _all_findings(review) -> list[dict]:
    static = list(review.static_findings or [])
    ai = list(review.ai_findings or [])
    return static, ai


# ---------------------------------------------------------------------------
# Markdown
# ---------------------------------------------------------------------------


def build_markdown(review) -> str:
    metrics = review.metrics or {}
    static, ai = _all_findings(review)
    docs = review.documentation or {}
    project_name = review.project.name if review.project else "Untitled project"

    lines: list[str] = [
        "# Code Review Report",
        "",
        f"**Project:** {_etext(project_name)}  ",
        f"**File:** `{_etext(review.file_name)}`  ",
        f"**Reviewed:** {_format_date(review.created_at)}  ",
        f"**Overall score:** {review.overall_score}/100 (Grade {score_grade(review.overall_score)})",
        "",
    ]

    lines += [
        "## Score breakdown",
        "",
        "| Area | Score |",
        "| --- | ---: |",
        f"| Code quality (Pylint) | {review.quality_score}/100 |",
        f"| Security (Bandit) | {review.security_score}/100 |",
        f"| Maintainability (Radon) | {review.maintainability_score}/100 |",
        f"| Complexity | {review.complexity_score}/100 |",
        f"| **Overall** | **{review.overall_score}/100** |",
        "",
    ]

    lines += ["## AI summary", ""]
    if review.ai_summary:
        if review.ai_status == "mock":
            lines.append("_Demo reviewer: generated locally without an external AI provider._")
            lines.append("")
        lines.append(_etext(review.ai_summary))
        lines.append("")
    elif review.ai_error:
        lines.append(f"AI review was unavailable: {_etext(review.ai_error)}")
        lines.append("")
    else:
        lines.append("No AI summary is available for this review.")
        lines.append("")

    lines += [
        "## Code metrics",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Lines of code | {metrics.get('loc', 0)} |",
        f"| Source lines | {metrics.get('sloc', 0)} |",
        f"| Logical lines | {metrics.get('logical_lines', 0)} |",
        f"| Comments | {metrics.get('comments', 0)} |",
        f"| Functions | {metrics.get('functions', 0)} |",
        f"| Classes | {metrics.get('classes', 0)} |",
        f"| Average function length | {metrics.get('avg_function_length', 0)} lines |",
        f"| Maximum cyclomatic complexity | {metrics.get('max_complexity', 0)} |",
        f"| Maintainability index | {metrics.get('maintainability_index', 0)} |",
        "",
    ]
    if metrics.get("syntax_error"):
        lines += [f"> **Syntax error:** {_etext(metrics['syntax_error'])}", ""]

    lines += [f"## Static analysis findings ({len(static)})", ""]
    if static:
        lines += [
            "| Severity | Source | Rule | Line | Finding |",
            "| --- | --- | --- | --- | --- |",
        ]
        for f in static:
            lines.append(
                "| {severity} | {source} | {rule} | {line} | **{title}** — {message} |".format(
                    severity=_cell(f.get("severity", "")).upper(),
                    source=_cell(f.get("source", "")),
                    rule=_cell(f.get("rule_id") or "—"),
                    line=_cell(f.get("line") if f.get("line") is not None else "—"),
                    title=_cell(f.get("title", "")),
                    message=_cell(f.get("message", "")),
                )
            )
        lines.append("")
    else:
        lines += ["No static-analysis findings were reported.", ""]

    lines += [f"## AI review findings ({len(ai)})", ""]
    if ai:
        for index, f in enumerate(ai, start=1):
            lines.append(
                f"### {index}. {_etext(f.get('title', 'Finding'))} "
                f"({_etext(str(f.get('severity', '')).upper())} · {_etext(f.get('category', ''))})"
            )
            lines.append("")
            lines.append(f"**Location:** {_line_label(f.get('line_start'), f.get('line_end'))}  ")
            lines.append(f"**Confidence:** {_etext(f.get('confidence', 'medium'))}")
            lines.append("")
            lines.append(f"**Why it matters:** {_etext(f.get('explanation', ''))}")
            lines.append("")
            lines.append(f"**Suggested fix:** {_etext(f.get('suggestion', ''))}")
            lines.append("")
    else:
        lines += ["No additional AI findings were reported.", ""]

    lines += ["## Generated documentation", ""]
    if not docs or not docs.get("available", True):
        reason = (docs or {}).get("error") or "Documentation was not generated."
        lines += [f"Documentation unavailable: {_etext(reason)}", ""]
    else:
        module = docs.get("module") or {}
        lines += [f"**Module `{_etext(module.get('name', 'submission'))}`**", ""]
        if module.get("docstring"):
            lines += [_etext(module["docstring"]), ""]
        for cls in docs.get("classes") or []:
            bases = f"({', '.join(cls.get('bases') or [])})" if cls.get("bases") else ""
            lines += [f"### Class `{_etext(cls.get('name', ''))}{_etext(bases)}`", ""]
            lines += [_etext(cls.get("docstring") or cls.get("summary") or ""), ""]
            for method in cls.get("methods") or []:
                lines.append(
                    f"- `{_etext(method.get('name', ''))}` (line {method.get('line')}): "
                    f"{_etext(method.get('summary', ''))}"
                )
            lines.append("")
        for fn in docs.get("functions") or []:
            lines += [f"### Function `{_etext(fn.get('name', ''))}`", ""]
            lines += [_md_code_block(str(fn.get("signature", "")), "python"), ""]
            lines += [_etext(fn.get("docstring") or fn.get("summary") or ""), ""]
        if not (docs.get("functions") or docs.get("classes")):
            lines += ["No top-level functions or classes were found.", ""]

    if review.analysis_warnings:
        lines += ["## Analysis warnings", ""]
        lines += [f"- {_etext(warning)}" for warning in review.analysis_warnings]
        lines.append("")

    lines += [
        "---",
        "",
        "_Generated by AI Code Review Assistant. Scores are deterministic static-analysis results; "
        "AI findings are advisory._",
        "",
    ]
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# HTML
# ---------------------------------------------------------------------------

_HTML_STYLE = """
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 16px; background: #f8fafc; color: #0f172a;
       font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; line-height: 1.65; }
main { max-width: 900px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0;
       border-radius: 16px; padding: 40px 44px; box-shadow: 0 8px 30px rgba(15, 23, 42, 0.06); }
h1 { margin-top: 0; font-size: 30px; letter-spacing: -0.02em; }
h2 { margin-top: 34px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; font-size: 21px; }
h3 { margin-top: 24px; font-size: 17px; }
p, li { font-size: 14.5px; }
table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13.5px; }
th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }
th { background: #f1f5f9; font-weight: 600; }
tr:nth-child(even) td { background: #f8fafc; }
code { background: #f1f5f9; border-radius: 4px; padding: 1px 5px; font-size: 0.9em;
       font-family: "JetBrains Mono", ui-monospace, Consolas, monospace; }
pre { background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 10px; overflow-x: auto; }
pre code { background: transparent; padding: 0; color: inherit; }
blockquote { margin: 14px 0; padding: 10px 14px; background: #fff7ed; border-left: 4px solid #f97316; }
hr { border: 0; border-top: 1px solid #e2e8f0; margin-top: 34px; }
@media print { body { background: #fff; padding: 0; } main { border: 0; box-shadow: none; padding: 0; } }
"""


def build_html(review) -> str:
    markdown_text = build_markdown(review)
    body = md.markdown(
        markdown_text,
        extensions=["tables", "fenced_code", "sane_lists"],
        output_format="html",
    )
    title = f"Code Review Report — {review.file_name}"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{_etext(title)}</title>
<style>{_HTML_STYLE}</style>
</head>
<body>
<main>
{body}
</main>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# PDF
# ---------------------------------------------------------------------------


def _pdf_text(value: object) -> str:
    text = xml_escape(str(value if value is not None else ""))
    return text.replace("\r\n", "\n").replace("\n", "<br/>")


def build_pdf(review) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"Code Review Report - {review.file_name}",
        author="AI Code Review Assistant",
    )
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="ReportTitle", parent=styles["Title"], fontSize=21, leading=26, spaceAfter=10, textColor=colors.HexColor("#0f172a")))
    styles.add(ParagraphStyle(name="Section", parent=styles["Heading2"], fontSize=14, leading=18, spaceBefore=14, spaceAfter=7, textColor=colors.HexColor("#1e293b")))
    styles.add(ParagraphStyle(name="Sub", parent=styles["Heading3"], fontSize=11, leading=14, spaceBefore=9, spaceAfter=4, textColor=colors.HexColor("#0f172a")))
    styles.add(ParagraphStyle(name="BodySmall", parent=styles["BodyText"], fontSize=9.2, leading=13, textColor=colors.HexColor("#334155")))
    styles.add(ParagraphStyle(name="Muted", parent=styles["BodyText"], fontSize=8.3, leading=11.5, textColor=colors.HexColor("#64748b")))
    styles.add(ParagraphStyle(name="MonoSmall", parent=styles["Code"], fontName="Courier", fontSize=8, leading=10, textColor=colors.HexColor("#0f172a"), backColor=colors.HexColor("#f1f5f9"), borderPadding=4, spaceBefore=3, spaceAfter=3))

    story = []
    metrics = review.metrics or {}
    static, ai = _all_findings(review)
    docs = review.documentation or {}
    project_name = review.project.name if review.project else "Untitled project"

    story.append(Paragraph("Code Review Report", styles["ReportTitle"]))
    story.append(Paragraph(
        f"<b>Project:</b> {_pdf_text(project_name)}<br/>"
        f"<b>File:</b> {_pdf_text(review.file_name)}<br/>"
        f"<b>Reviewed:</b> {_format_date(review.created_at)}",
        styles["BodySmall"],
    ))
    story.append(Spacer(1, 8))

    score_data = [
        ["Area", "Score"],
        ["Code quality (Pylint)", f"{review.quality_score}/100"],
        ["Security (Bandit)", f"{review.security_score}/100"],
        ["Maintainability (Radon)", f"{review.maintainability_score}/100"],
        ["Complexity", f"{review.complexity_score}/100"],
        ["Overall", f"{review.overall_score}/100"],
    ]
    score_table = Table(score_data, colWidths=[95 * mm, 35 * mm])
    score_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2ff")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#3730a3")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#f8fafc")),
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(Paragraph("Score breakdown", styles["Section"]))
    story.append(score_table)

    story.append(Paragraph("AI summary", styles["Section"]))
    if review.ai_summary:
        if review.ai_status == "mock":
            story.append(Paragraph("Demo reviewer: generated locally without an external AI provider.", styles["Muted"]))
        story.append(Paragraph(_pdf_text(review.ai_summary), styles["BodySmall"]))
    elif review.ai_error:
        story.append(Paragraph(_pdf_text(f"AI review was unavailable: {review.ai_error}"), styles["Muted"]))
    else:
        story.append(Paragraph("No AI summary is available for this review.", styles["Muted"]))

    story.append(Paragraph("Code metrics", styles["Section"]))
    metric_rows = [
        ["Metric", "Value"],
        ["Lines of code", str(metrics.get("loc", 0))],
        ["Source lines", str(metrics.get("sloc", 0))],
        ["Logical lines", str(metrics.get("logical_lines", 0))],
        ["Functions / classes", f"{metrics.get('functions', 0)} / {metrics.get('classes', 0)}"],
        ["Avg function length", f"{metrics.get('avg_function_length', 0)} lines"],
        ["Max cyclomatic complexity", str(metrics.get("max_complexity", 0))],
        ["Maintainability index", str(metrics.get("maintainability_index", 0))],
    ]
    metric_table = Table(metric_rows, colWidths=[95 * mm, 35 * mm])
    metric_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9.2),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(metric_table)
    if metrics.get("syntax_error"):
        story.append(Paragraph(f"<b>Syntax error:</b> {_pdf_text(metrics['syntax_error'])}", styles["Muted"]))

    story.append(Paragraph(f"Static analysis findings ({len(static)})", styles["Section"]))
    if static:
        pdf_static = static[:60]
        for index, f in enumerate(pdf_static, start=1):
            line = f"line {f['line']}" if f.get("line") is not None else "general"
            story.append(Paragraph(
                f"<b>{index}. [{_pdf_text(str(f.get('severity', '')).upper())}] "
                f"{_pdf_text(f.get('title', ''))}</b> "
                f"<font color='#64748b'>({_pdf_text(f.get('source', ''))} · {_pdf_text(f.get('rule_id') or '')} · {line})</font>",
                styles["Sub"],
            ))
            story.append(Paragraph(_pdf_text(f.get("message", "")), styles["BodySmall"]))
        if len(static) > len(pdf_static):
            story.append(Paragraph(
                f"{len(static) - len(pdf_static)} additional static findings are included in the Markdown and HTML exports.",
                styles["Muted"],
            ))
    else:
        story.append(Paragraph("No static-analysis findings were reported.", styles["Muted"]))

    story.append(Paragraph(f"AI review findings ({len(ai)})", styles["Section"]))
    if ai:
        for index, f in enumerate(ai, start=1):
            story.append(Paragraph(
                f"<b>{index}. [{_pdf_text(str(f.get('severity', '')).upper())}] "
                f"{_pdf_text(f.get('title', ''))}</b> "
                f"<font color='#64748b'>({_pdf_text(f.get('category', ''))} · "
                f"{_line_label(f.get('line_start'), f.get('line_end'))} · "
                f"confidence {_pdf_text(f.get('confidence', 'medium'))})</font>",
                styles["Sub"],
            ))
            story.append(Paragraph(f"<b>Why it matters:</b> {_pdf_text(f.get('explanation', ''))}", styles["BodySmall"]))
            story.append(Paragraph(f"<b>Suggested fix:</b> {_pdf_text(f.get('suggestion', ''))}", styles["BodySmall"]))
    else:
        story.append(Paragraph("No additional AI findings were reported.", styles["Muted"]))

    story.append(Paragraph("Generated documentation", styles["Section"]))
    if not docs or not docs.get("available", True):
        story.append(Paragraph(
            _pdf_text((docs or {}).get("error") or "Documentation was not generated."), styles["Muted"]
        ))
    else:
        module = docs.get("module") or {}
        story.append(Paragraph(f"<b>Module:</b> {_pdf_text(module.get('name', 'submission'))}", styles["BodySmall"]))
        if module.get("docstring"):
            story.append(Paragraph(_pdf_text(module["docstring"]), styles["BodySmall"]))
        for cls in docs.get("classes") or []:
            story.append(Paragraph(f"<b>Class {_pdf_text(cls.get('name', ''))}</b>", styles["Sub"]))
            story.append(Paragraph(_pdf_text(cls.get("docstring") or cls.get("summary") or ""), styles["BodySmall"]))
        for fn in docs.get("functions") or []:
            story.append(Paragraph(
                f"<b>{_pdf_text(fn.get('name', ''))}</b> <font name='Courier' size='8'>{_pdf_text(fn.get('signature', ''))}</font>",
                styles["Sub"],
            ))
            story.append(Paragraph(_pdf_text(fn.get("docstring") or fn.get("summary") or ""), styles["BodySmall"]))
        if not (docs.get("functions") or docs.get("classes")):
            story.append(Paragraph("No top-level functions or classes were found.", styles["Muted"]))

    if review.analysis_warnings:
        story.append(Paragraph("Analysis warnings", styles["Section"]))
        for warning in review.analysis_warnings:
            story.append(Paragraph(f"• {_pdf_text(warning)}", styles["Muted"]))

    def _footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.HexColor("#94a3b8"))
        canvas.drawString(18 * mm, 10 * mm, "Generated by AI Code Review Assistant")
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc_obj.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buffer.getvalue()

from app.services.analyzers.scoring import compute_scores, score_grade
from app.services.analyzers.static_analysis import analyze_code
from app.services.documentation import generate_documentation
from tests.conftest import SAMPLE_VULNERABLE_CODE


def test_static_analysis_reports_tools_and_metrics():
    result = analyze_code(SAMPLE_VULNERABLE_CODE)
    assert result["syntax_error"] is None
    assert result["metrics"]["functions"] == 2
    assert result["metrics"]["max_complexity"] > 10
    assert result["metrics"]["maintainability_index"] > 0

    sources = {finding["source"] for finding in result["static_findings"]}
    assert "pylint" in sources
    assert "bandit" in sources
    assert "radon" in sources

    bandit = [f for f in result["static_findings"] if f["source"] == "bandit"]
    assert any(f["category"] == "security" for f in bandit)
    assert all(f["severity"] in {"high", "medium", "low"} for f in bandit)

    radon_findings = [f for f in result["static_findings"] if f["source"] == "radon"]
    assert any(f["category"] == "complexity" for f in radon_findings)
    assert any(f["rule_id"] == "RADON-C" for f in radon_findings)

    scores = result["scores"]
    assert set(scores) == {
        "overall_score",
        "quality_score",
        "security_score",
        "maintainability_score",
        "complexity_score",
        "grade",
    }
    assert 0 <= scores["overall_score"] <= 100
    assert scores["security_score"] < 100
    assert scores["complexity_score"] < 100


def test_syntax_error_produces_zero_scores_not_a_crash():
    result = analyze_code("def broken(:\n    pass\n")
    assert result["syntax_error"]
    assert result["scores"]["overall_score"] == 0
    assert result["scores"]["grade"] == "F"
    assert any(f["rule_id"] == "E0001" for f in result["static_findings"])


def test_score_formula_is_deterministic():
    scores = compute_scores(
        pylint_score=8.0,
        bandit_issues=[{"severity": "HIGH"}],
        maintainability_index=72.4,
        complexity_blocks=[
            {"kind": "Function", "complexity": 12},
            {"kind": "Function", "complexity": 4},
            {"kind": "Class", "complexity": 30},
        ],
    )
    assert scores["quality_score"] == 80
    assert scores["security_score"] == 75
    assert scores["maintainability_score"] == 72
    assert scores["complexity_score"] == 92
    assert scores["overall_score"] == 79
    assert scores["grade"] == "C"
    assert score_grade(90) == "A"
    assert score_grade(89) == "B"
    assert score_grade(0) == "F"


def test_documentation_generator_describes_functions_and_classes():
    code = '''"""Sample module docs."""

class Greeter:
    """Build greetings."""

    def greet(self, name: str) -> str:
        """Return a greeting."""
        return f"Hello {name}"


def add(a: int, b: int) -> int:
    return a + b
'''
    docs = generate_documentation(code, module_name="sample")
    assert docs["available"] is True
    assert docs["module"]["docstring"] == "Sample module docs."
    assert docs["classes"][0]["name"] == "Greeter"
    assert docs["classes"][0]["methods"][0]["signature"] == "def greet(self, name: str) -> str"
    assert docs["functions"][0]["name"] == "add"
    assert "def add(a: int, b: int) -> int" in docs["functions"][0]["signature"]
    assert docs["functions"][0]["docstring"] is None
    assert "Greeter" in docs["readme"]

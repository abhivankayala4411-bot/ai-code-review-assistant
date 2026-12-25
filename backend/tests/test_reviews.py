from __future__ import annotations

from app.core.config import settings
from tests.conftest import SAMPLE_VULNERABLE_CODE, register_user

CLEAN_CODE = '''"""Small arithmetic helpers."""


def add(first: int, second: int) -> int:
    """Return the sum of two integers."""
    return first + second
'''


def create_review(client, headers, code=SAMPLE_VULNERABLE_CODE, project_name="Demo Project"):
    response = client.post(
        "/api/reviews",
        headers=headers,
        data={"code": code, "project_name": project_name},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_create_paste_review_and_dashboard(client, user):
    headers = user["headers"]
    created = create_review(client, headers)
    review_id = created["id"]

    assert created["project_name"] == "Demo Project"
    assert created["file_name"] == "pasted_code.py"
    assert created["upload_type"] == "paste"
    assert created["ai_status"] == "mock"
    assert created["ai_summary"]
    assert created["grade"] in {"A", "B", "C", "D", "F"}
    assert created["counts"]["total_static"] == len(created["static_findings"])
    assert created["counts"]["total_ai"] == len(created["ai_findings"])
    assert any(f["source"] == "bandit" for f in created["static_findings"])
    assert any(f["category"] == "security" for f in created["ai_findings"])
    assert created["metrics"]["functions"] == 2
    assert created["documentation"]["available"] is True
    assert created["documentation"]["functions"]
    assert len(created["source_code"]) > 0

    detail = client.get(f"/api/reviews/{review_id}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["id"] == review_id

    summary = client.get("/api/dashboard/summary", headers=headers)
    assert summary.status_code == 200
    data = summary.json()
    assert data["total_reviews"] == 1
    assert data["total_projects"] == 1
    assert data["average_score"] == created["overall_score"]
    assert data["recent_reviews"][0]["id"] == review_id
    assert len(data["score_trend"]) == 1

    projects = client.get("/api/projects", headers=headers).json()
    assert len(projects) == 1
    assert projects[0]["name"] == "Demo Project"
    assert projects[0]["review_count"] == 1
    assert projects[0]["latest_score"] == created["overall_score"]


def test_reusing_project_name_groups_reviews(client, user):
    headers = user["headers"]
    first = create_review(client, headers, project_name="Pasted Snippet")
    second = create_review(client, headers, code=CLEAN_CODE, project_name="pasted snippet")
    assert first["project_id"] == second["project_id"]

    projects = client.get("/api/projects", headers=headers).json()
    assert len(projects) == 1
    assert projects[0]["review_count"] == 2
    assert projects[0]["latest_score"] == second["overall_score"]


def test_upload_validation_and_success(client, user):
    headers = user["headers"]

    empty = client.post("/api/reviews", headers=headers, data={})
    assert empty.status_code == 422

    both = client.post(
        "/api/reviews",
        headers=headers,
        data={"code": "x = 1"},
        files={"file": ("sample.py", b"x = 1\n", "text/x-python")},
    )
    assert both.status_code == 422

    wrong_ext = client.post(
        "/api/reviews",
        headers=headers,
        files={"file": ("notes.txt", b"not python", "text/plain")},
    )
    assert wrong_ext.status_code == 400

    binary = client.post(
        "/api/reviews",
        headers=headers,
        files={"file": ("binary.py", b"\xff\xfe\x00abc", "application/octet-stream")},
    )
    assert binary.status_code == 400

    blank = client.post(
        "/api/reviews",
        headers=headers,
        files={"file": ("blank.py", b"   \n\n", "text/x-python")},
    )
    assert blank.status_code == 422

    too_big = client.post(
        "/api/reviews",
        headers=headers,
        files={"file": ("big.py", b"#" * (settings.MAX_UPLOAD_BYTES + 10), "text/x-python")},
    )
    assert too_big.status_code == 413

    ok = client.post(
        "/api/reviews",
        headers=headers,
        files={"file": ("utilities.py", CLEAN_CODE.encode("utf-8"), "text/x-python")},
    )
    assert ok.status_code == 201, ok.text
    data = ok.json()
    assert data["upload_type"] == "upload"
    assert data["file_name"] == "utilities.py"
    assert data["project_name"] == "utilities"
    assert data["overall_score"] >= 90
    assert data["grade"] == "A"
    assert data["ai_status"] == "mock"


def test_search_filter_sort_and_pagination(client, user):
    headers = user["headers"]
    alpha = create_review(client, headers, code=CLEAN_CODE, project_name="Alpha Clean")
    beta = create_review(client, headers, project_name="Beta Risky")
    gamma = create_review(client, headers, project_name="Gamma Risky")
    assert alpha["overall_score"] >= 90
    assert beta["overall_score"] < 90

    all_reviews = client.get("/api/reviews", headers=headers).json()
    assert all_reviews["total"] == 3
    assert all_reviews["pages"] == 1

    searched = client.get("/api/reviews", headers=headers, params={"search": "beta"}).json()
    assert searched["total"] == 1
    assert searched["items"][0]["project_name"] == "Beta Risky"

    high_only = client.get(
        "/api/reviews", headers=headers, params={"min_score": 90}
    ).json()
    assert high_only["total"] == 1
    assert high_only["items"][0]["id"] == alpha["id"]

    low_only = client.get(
        "/api/reviews", headers=headers, params={"max_score": 89}
    ).json()
    assert low_only["total"] == 2

    projects = client.get("/api/projects", headers=headers).json()
    beta_project = next(p for p in projects if p["name"] == "Beta Risky")
    by_project = client.get(
        "/api/reviews", headers=headers, params={"project_id": beta_project["id"]}
    ).json()
    assert by_project["total"] == 1
    assert by_project["items"][0]["id"] == beta["id"]

    ascending = client.get(
        "/api/reviews", headers=headers, params={"sort": "score_asc"}
    ).json()["items"]
    descending = client.get(
        "/api/reviews", headers=headers, params={"sort": "score_desc"}
    ).json()["items"]
    assert ascending[0]["overall_score"] <= ascending[-1]["overall_score"]
    assert descending[0]["overall_score"] == alpha["overall_score"]

    page_one = client.get(
        "/api/reviews", headers=headers, params={"page": 1, "page_size": 2, "sort": "score_desc"}
    ).json()
    page_two = client.get(
        "/api/reviews", headers=headers, params={"page": 2, "page_size": 2, "sort": "score_desc"}
    ).json()
    assert page_one["total"] == 3 and page_one["pages"] == 2
    assert len(page_one["items"]) == 2
    assert len(page_two["items"]) == 1
    assert {item["id"] for item in page_one["items"] + page_two["items"]} == {
        alpha["id"],
        beta["id"],
        gamma["id"],
    }

    bad_range = client.get(
        "/api/reviews", headers=headers, params={"min_score": 90, "max_score": 10}
    )
    assert bad_range.status_code == 400


def test_review_ownership_and_deletion(client, user):
    headers = user["headers"]
    created = create_review(client, headers)
    review_id = created["id"]

    bob = register_user(client, "bob@example.com", "Bob")
    assert client.get(f"/api/reviews/{review_id}", headers=bob["headers"]).status_code == 404
    assert client.delete(f"/api/reviews/{review_id}", headers=bob["headers"]).status_code == 404
    assert (
        client.get(f"/api/reviews/{review_id}/export?format=markdown", headers=bob["headers"]).status_code
        == 404
    )
    assert client.get("/api/reviews", headers=bob["headers"]).json()["total"] == 0
    assert client.get("/api/projects", headers=bob["headers"]).json() == []

    deleted = client.delete(f"/api/reviews/{review_id}", headers=headers)
    assert deleted.status_code == 204
    assert client.get(f"/api/reviews/{review_id}", headers=headers).status_code == 404
    assert client.get("/api/reviews", headers=headers).json()["total"] == 0
    assert client.get("/api/projects", headers=headers).json() == []
    assert client.get("/api/dashboard/summary", headers=headers).json()["total_reviews"] == 0


def test_exports_are_generated_and_escaped(client, user):
    headers = user["headers"]
    created = create_review(
        client,
        headers,
        code=CLEAN_CODE,
        project_name='Demo <script>alert("x")</script>',
    )
    review_id = created["id"]

    markdown = client.get(f"/api/reviews/{review_id}/export?format=markdown", headers=headers)
    assert markdown.status_code == 200
    assert markdown.headers["content-type"].startswith("text/markdown")
    assert "attachment" in markdown.headers["content-disposition"]
    assert "# Code Review Report" in markdown.text
    assert "&lt;script&gt;" in markdown.text
    assert "<script>alert" not in markdown.text
    assert "Static analysis findings" in markdown.text
    assert "Generated documentation" in markdown.text

    html = client.get(f"/api/reviews/{review_id}/export?format=html", headers=headers)
    assert html.status_code == 200
    assert html.headers["content-type"].startswith("text/html")
    assert "<!doctype html>" in html.text
    assert "&lt;script&gt;" in html.text
    assert "<script>alert" not in html.text

    pdf = client.get(f"/api/reviews/{review_id}/export?format=pdf", headers=headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")
    assert len(pdf.content) > 1000

    invalid = client.get(f"/api/reviews/{review_id}/export?format=docx", headers=headers)
    assert invalid.status_code == 422


def test_daily_review_limit(client, user, monkeypatch):
    monkeypatch.setattr(settings, "DAILY_REVIEW_LIMIT", 1)
    headers = user["headers"]
    create_review(client, headers, code=CLEAN_CODE, project_name="First")
    blocked = client.post(
        "/api/reviews",
        headers=headers,
        data={"code": CLEAN_CODE, "project_name": "Second"},
    )
    assert blocked.status_code == 429
    assert "Daily review limit reached" in blocked.json()["detail"]

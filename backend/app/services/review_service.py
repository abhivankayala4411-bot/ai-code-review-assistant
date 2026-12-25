from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.models import Project, Review, User
from app.schemas import (
    DashboardSummary,
    FindingCounts,
    ProjectOut,
    ReviewDetail,
    ReviewSummary,
    TrendPoint,
)
from app.services.ai import review_code_with_ai
from app.services.analyzers.scoring import score_grade
from app.services.analyzers.static_analysis import analyze_code
from app.services.documentation import generate_documentation


def normalize_code(text: str) -> str:
    text = text.lstrip("\ufeff")
    return text.replace("\r\n", "\n").replace("\r", "\n")


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def finding_counts(review: Review) -> FindingCounts:
    static = review.static_findings or []
    ai = review.ai_findings or []
    counts = FindingCounts(total_static=len(static), total_ai=len(ai))
    for finding in [*static, *ai]:
        severity = str(finding.get("severity") or "info").lower()
        if severity in {"critical", "high"}:
            counts.high += 1
        elif severity == "medium":
            counts.medium += 1
        elif severity == "low":
            counts.low += 1
        else:
            counts.info += 1
    return counts


def build_review_summary(review: Review) -> ReviewSummary:
    return ReviewSummary(
        id=review.id,
        project_id=review.project_id,
        project_name=review.project.name if review.project else "Untitled project",
        file_name=review.file_name,
        upload_type=review.upload_type,
        language=review.language,
        overall_score=review.overall_score,
        quality_score=review.quality_score,
        security_score=review.security_score,
        maintainability_score=review.maintainability_score,
        complexity_score=review.complexity_score,
        grade=score_grade(review.overall_score),
        ai_status=review.ai_status,
        ai_truncated=review.ai_truncated,
        counts=finding_counts(review),
        created_at=review.created_at,
    )


def build_review_detail(review: Review) -> ReviewDetail:
    summary = build_review_summary(review)
    return ReviewDetail(
        **summary.model_dump(),
        source_code=review.source_code,
        metrics=review.metrics or {},
        static_findings=review.static_findings or [],
        ai_findings=review.ai_findings or [],
        ai_summary=review.ai_summary,
        ai_model=review.ai_model,
        ai_error=review.ai_error,
        analysis_warnings=review.analysis_warnings or [],
        documentation=review.documentation or {},
    )


def _owned_project(db: Session, user_id: uuid.UUID, project_id: uuid.UUID) -> Project:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.user_id == user_id)
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def _derive_project_name(project_name: str | None, file_name: str) -> str:
    if project_name and project_name.strip():
        name = project_name.strip()
    else:
        stem = Path(file_name).stem.strip()
        name = "Pasted Snippet" if stem in {"", "pasted_code", "submission"} else stem
    if len(name) > 160:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Project name must be 160 characters or fewer",
        )
    return name


def resolve_project(
    db: Session,
    user: User,
    *,
    project_id: uuid.UUID | None,
    project_name: str | None,
    file_name: str,
) -> Project:
    if project_id is not None:
        return _owned_project(db, user.id, project_id)
    name = _derive_project_name(project_name, file_name)
    existing = db.scalar(
        select(Project).where(
            Project.user_id == user.id, func.lower(Project.name) == name.lower()
        )
    )
    if existing:
        return existing
    project = Project(user_id=user.id, name=name, language="python")
    db.add(project)
    db.flush()
    return project


def _enforce_daily_limit(db: Session, user_id: uuid.UUID) -> None:
    limit = settings.DAILY_REVIEW_LIMIT
    if limit <= 0:
        return
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
    used = db.scalar(
        select(func.count(Review.id))
        .join(Project)
        .where(Project.user_id == user_id, Review.created_at >= cutoff)
    )
    if (used or 0) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily review limit reached ({limit}). Try again later.",
        )


def create_review(
    db: Session,
    user: User,
    *,
    code: str,
    file_name: str,
    upload_type: str,
    project_id: uuid.UUID | None = None,
    project_name: str | None = None,
) -> Review:
    _enforce_daily_limit(db, user.id)
    project = resolve_project(
        db, user, project_id=project_id, project_name=project_name, file_name=file_name
    )

    static_result = analyze_code(code)
    metrics = static_result["metrics"]
    static_findings = static_result["static_findings"]
    scores = static_result["scores"]
    warnings = static_result["warnings"]

    ai_result = review_code_with_ai(
        code=code, metrics=metrics, static_findings=static_findings
    )
    module_name = Path(file_name).stem or "submission"
    documentation = generate_documentation(code, module_name=module_name)

    review = Review(
        project_id=project.id,
        file_name=file_name[:255],
        upload_type=upload_type,
        language="python",
        source_code=code,
        code_hash=hash_code(code),
        overall_score=scores["overall_score"],
        quality_score=scores["quality_score"],
        security_score=scores["security_score"],
        maintainability_score=scores["maintainability_score"],
        complexity_score=scores["complexity_score"],
        metrics=metrics,
        static_findings=static_findings,
        ai_findings=ai_result.findings,
        ai_summary=ai_result.summary,
        ai_status=ai_result.status,
        ai_model=ai_result.model,
        ai_truncated=ai_result.truncated,
        ai_error=ai_result.error,
        analysis_warnings=warnings,
        documentation=documentation,
    )
    project.updated_at = datetime.now(timezone.utc)
    db.add(review)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(review)
    # Ensure project relationship is available for response building.
    review.project = project
    return review


def get_owned_review(db: Session, user_id: uuid.UUID, review_id: uuid.UUID) -> Review:
    review = db.scalar(
        select(Review)
        .join(Project)
        .where(Review.id == review_id, Project.user_id == user_id)
        .options(joinedload(Review.project))
    )
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found")
    return review


def list_reviews(
    db: Session,
    user_id: uuid.UUID,
    *,
    search: str | None,
    project_id: uuid.UUID | None,
    min_score: int | None,
    max_score: int | None,
    sort: str,
    page: int,
    page_size: int,
) -> tuple[list[Review], int]:
    filters = [Project.user_id == user_id]
    if project_id is not None:
        filters.append(Review.project_id == project_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        filters.append(
            func.coalesce(Project.name, "").ilike(term)
            | func.coalesce(Review.file_name, "").ilike(term)
        )
    if min_score is not None:
        filters.append(Review.overall_score >= min_score)
    if max_score is not None:
        filters.append(Review.overall_score <= max_score)

    base = select(Review).join(Project).where(*filters)
    count_stmt = select(func.count(Review.id)).join(Project).where(*filters)
    total = int(db.scalar(count_stmt) or 0)

    ordering = {
        "newest": (Review.created_at.desc(),),
        "oldest": (Review.created_at.asc(),),
        "score_desc": (Review.overall_score.desc(), Review.created_at.desc()),
        "score_asc": (Review.overall_score.asc(), Review.created_at.desc()),
    }.get(sort, (Review.created_at.desc(),))

    stmt = (
        base.options(joinedload(Review.project))
        .order_by(*ordering)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    reviews = list(db.scalars(stmt).all())
    return reviews, total


def delete_review(db: Session, user_id: uuid.UUID, review_id: uuid.UUID) -> None:
    review = get_owned_review(db, user_id, review_id)
    project = review.project
    project_id = review.project_id
    db.delete(review)
    db.flush()
    remaining = db.scalar(
        select(func.count(Review.id)).where(Review.project_id == project_id)
    )
    if (remaining or 0) == 0 and project is not None:
        db.delete(project)
    db.commit()


def list_projects(db: Session, user_id: uuid.UUID) -> list[ProjectOut]:
    projects = list(
        db.scalars(
            select(Project)
            .where(Project.user_id == user_id)
            .options(selectinload(Project.reviews))
            .order_by(Project.updated_at.desc())
        ).all()
    )
    result: list[ProjectOut] = []
    for project in projects:
        reviews = list(project.reviews)
        latest = max(reviews, key=lambda r: r.created_at) if reviews else None
        result.append(
            ProjectOut(
                id=project.id,
                name=project.name,
                language=project.language,
                review_count=len(reviews),
                latest_score=latest.overall_score if latest else None,
                latest_grade=score_grade(latest.overall_score) if latest else None,
                updated_at=project.updated_at,
            )
        )
    return result


def build_dashboard(db: Session, user_id: uuid.UUID) -> DashboardSummary:
    reviews = list(
        db.scalars(
            select(Review)
            .join(Project)
            .where(Project.user_id == user_id)
            .options(joinedload(Review.project))
            .order_by(Review.created_at.desc())
        ).all()
    )
    projects_count = int(
        db.scalar(
            select(func.count(Project.id)).where(Project.user_id == user_id)
        )
        or 0
    )
    summaries = [build_review_summary(review) for review in reviews]

    def avg(values: list[int]) -> int:
        return int(round(sum(values) / len(values))) if values else 0

    chronological = list(reversed(reviews[:10]))
    trend = [
        TrendPoint(
            review_id=review.id,
            label=(review.project.name if review.project else "Review")[:24],
            score=review.overall_score,
            created_at=review.created_at,
        )
        for review in chronological
    ]
    return DashboardSummary(
        total_reviews=len(reviews),
        total_projects=projects_count,
        average_score=avg([review.overall_score for review in reviews]),
        high_risk_findings=sum(summary.counts.high for summary in summaries),
        averages={
            "quality": avg([review.quality_score for review in reviews]),
            "security": avg([review.security_score for review in reviews]),
            "maintainability": avg([review.maintainability_score for review in reviews]),
            "complexity": avg([review.complexity_score for review in reviews]),
        },
        recent_reviews=summaries[:5],
        score_trend=trend,
    )

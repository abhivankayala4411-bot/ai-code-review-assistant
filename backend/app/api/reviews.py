from __future__ import annotations

import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.database import get_db
from app.models import User
from app.schemas import PaginatedReviews, ReviewDetail, ReviewSummary
from app.services import exports
from app.services.review_service import (
    build_review_detail,
    build_review_summary,
    create_review,
    delete_review,
    get_owned_review,
    list_reviews,
    normalize_code,
)

router = APIRouter()


def _parse_project_id(value: str | None) -> uuid.UUID | None:
    if value is None or not value.strip():
        return None
    try:
        return uuid.UUID(value.strip())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project ID")


def _validate_upload_size(size: int) -> None:
    if size > settings.MAX_UPLOAD_BYTES:
        limit_kb = settings.MAX_UPLOAD_BYTES // 1024
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Submission is too large. Maximum size is {limit_kb} KB.",
        )


@router.post("", response_model=ReviewDetail, status_code=status.HTTP_201_CREATED)
def submit_review(
    project_name: str | None = Form(default=None),
    project_id: str | None = Form(default=None),
    code: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    has_file = file is not None and bool(file.filename)
    has_code = code is not None and bool(code.strip())
    if has_file and has_code:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either a Python file or pasted code, not both.",
        )
    if not has_file and not has_code:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Upload a Python file or paste some code to review.",
        )

    if has_file:
        raw_name = (file.filename or "submission.py").replace("\\", "/").split("/")[-1]
        file_name = raw_name.strip()[:255] or "submission.py"
        if not file_name.lower().endswith(".py"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only Python (.py) files are supported.",
            )
        raw = file.file.read(settings.MAX_UPLOAD_BYTES + 1)
        _validate_upload_size(len(raw))
        if b"\x00" in raw:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded file must be plain UTF-8 text.",
            )
        try:
            decoded = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded file must be UTF-8 encoded Python source.",
            )
        source = normalize_code(decoded)
        upload_type = "upload"
    else:
        source = normalize_code(code or "")
        _validate_upload_size(len(source.encode("utf-8")))
        file_name = "pasted_code.py"
        upload_type = "paste"

    if not source.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The submitted code is empty.",
        )

    parsed_project_id = _parse_project_id(project_id)
    review = create_review(
        db,
        current_user,
        code=source,
        file_name=file_name,
        upload_type=upload_type,
        project_id=parsed_project_id,
        project_name=project_name,
    )
    return build_review_detail(review)


@router.get("", response_model=PaginatedReviews)
def get_reviews(
    search: str | None = Query(default=None, max_length=120),
    project_id: str | None = Query(default=None),
    min_score: int | None = Query(default=None, ge=0, le=100),
    max_score: int | None = Query(default=None, ge=0, le=100),
    sort: Literal["newest", "oldest", "score_desc", "score_asc"] = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=8, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if min_score is not None and max_score is not None and min_score > max_score:
        raise HTTPException(status_code=400, detail="min_score cannot be greater than max_score")
    parsed_project_id = _parse_project_id(project_id)
    reviews, total = list_reviews(
        db,
        current_user.id,
        search=search,
        project_id=parsed_project_id,
        min_score=min_score,
        max_score=max_score,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    pages = (total + page_size - 1) // page_size if total else 0
    return PaginatedReviews(
        items=[build_review_summary(review) for review in reviews],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/{review_id}", response_model=ReviewDetail)
def get_review(
    review_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    review = get_owned_review(db, current_user.id, review_id)
    return build_review_detail(review)


@router.delete("/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_review(
    review_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    delete_review(db, current_user.id, review_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{review_id}/export")
def export_review(
    review_id: uuid.UUID,
    fmt: Literal["markdown", "html", "pdf"] = Query(default="markdown", alias="format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    review = get_owned_review(db, current_user.id, review_id)
    if fmt == "markdown":
        content: str | bytes = exports.build_markdown(review)
        media_type = "text/markdown; charset=utf-8"
        extension = "md"
    elif fmt == "html":
        content = exports.build_html(review)
        media_type = "text/html; charset=utf-8"
        extension = "html"
    else:
        content = exports.build_pdf(review)
        media_type = "application/pdf"
        extension = "pdf"
    filename = exports.export_filename(review, extension)
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

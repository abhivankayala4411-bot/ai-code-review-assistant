from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Severity = Literal["critical", "high", "medium", "low", "info"]
AICategory = Literal[
    "bug", "security", "performance", "refactor", "naming", "best_practice", "documentation"
]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    email: EmailStr
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be empty")
        return value

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 bytes long")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError("Name cannot be empty")
        return value


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 bytes long")
        return value


class StaticFinding(BaseModel):
    source: Literal["pylint", "bandit", "radon"]
    rule_id: str | None = None
    title: str
    message: str
    severity: Severity
    category: str
    line: int | None = None
    column: int | None = None
    symbol: str | None = None


class AIFinding(BaseModel):
    category: AICategory
    severity: Severity
    title: str = Field(min_length=1, max_length=180)
    explanation: str = Field(min_length=1, max_length=2000)
    suggestion: str = Field(min_length=1, max_length=2500)
    line_start: int | None = Field(default=None, ge=1)
    line_end: int | None = Field(default=None, ge=1)
    confidence: Literal["low", "medium", "high"] = "medium"


class AIReviewModel(BaseModel):
    summary: str = Field(min_length=1, max_length=2000)
    findings: list[AIFinding] = Field(default_factory=list, max_length=15)


class FindingCounts(BaseModel):
    total_static: int = 0
    total_ai: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    info: int = 0


class ReviewSummary(BaseModel):
    id: UUID
    project_id: UUID
    project_name: str
    file_name: str
    upload_type: str
    language: str
    overall_score: int
    quality_score: int
    security_score: int
    maintainability_score: int
    complexity_score: int
    grade: str
    ai_status: str
    ai_truncated: bool
    counts: FindingCounts
    created_at: datetime


class ReviewDetail(ReviewSummary):
    source_code: str
    metrics: dict
    static_findings: list[StaticFinding]
    ai_findings: list[AIFinding]
    ai_summary: str | None
    ai_model: str | None
    ai_error: str | None
    analysis_warnings: list[str]
    documentation: dict


class PaginatedReviews(BaseModel):
    items: list[ReviewSummary]
    total: int
    page: int
    page_size: int
    pages: int


class TrendPoint(BaseModel):
    review_id: UUID
    label: str
    score: int
    created_at: datetime


class DashboardSummary(BaseModel):
    total_reviews: int
    total_projects: int
    average_score: int
    high_risk_findings: int
    averages: dict[str, int]
    recent_reviews: list[ReviewSummary]
    score_trend: list[TrendPoint]


class ProjectOut(BaseModel):
    id: UUID
    name: str
    language: str
    review_count: int
    latest_score: int | None = None
    latest_grade: str | None = None
    updated_at: datetime


class MessageResponse(BaseModel):
    message: str

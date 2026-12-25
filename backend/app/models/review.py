import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.database import Base, utcnow


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    upload_type: Mapped[str] = mapped_column(String(16), default="paste", nullable=False)
    language: Mapped[str] = mapped_column(String(32), default="python", nullable=False)
    source_code: Mapped[str] = mapped_column(Text, nullable=False)
    code_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    overall_score: Mapped[int] = mapped_column(Integer, nullable=False)
    quality_score: Mapped[int] = mapped_column(Integer, nullable=False)
    security_score: Mapped[int] = mapped_column(Integer, nullable=False)
    maintainability_score: Mapped[int] = mapped_column(Integer, nullable=False)
    complexity_score: Mapped[int] = mapped_column(Integer, nullable=False)

    metrics: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    static_findings: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    ai_findings: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_status: Mapped[str] = mapped_column(String(20), default="unavailable", nullable=False)
    ai_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    ai_truncated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    analysis_warnings: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    documentation: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True, nullable=False
    )

    project: Mapped["Project"] = relationship(back_populates="reviews")

"""SQLModel persistence models for bug reports and duplicate candidate reviews."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class BugReport(SQLModel, table=True):
    """Persisted bug report with optional AI triage metadata."""

    __tablename__ = "bug_reports"

    id: Optional[int] = Field(default=None, primary_key=True)
    external_issue_id: Optional[str] = Field(default=None, index=True)
    title: str = Field(min_length=1, max_length=500, index=True)
    description: str = Field(default="")
    priority: Optional[str] = Field(default=None, index=True)
    predicted_priority: Optional[str] = Field(default=None, index=True)
    prediction_confidence: Optional[float] = Field(default=None)
    prediction_model_version: Optional[str] = Field(default=None)
    priority_reviewed: bool = Field(default=False)
    status: str = Field(default="Open", index=True)
    is_seeded: bool = Field(default=False, index=True)
    created_at: datetime = Field(default_factory=utc_now, index=True)
    updated_at: datetime = Field(default_factory=utc_now)


class DuplicateCandidate(SQLModel, table=True):
    """Suggested duplicate link between two bug reports with human review status."""

    __tablename__ = "duplicate_candidates"

    id: Optional[int] = Field(default=None, primary_key=True)
    source_bug_id: int = Field(foreign_key="bug_reports.id", index=True)
    candidate_bug_id: int = Field(foreign_key="bug_reports.id", index=True)
    similarity_score: float = Field(ge=0.0, le=1.0)
    review_decision: str = Field(default="pending", index=True)  # pending | confirmed | rejected
    reviewer_note: Optional[str] = Field(default=None, max_length=500)
    reviewed_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=utc_now)

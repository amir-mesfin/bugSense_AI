"""Pydantic schemas for bug report CRUD and human triage review."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


PriorityLabel = Literal["P1", "P2", "P3", "P4", "P5"]
ReviewDecision = Literal["pending", "confirmed", "rejected"]


class BugCreate(BaseModel):
    title: str = Field(min_length=3, max_length=500)
    description: str = Field(default="", max_length=20000)
    priority: Optional[PriorityLabel] = None
    status: str = Field(default="Open", min_length=1, max_length=50)
    run_ai: bool = True

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Title must contain at least 3 non-whitespace characters.")
        return cleaned

    @field_validator("description")
    @classmethod
    def strip_description(cls, v: str) -> str:
        return v.strip()


class BugUpdate(BaseModel):
    priority: Optional[PriorityLabel] = None
    status: Optional[str] = Field(default=None, min_length=1, max_length=50)
    priority_reviewed: Optional[bool] = None


class DuplicateCandidateRead(BaseModel):
    id: int
    source_bug_id: int
    candidate_bug_id: int
    candidate_external_issue_id: Optional[str] = None
    candidate_title: str
    candidate_description: str
    candidate_priority: Optional[str] = None
    candidate_status: str
    similarity_score: float
    review_decision: ReviewDecision
    reviewer_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None


class BugRead(BaseModel):
    id: int
    external_issue_id: Optional[str] = None
    title: str
    description: str
    priority: Optional[str] = None
    predicted_priority: Optional[str] = None
    prediction_confidence: Optional[float] = None
    prediction_model_version: Optional[str] = None
    priority_reviewed: bool
    status: str
    is_seeded: bool
    created_at: datetime
    updated_at: datetime


class BugDetailResponse(BugRead):
    duplicate_candidates: list[DuplicateCandidateRead] = Field(default_factory=list)
    ai_priority_message: Optional[str] = None
    ai_duplicate_message: Optional[str] = None


class BugListResponse(BaseModel):
    items: list[BugRead]
    total: int
    limit: int
    offset: int


class DuplicateReviewRequest(BaseModel):
    decision: Literal["confirmed", "rejected", "pending"]
    reviewer_note: Optional[str] = Field(default=None, max_length=500)


class DuplicateReviewResponse(BaseModel):
    id: int
    source_bug_id: int
    candidate_bug_id: int
    similarity_score: float
    review_decision: ReviewDecision
    reviewer_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    message: str

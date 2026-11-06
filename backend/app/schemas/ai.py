"""Pydantic schemas for AI priority prediction and duplicate search endpoints."""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field, field_validator


class TextAnalysisRequest(BaseModel):
    title: str = Field(min_length=3, max_length=500)
    description: str = Field(default="", max_length=20000)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Title must contain at least 3 non-whitespace characters.")
        return cleaned


class PriorityPredictionResponse(BaseModel):
    available: bool
    predicted_priority: Optional[str] = None
    confidence: Optional[float] = None
    probabilities: dict[str, float] = Field(default_factory=dict)
    model_version: Optional[str] = None
    disclaimer: str = (
        "Recommendation only (Firefox P1 highest to P5 lowest). Human review is required."
    )
    message: Optional[str] = None


class DuplicateSearchRequest(TextAnalysisRequest):
    top_k: int = Field(default=5, ge=1, le=20)
    min_score: float = Field(default=0.08, ge=0.0, le=1.0)
    exclude_bug_id: Optional[int] = None


class DuplicateMatchItem(BaseModel):
    bug_id: int
    external_issue_id: Optional[str] = None
    title: str
    description_snippet: str
    priority: Optional[str] = None
    status: str
    similarity_score: float


class DuplicateSearchResponse(BaseModel):
    available: bool
    model_version: Optional[str] = None
    searched_reports: int = 0
    matches: list[DuplicateMatchItem] = Field(default_factory=list)
    disclaimer: str = (
        "Cosine similarity indicates lexical overlap only, not certainty. A reviewer must confirm duplicates."
    )
    message: Optional[str] = None

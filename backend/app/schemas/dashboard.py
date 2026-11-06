"""Pydantic schemas for dashboard statistics and health check."""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel


class DuplicateReviewStats(BaseModel):
    total_candidates: int
    pending: int
    confirmed: int
    rejected: int


class TriageWorkloadStats(BaseModel):
    submitted_reports: int
    priorities_awaiting_review: int
    duplicate_decisions_pending: int


class DashboardStatsResponse(BaseModel):
    total_bugs: int
    user_submitted_bugs: int
    seeded_bugs: int
    human_reviewed_priorities: int
    priority_breakdown: dict[str, int]
    predicted_priority_breakdown: dict[str, int]
    status_breakdown: dict[str, int]
    duplicate_reviews: DuplicateReviewStats
    triage_workload: TriageWorkloadStats
    evaluation_metrics: Optional[dict[str, Any]] = None


class ModelStatus(BaseModel):
    available: bool
    model_version: Optional[str] = None
    details: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    app_name: str
    database: str
    bug_count: int
    priority_model: ModelStatus
    duplicate_index: ModelStatus

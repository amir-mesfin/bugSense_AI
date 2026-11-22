"""Dashboard statistics and API health routes."""

from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlmodel import Session, select

from app.core.config import settings
from app.database import get_session
from app.models.bug import BugReport, DuplicateCandidate
from app.schemas.dashboard import (
    DashboardStatsResponse,
    DuplicateReviewStats,
    HealthResponse,
    ModelStatus,
    TriageWorkloadStats,
)
from app.services.duplicate_service import duplicate_service
from app.services.priority_service import priority_service


router = APIRouter(prefix="/api", tags=["dashboard"])


def _load_evaluation_metrics() -> Optional[dict[str, Any]]:
    metrics_file = settings.ml_artifacts_dir / "evaluation_metrics.json"
    if not metrics_file.exists():
        return None
    try:
        return json.loads(metrics_file.read_text(encoding="utf-8"))
    except Exception:
        return None


@router.get("/health", response_model=HealthResponse)
def health_check(session: Session = Depends(get_session)) -> HealthResponse:
    """Return service, database, and ML model readiness."""
    bug_count = int(session.exec(select(func.count(BugReport.id))).one())
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        database="connected",
        bug_count=bug_count,
        priority_model=ModelStatus(**priority_service.status()),
        duplicate_index=ModelStatus(**duplicate_service.status()),
    )


@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
def dashboard_stats(session: Session = Depends(get_session)) -> DashboardStatsResponse:
    """Calculate live dashboard metrics directly from stored SQLite records."""
    total_bugs = int(session.exec(select(func.count(BugReport.id))).one())
    submitted_bugs = int(
        session.exec(select(func.count(BugReport.id)).where(BugReport.is_seeded.is_(False))).one()
    )
    seeded_bugs = total_bugs - submitted_bugs
    reviewed_priorities = int(
        session.exec(
            select(func.count(BugReport.id)).where(BugReport.priority_reviewed.is_(True))
        ).one()
    )
    priorities_awaiting_review = int(
        session.exec(
            select(func.count(BugReport.id)).where(
                BugReport.is_seeded.is_(False), BugReport.priority_reviewed.is_(False)
            )
        ).one()
    )

    priority_rows = session.exec(
        select(BugReport.priority, func.count(BugReport.id)).group_by(BugReport.priority)
    ).all()
    priority_breakdown = {
        (str(label) if label is not None else "Unassigned"): int(cnt)
        for label, cnt in priority_rows
    }

    pred_rows = session.exec(
        select(BugReport.predicted_priority, func.count(BugReport.id)).group_by(
            BugReport.predicted_priority
        )
    ).all()
    predicted_priority_breakdown = {
        str(label): int(cnt) for label, cnt in pred_rows if label is not None
    }

    status_rows = session.exec(
        select(BugReport.status, func.count(BugReport.id)).group_by(BugReport.status)
    ).all()
    status_breakdown = {str(label): int(cnt) for label, cnt in status_rows}

    dup_rows = session.exec(
        select(DuplicateCandidate.review_decision, func.count(DuplicateCandidate.id)).group_by(
            DuplicateCandidate.review_decision
        )
    ).all()
    dup_counts = {str(dec): int(cnt) for dec, cnt in dup_rows}
    total_cands = sum(dup_counts.values())
    submitted_pending_duplicates = int(
        session.exec(
            select(func.count(DuplicateCandidate.id))
            .join(BugReport, BugReport.id == DuplicateCandidate.source_bug_id)
            .where(
                BugReport.is_seeded.is_(False),
                DuplicateCandidate.review_decision == "pending",
            )
        ).one()
    )

    return DashboardStatsResponse(
        total_bugs=total_bugs,
        user_submitted_bugs=submitted_bugs,
        seeded_bugs=seeded_bugs,
        human_reviewed_priorities=reviewed_priorities,
        priority_breakdown=priority_breakdown,
        predicted_priority_breakdown=predicted_priority_breakdown,
        status_breakdown=status_breakdown,
        duplicate_reviews=DuplicateReviewStats(
            total_candidates=total_cands,
            pending=dup_counts.get("pending", 0),
            confirmed=dup_counts.get("confirmed", 0),
            rejected=dup_counts.get("rejected", 0),
        ),
        triage_workload=TriageWorkloadStats(
            submitted_reports=submitted_bugs,
            priorities_awaiting_review=priorities_awaiting_review,
            duplicate_decisions_pending=submitted_pending_duplicates,
        ),
        evaluation_metrics=_load_evaluation_metrics(),
    )

"""Bug report CRUD, AI triage integration on creation, and human review updates."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlmodel import Session, select

from app.database import get_session
from app.models.bug import BugReport, DuplicateCandidate, utc_now
from app.schemas.bug import (
    BugCreate,
    BugDetailResponse,
    BugListResponse,
    BugRead,
    BugUpdate,
    DuplicateCandidateRead,
)
from app.services.duplicate_service import duplicate_service
from app.services.priority_service import priority_service


router = APIRouter(prefix="/api/bugs", tags=["bugs"])


def _build_candidate_reads(session: Session, source_bug_id: int) -> list[DuplicateCandidateRead]:
    """Load persisted duplicate candidates with their target bug report details."""
    candidates = list(
        session.exec(
            select(DuplicateCandidate)
            .where(DuplicateCandidate.source_bug_id == source_bug_id)
            .order_by(DuplicateCandidate.similarity_score.desc())
        ).all()
    )
    if not candidates:
        return []

    target_ids = [c.candidate_bug_id for c in candidates]
    targets = list(session.exec(select(BugReport).where(BugReport.id.in_(target_ids))).all())
    target_map = {t.id: t for t in targets if t.id is not None}

    reads: list[DuplicateCandidateRead] = []
    for cand in candidates:
        target = target_map.get(cand.candidate_bug_id)
        if target is None or cand.id is None:
            continue
        reads.append(
            DuplicateCandidateRead(
                id=cand.id,
                source_bug_id=cand.source_bug_id,
                candidate_bug_id=cand.candidate_bug_id,
                candidate_external_issue_id=target.external_issue_id,
                candidate_title=target.title,
                candidate_description=target.description,
                candidate_priority=target.priority or target.predicted_priority,
                candidate_status=target.status,
                similarity_score=cand.similarity_score,
                review_decision=cand.review_decision,  # type: ignore[arg-type]
                reviewer_note=cand.reviewer_note,
                reviewed_at=cand.reviewed_at,
            )
        )
    return reads


def _to_bug_detail(
    session: Session,
    bug: BugReport,
    ai_priority_message: Optional[str] = None,
    ai_duplicate_message: Optional[str] = None,
) -> BugDetailResponse:
    assert bug.id is not None
    return BugDetailResponse(
        **bug.model_dump(),
        duplicate_candidates=_build_candidate_reads(session, bug.id),
        ai_priority_message=ai_priority_message,
        ai_duplicate_message=ai_duplicate_message,
    )


@router.post("", response_model=BugDetailResponse, status_code=status.HTTP_201_CREATED)
def create_bug(payload: BugCreate, session: Session = Depends(get_session)) -> BugDetailResponse:
    """Create a bug report and optionally run priority + duplicate AI suggestions."""
    bug = BugReport(
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        status=payload.status,
        priority_reviewed=payload.priority is not None,
        is_seeded=False,
    )

    ai_priority_msg: Optional[str] = None
    ai_duplicate_msg: Optional[str] = None

    if payload.run_ai:
        pred = priority_service.predict(payload.title, payload.description)
        if pred.available:
            bug.predicted_priority = pred.predicted_priority
            bug.prediction_confidence = pred.confidence
            bug.prediction_model_version = pred.model_version
        else:
            ai_priority_msg = pred.message

    session.add(bug)
    session.commit()
    session.refresh(bug)
    assert bug.id is not None

    if payload.run_ai:
        dup_res = duplicate_service.search(
            session=session,
            title=bug.title,
            description=bug.description,
            top_k=5,
            min_score=0.08,
            exclude_bug_id=bug.id,
        )
        if dup_res.available:
            for match in dup_res.matches:
                session.add(
                    DuplicateCandidate(
                        source_bug_id=bug.id,
                        candidate_bug_id=match.bug_id,
                        similarity_score=match.similarity_score,
                        review_decision="pending",
                    )
                )
            session.commit()
        else:
            ai_duplicate_msg = dup_res.message

    return _to_bug_detail(session, bug, ai_priority_msg, ai_duplicate_msg)


@router.get("", response_model=BugListResponse)
def list_bugs(
    search: Optional[str] = Query(default=None, max_length=200),
    priority: Optional[str] = Query(default=None, max_length=30),
    status_filter: Optional[str] = Query(default=None, alias="status", max_length=50),
    source: str = Query(default="all", pattern="^(all|submitted|seeded)$"),
    needs_review: bool = Query(default=False),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_session),
) -> BugListResponse:
    """List bug reports with search, priority/status/source filtering, and pagination."""
    filters = []
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                BugReport.title.ilike(pattern),
                BugReport.description.ilike(pattern),
                BugReport.external_issue_id.ilike(pattern),
            )
        )
    if priority and priority != "ALL":
        if priority == "Unassigned":
            filters.append(BugReport.priority.is_(None))
        else:
            filters.append(
                or_(
                    BugReport.priority == priority,
                    (BugReport.priority.is_(None) & (BugReport.predicted_priority == priority)),
                )
            )
    if status_filter and status_filter != "ALL":
        filters.append(BugReport.status == status_filter)
    if source == "submitted":
        filters.append(BugReport.is_seeded.is_(False))
    elif source == "seeded":
        filters.append(BugReport.is_seeded.is_(True))
    if needs_review:
        filters.append(BugReport.priority_reviewed.is_(False))

    count_stmt = select(func.count(BugReport.id))
    query_stmt = select(BugReport)
    for f in filters:
        count_stmt = count_stmt.where(f)
        query_stmt = query_stmt.where(f)

    total = int(session.exec(count_stmt).one())
    items = list(
        session.exec(
            query_stmt.order_by(BugReport.is_seeded.asc(), BugReport.id.desc())
            .offset(offset)
            .limit(limit)
        ).all()
    )
    return BugListResponse(
        items=[BugRead(**b.model_dump()) for b in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{bug_id}", response_model=BugDetailResponse)
def get_bug(bug_id: int, session: Session = Depends(get_session)) -> BugDetailResponse:
    """Retrieve one bug report along with its suggested duplicate candidates."""
    bug = session.get(BugReport, bug_id)
    if bug is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bug report not found.")
    return _to_bug_detail(session, bug)


@router.patch("/{bug_id}", response_model=BugDetailResponse)
def update_bug(
    bug_id: int, payload: BugUpdate, session: Session = Depends(get_session)
) -> BugDetailResponse:
    """Allow a human reviewer to correct priority or update bug status."""
    bug = session.get(BugReport, bug_id)
    if bug is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bug report not found.")

    if "priority" in payload.model_fields_set:
        bug.priority = payload.priority
        bug.priority_reviewed = payload.priority is not None
    if payload.status is not None:
        cleaned_status = payload.status.strip()
        if not cleaned_status:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Status must contain non-whitespace characters.",
            )
        bug.status = cleaned_status
    if payload.priority_reviewed is not None:
        bug.priority_reviewed = payload.priority_reviewed

    bug.updated_at = utc_now()
    session.add(bug)
    session.commit()
    session.refresh(bug)
    return _to_bug_detail(session, bug)

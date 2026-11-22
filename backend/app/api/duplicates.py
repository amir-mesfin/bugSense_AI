"""Human review routes for duplicate candidate suggestions."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session

from app.database import get_session
from app.models.bug import DuplicateCandidate, utc_now
from app.schemas.bug import DuplicateReviewRequest, DuplicateReviewResponse


router = APIRouter(prefix="/api/duplicates", tags=["duplicates"])


@router.post("/{candidate_id}/review", response_model=DuplicateReviewResponse)
def review_duplicate_candidate(
    candidate_id: int,
    payload: DuplicateReviewRequest,
    session: Session = Depends(get_session),
) -> DuplicateReviewResponse:
    """Record a human reviewer's decision (confirmed, rejected, or pending) on a duplicate suggestion."""
    candidate = session.get(DuplicateCandidate, candidate_id)
    if candidate is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Duplicate candidate record not found.",
        )

    candidate.review_decision = payload.decision
    candidate.reviewer_note = payload.reviewer_note.strip() if payload.reviewer_note else None
    candidate.reviewed_at = None if payload.decision == "pending" else utc_now()

    session.add(candidate)
    session.commit()
    session.refresh(candidate)
    assert candidate.id is not None

    return DuplicateReviewResponse(
        id=candidate.id,
        source_bug_id=candidate.source_bug_id,
        candidate_bug_id=candidate.candidate_bug_id,
        similarity_score=candidate.similarity_score,
        review_decision=candidate.review_decision,  # type: ignore[arg-type]
        reviewer_note=candidate.reviewer_note,
        reviewed_at=candidate.reviewed_at,
        message=f"Duplicate candidate marked as '{candidate.review_decision}'.",
    )

"""AI prediction and duplicate similarity search routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.database import get_session
from app.schemas.ai import (
    DuplicateSearchRequest,
    DuplicateSearchResponse,
    PriorityPredictionResponse,
    TextAnalysisRequest,
)
from app.services.duplicate_service import duplicate_service
from app.services.priority_service import priority_service


router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/priority", response_model=PriorityPredictionResponse)
def predict_priority(payload: TextAnalysisRequest) -> PriorityPredictionResponse:
    """Predict bug priority for supplied title and description text."""
    return priority_service.predict(payload.title, payload.description)


@router.post("/duplicates", response_model=DuplicateSearchResponse)
def search_duplicates(
    payload: DuplicateSearchRequest, session: Session = Depends(get_session)
) -> DuplicateSearchResponse:
    """Search stored bug reports for ranked duplicate candidates."""
    return duplicate_service.search(
        session=session,
        title=payload.title,
        description=payload.description,
        top_k=payload.top_k,
        min_score=payload.min_score,
        exclude_bug_id=payload.exclude_bug_id,
    )

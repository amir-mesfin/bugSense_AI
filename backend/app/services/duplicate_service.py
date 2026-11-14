"""Duplicate candidate search service using TF-IDF cosine similarity."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from sqlmodel import Session, select

from app.core.config import settings
from app.models.bug import BugReport
from app.schemas.ai import DuplicateMatchItem, DuplicateSearchResponse
from app.services.priority_service import prepare_text


class DuplicateService:
    """Lazy-loading wrapper around duplicate_index.joblib vectorizer."""

    def __init__(self, artifact_path: Optional[Path] = None) -> None:
        self.artifact_path = artifact_path or (settings.ml_artifacts_dir / "duplicate_index.joblib")
        self._artifact: Optional[dict[str, Any]] = None
        self._load_error: Optional[str] = None

    def _ensure_loaded(self) -> bool:
        if self._artifact is not None:
            return True
        if not self.artifact_path.exists():
            self._load_error = (
                f"Duplicate index artifact not found at {self.artifact_path}. "
                "Run ml/src/detect_duplicates.py to generate it."
            )
            return False
        try:
            self._artifact = joblib.load(self.artifact_path)
            self._load_error = None
            return True
        except Exception as exc:  # pragma: no cover - defensive fallback
            self._load_error = f"Failed to load duplicate index: {exc}"
            return False

    def status(self) -> dict[str, Any]:
        available = self._ensure_loaded()
        corpus_size = (
            self._artifact.get("corpus_size") if available and self._artifact else None
        )
        return {
            "available": available,
            "model_version": self._artifact.get("model_version") if available and self._artifact else None,
            "details": f"Trained vocabulary over {corpus_size} Firefox reports" if available else self._load_error,
        }

    def search(
        self,
        session: Session,
        title: str,
        description: str = "",
        top_k: int = 5,
        min_score: float = 0.08,
        exclude_bug_id: Optional[int] = None,
    ) -> DuplicateSearchResponse:
        if not self._ensure_loaded() or self._artifact is None:
            return DuplicateSearchResponse(
                available=False,
                message=self._load_error or "Duplicate detector is currently unavailable.",
            )

        query_text = prepare_text(title, description)
        if not query_text:
            return DuplicateSearchResponse(
                available=True,
                model_version=str(self._artifact.get("model_version", "unknown")),
                searched_reports=0,
                matches=[],
            )

        stmt = select(BugReport)
        if exclude_bug_id is not None:
            stmt = stmt.where(BugReport.id != exclude_bug_id)
        candidates = list(session.exec(stmt).all())

        if not candidates:
            return DuplicateSearchResponse(
                available=True,
                model_version=str(self._artifact.get("model_version", "unknown")),
                searched_reports=0,
                matches=[],
            )

        vectorizer = self._artifact["vectorizer"]
        candidate_texts = [prepare_text(b.title, b.description) for b in candidates]
        q_vec = vectorizer.transform([query_text])
        c_mat = vectorizer.transform(candidate_texts)
        scores = cosine_similarity(q_vec, c_mat).ravel()

        ranked_indices = np.argsort(-scores)
        matches: list[DuplicateMatchItem] = []
        for idx in ranked_indices:
            score = float(scores[idx])
            if score < min_score:
                break
            bug = candidates[int(idx)]
            if bug.id is None:
                continue
            snippet = (bug.description or "").strip()
            if len(snippet) > 220:
                snippet = snippet[:217].rstrip() + "..."
            matches.append(
                DuplicateMatchItem(
                    bug_id=bug.id,
                    external_issue_id=bug.external_issue_id,
                    title=bug.title,
                    description_snippet=snippet,
                    priority=bug.priority or bug.predicted_priority,
                    status=bug.status,
                    similarity_score=round(score, 4),
                )
            )
            if len(matches) >= top_k:
                break

        return DuplicateSearchResponse(
            available=True,
            model_version=str(self._artifact.get("model_version", "unknown")),
            searched_reports=len(candidates),
            matches=matches,
        )


duplicate_service = DuplicateService()

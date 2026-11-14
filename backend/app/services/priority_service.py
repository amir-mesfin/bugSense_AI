"""Priority prediction service wrapping the trained TF-IDF + LogisticRegression model."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Optional

import joblib

from app.core.config import settings
from app.schemas.ai import PriorityPredictionResponse


UA_PATTERN = re.compile(r"^User Agent:\s*Mozilla/5\.0[^\n]*\n*", re.IGNORECASE)
WHITESPACE_PATTERN = re.compile(r"\s+")


def prepare_text(title: str, description: str) -> str:
    """Apply the same text normalization used during model training."""
    t = title.strip()
    d = UA_PATTERN.sub("", description.strip()).strip()
    combined = f"{t}\n{d}".strip() if d else t
    return WHITESPACE_PATTERN.sub(" ", combined)


class PriorityService:
    """Lazy-loading wrapper around priority_model.joblib."""

    def __init__(self, artifact_path: Optional[Path] = None) -> None:
        self.artifact_path = artifact_path or (settings.ml_artifacts_dir / "priority_model.joblib")
        self._artifact: Optional[dict[str, Any]] = None
        self._load_error: Optional[str] = None

    def _ensure_loaded(self) -> bool:
        if self._artifact is not None:
            return True
        if not self.artifact_path.exists():
            self._load_error = (
                f"Priority model artifact not found at {self.artifact_path}. "
                "Run ml/src/train_priority.py to generate it."
            )
            return False
        try:
            self._artifact = joblib.load(self.artifact_path)
            self._load_error = None
            return True
        except Exception as exc:  # pragma: no cover - defensive fallback
            self._load_error = f"Failed to load priority model: {exc}"
            return False

    def status(self) -> dict[str, Any]:
        available = self._ensure_loaded()
        return {
            "available": available,
            "model_version": self._artifact.get("model_version") if available and self._artifact else None,
            "details": None if available else self._load_error,
        }

    def predict(self, title: str, description: str = "") -> PriorityPredictionResponse:
        if not self._ensure_loaded() or self._artifact is None:
            return PriorityPredictionResponse(
                available=False,
                message=self._load_error or "Priority model is currently unavailable.",
            )

        text = prepare_text(title, description)
        pipeline = self._artifact["pipeline"]
        classes: list[str] = [str(c) for c in self._artifact["classes"]]
        probs = pipeline.predict_proba([text])[0]
        prob_map = {cls: round(float(p), 4) for cls, p in zip(classes, probs)}
        best_idx = max(range(len(probs)), key=lambda i: probs[i])
        predicted_label = classes[best_idx]
        confidence = round(float(probs[best_idx]), 4)

        return PriorityPredictionResponse(
            available=True,
            predicted_priority=predicted_label,
            confidence=confidence,
            probabilities=prob_map,
            model_version=str(self._artifact.get("model_version", "unknown")),
        )


priority_service = PriorityService()

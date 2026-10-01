"""Train the TF-IDF + Logistic Regression priority classification baseline."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


ROOT = Path(__file__).resolve().parents[1]
TRAIN_CSV = ROOT / "data" / "processed" / "priority_train.csv"
ARTIFACT_PATH = ROOT / "artifacts" / "priority_model.joblib"
MODEL_VERSION = "tfidf-logreg-firefox-v1"


def train_priority_model() -> dict[str, object]:
    """Fit TF-IDF + LogisticRegression on priority_train.csv and persist artifact."""
    train_df = pd.read_csv(TRAIN_CSV)
    X_train = train_df["clean_text"].fillna("").astype(str)
    y_train = train_df["priority"].astype(str)

    pipeline = Pipeline(
        steps=[
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=3,
                    max_df=0.95,
                    max_features=30000,
                    sublinear_tf=True,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=1000,
                    class_weight="balanced",
                    C=1.0,
                    random_state=42,
                ),
            ),
        ]
    )
    pipeline.fit(X_train, y_train)

    artifact = {
        "pipeline": pipeline,
        "classes": list(pipeline.classes_),
        "model_version": MODEL_VERSION,
        "dataset": "gitbugs-firefox",
        "trained_samples": int(len(train_df)),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    ARTIFACT_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, ARTIFACT_PATH)
    print(f"Saved priority model ({MODEL_VERSION}) to {ARTIFACT_PATH}")
    return artifact


if __name__ == "__main__":
    train_priority_model()

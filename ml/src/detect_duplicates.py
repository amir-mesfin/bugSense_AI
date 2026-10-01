"""Build and query the TF-IDF + cosine similarity duplicate detector."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


ROOT = Path(__file__).resolve().parents[1]
CLEAN_CSV = ROOT / "data" / "processed" / "firefox_bugs_clean.csv"
ARTIFACT_PATH = ROOT / "artifacts" / "duplicate_index.joblib"
MODEL_VERSION = "tfidf-cosine-firefox-v1"


def build_duplicate_index() -> dict[str, Any]:
    """Fit TF-IDF vectorizer over the Firefox corpus and persist search index."""
    df = pd.read_csv(CLEAN_CSV)
    texts = df["clean_text"].fillna("").astype(str).tolist()

    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        min_df=2,
        max_df=0.95,
        max_features=50000,
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform(texts)

    artifact = {
        "vectorizer": vectorizer,
        "matrix": matrix,
        "issue_ids": df["issue_id"].astype(int).tolist(),
        "summaries": df["summary"].fillna("").astype(str).tolist(),
        "model_version": MODEL_VERSION,
        "dataset": "gitbugs-firefox",
        "corpus_size": int(len(df)),
        "built_at": datetime.now(timezone.utc).isoformat(),
    }

    ARTIFACT_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, ARTIFACT_PATH)
    print(f"Saved duplicate index ({MODEL_VERSION}, {len(df)} bugs) to {ARTIFACT_PATH}")
    return artifact


def find_similar_in_texts(
    query_text: str,
    candidate_texts: list[str],
    vectorizer: TfidfVectorizer,
    top_k: int = 5,
    min_score: float = 0.05,
) -> list[tuple[int, float]]:
    """Return top_k (index, cosine_similarity) pairs for candidate_texts."""
    if not candidate_texts or not query_text.strip():
        return []
    q_vec = vectorizer.transform([query_text])
    c_mat = vectorizer.transform(candidate_texts)
    scores = cosine_similarity(q_vec, c_mat).ravel()
    ranked_indices = np.argsort(-scores)
    results: list[tuple[int, float]] = []
    for idx in ranked_indices:
        score = float(scores[idx])
        if score < min_score:
            break
        results.append((int(idx), round(score, 4)))
        if len(results) >= top_k:
            break
    return results


if __name__ == "__main__":
    build_duplicate_index()

"""Bootstrap baseline ML artifacts from tracked seed_bugs.json on fresh clones/CI.

Allows a fresh repository clone (which excludes *.joblib and raw GitBugs data)
to run the FastAPI app and integration tests immediately without downloading
external datasets. Never overwrites full-corpus artifacts unless --force is set.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from preprocess import clean_text


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SEED_JSON = ROOT / "artifacts" / "seed_bugs.json"
DEFAULT_ARTIFACTS_DIR = ROOT / "artifacts"


def bootstrap_from_seed(
    seed_path: Path = DEFAULT_SEED_JSON,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    force: bool = False,
) -> dict[str, Any]:
    """Train baseline priority and duplicate artifacts from seed_bugs.json if absent."""
    priority_path = artifacts_dir / "priority_model.joblib"
    duplicate_path = artifacts_dir / "duplicate_index.joblib"

    if not force and priority_path.exists() and duplicate_path.exists():
        return {"skipped": True, "reason": "Artifacts already exist"}

    if not seed_path.exists():
        raise FileNotFoundError(f"Seed file not found at {seed_path}")

    records = json.loads(seed_path.read_text(encoding="utf-8"))
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    built: list[str] = []

    if force or not priority_path.exists():
        labeled = [
            r
            for r in records
            if r.get("priority") in {"P1", "P2", "P3", "P4", "P5"}
        ]
        texts = [clean_text(r.get("title", ""), r.get("description", "")) for r in labeled]
        labels = [str(r["priority"]) for r in labeled]

        pipeline = Pipeline(
            steps=[
                (
                    "tfidf",
                    TfidfVectorizer(
                        ngram_range=(1, 2),
                        min_df=2,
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
                        random_state=42,
                    ),
                ),
            ]
        )
        pipeline.fit(texts, labels)
        joblib.dump(
            {
                "pipeline": pipeline,
                "classes": list(pipeline.classes_),
                "model_version": "tfidf-logreg-firefox-v1",
                "dataset": "gitbugs-firefox-seed",
                "bootstrap_source": seed_path.name,
                "trained_samples": len(labeled),
                "trained_at": datetime.now(timezone.utc).isoformat(),
            },
            priority_path,
        )
        built.append("priority_model.joblib")

    if force or not duplicate_path.exists():
        all_texts = [clean_text(r.get("title", ""), r.get("description", "")) for r in records]
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            min_df=1,
            max_df=0.95,
            max_features=50000,
            sublinear_tf=True,
        )
        matrix = vectorizer.fit_transform(all_texts)
        issue_ids = [
            int(str(r.get("external_issue_id", "")).replace("FF-", "") or idx)
            for idx, r in enumerate(records, start=1)
        ]
        joblib.dump(
            {
                "vectorizer": vectorizer,
                "matrix": matrix,
                "issue_ids": issue_ids,
                "summaries": [str(r.get("title", "")) for r in records],
                "model_version": "tfidf-cosine-firefox-v1",
                "dataset": "gitbugs-firefox-seed",
                "bootstrap_source": seed_path.name,
                "corpus_size": len(records),
                "built_at": datetime.now(timezone.utc).isoformat(),
            },
            duplicate_path,
        )
        built.append("duplicate_index.joblib")

    return {"skipped": False, "built": built, "seed_count": len(records)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Bootstrap ML artifacts from seed_bugs.json")
    parser.add_argument(
        "--if-missing",
        action="store_true",
        help="Only generate artifacts that do not exist yet (default behavior).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing *.joblib artifacts with seed-bootstrapped models.",
    )
    args = parser.parse_args()
    result = bootstrap_from_seed(force=args.force)
    print("Bootstrap result:", json.dumps(result))


if __name__ == "__main__":
    main()

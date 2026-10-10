"""Evaluate priority classification and duplicate retrieval on held-out data."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.metrics.pairwise import cosine_similarity


ROOT = Path(__file__).resolve().parents[1]
TEST_CSV = ROOT / "data" / "processed" / "priority_test.csv"
CLEAN_CSV = ROOT / "data" / "processed" / "firefox_bugs_clean.csv"
PAIRS_CSV = ROOT / "data" / "processed" / "firefox_duplicate_pairs.csv"
PRIORITY_ARTIFACT = ROOT / "artifacts" / "priority_model.joblib"
DUP_ARTIFACT = ROOT / "artifacts" / "duplicate_index.joblib"
METRICS_JSON = ROOT / "artifacts" / "evaluation_metrics.json"


def evaluate_priority() -> dict[str, object]:
    """Evaluate held-out priority classification metrics."""
    artifact = joblib.load(PRIORITY_ARTIFACT)
    pipeline = artifact["pipeline"]
    classes = artifact["classes"]

    test_df = pd.read_csv(TEST_CSV)
    X_test = test_df["clean_text"].fillna("").astype(str)
    y_true = test_df["priority"].astype(str)
    y_pred = pipeline.predict(X_test)

    acc = float(accuracy_score(y_true, y_pred))
    macro_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(y_true, y_pred, average="weighted", zero_division=0))
    report = classification_report(y_true, y_pred, labels=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=classes).tolist()

    return {
        "model_version": artifact["model_version"],
        "test_samples": int(len(test_df)),
        "classes": classes,
        "accuracy": round(acc, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "per_class": {
            lbl: {
                "precision": round(float(report[lbl]["precision"]), 4),
                "recall": round(float(report[lbl]["recall"]), 4),
                "f1_score": round(float(report[lbl]["f1-score"]), 4),
                "support": int(report[lbl]["support"]),
            }
            for lbl in classes
        },
        "confusion_matrix": cm,
    }


def evaluate_duplicates(max_queries: int = 1000) -> dict[str, object]:
    """Evaluate duplicate retrieval on verified Firefox duplicate pairs.

    For each query issue in a verified duplicate pair, measures whether any of
    its known duplicate counterparts appears in the top-k most similar reports
    across the 24,824-report Firefox corpus (excluding self-match).
    """
    dup_artifact = joblib.load(DUP_ARTIFACT)
    matrix = dup_artifact["matrix"]
    issue_ids = dup_artifact["issue_ids"]
    id_to_idx = {iid: idx for idx, iid in enumerate(issue_ids)}

    pairs_df = pd.read_csv(PAIRS_CSV)
    truth_map: dict[int, set[int]] = {}
    for row in pairs_df.itertuples():
        a, b = int(row.issue_id_a), int(row.issue_id_b)
        truth_map.setdefault(a, set()).add(b)
        truth_map.setdefault(b, set()).add(a)

    query_ids = sorted(truth_map.keys())[:max_queries]
    q_indices = [id_to_idx[qid] for qid in query_ids]

    sim_matrix = cosine_similarity(matrix[q_indices], matrix)

    hits_at_1 = 0
    hits_at_5 = 0
    hits_at_10 = 0
    prec_at_5_sum = 0.0
    mrr_sum = 0.0

    for row_i, qid in enumerate(query_ids):
        self_idx = id_to_idx[qid]
        sims = sim_matrix[row_i].copy()
        sims[self_idx] = -1.0  # exclude self

        top10_idx = np.argpartition(-sims, 10)[:10]
        top10_idx = top10_idx[np.argsort(-sims[top10_idx])]
        top10_ids = [issue_ids[idx] for idx in top10_ids_list(top10_idx)]
        truth = truth_map[qid]

        if top10_ids[0] in truth:
            hits_at_1 += 1
        if any(cid in truth for cid in top10_ids[:5]):
            hits_at_5 += 1
        if any(cid in truth for cid in top10_ids[:10]):
            hits_at_10 += 1

        prec_at_5_sum += sum(1 for cid in top10_ids[:5] if cid in truth) / 5.0

        rr = 0.0
        for rank, cid in enumerate(top10_ids, start=1):
            if cid in truth:
                rr = 1.0 / rank
                break
        mrr_sum += rr

    n_q = max(len(query_ids), 1)
    return {
        "model_version": dup_artifact["model_version"],
        "corpus_size": len(issue_ids),
        "evaluated_queries": len(query_ids),
        "recall_at_1": round(hits_at_1 / n_q, 4),
        "recall_at_5": round(hits_at_5 / n_q, 4),
        "recall_at_10": round(hits_at_10 / n_q, 4),
        "precision_at_5": round(prec_at_5_sum / n_q, 4),
        "mrr_at_10": round(mrr_sum / n_q, 4),
    }


def top10_ids_list(indices: np.ndarray) -> list[int]:
    return [int(i) for i in indices]


def main() -> None:
    priority_metrics = evaluate_priority()
    duplicate_metrics = evaluate_duplicates()
    results = {
        "priority_classification": priority_metrics,
        "duplicate_retrieval": duplicate_metrics,
    }
    METRICS_JSON.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("Evaluation metrics:")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()

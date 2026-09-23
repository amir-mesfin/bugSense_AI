"""Preprocessing and leakage-safe splitting for the GitBugs Firefox subset.

Produces cleaned CSV datasets in ml/data/processed/ and preserves raw files
untouched. Uses connected components of duplicate links so related issues
never cross train/test boundaries.
"""

from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path

import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold


ROOT = Path(__file__).resolve().parents[1]
RAW_FIREFOX_ZIP = ROOT / "data" / "raw" / "gitbugs" / "firefox" / "Firefox_bugs.csv.zip"
RAW_FIREFOX_DUPS = ROOT / "data" / "raw" / "gitbugs" / "firefox" / "Firefox_bugs-combined.csv"
PROCESSED_DIR = ROOT / "data" / "processed"
ARTIFACTS_DIR = ROOT / "artifacts"

UA_PATTERN = re.compile(r"^User Agent:\s*Mozilla/5\.0[^\n]*\n*", re.IGNORECASE)
WHITESPACE_PATTERN = re.compile(r"\s+")


def clean_text(summary: object, description: object) -> str:
    """Combine Summary and cleaned Description into model-ready plain text."""
    s = "" if pd.isna(summary) else str(summary).strip()
    d = "" if pd.isna(description) else str(description).strip()
    d = UA_PATTERN.sub("", d).strip()
    combined = f"{s}\n{d}".strip() if d else s
    return WHITESPACE_PATTERN.sub(" ", combined)


class UnionFind:
    """Disjoint-set structure to group connected duplicate bug reports."""

    def __init__(self, items: list[int]) -> None:
        self.parent = {x: x for x in items}

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            if ra < rb:
                self.parent[rb] = ra
            else:
                self.parent[ra] = rb


def load_firefox_raw() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Load Firefox_bugs.csv from zip and Firefox_bugs-combined.csv."""
    with zipfile.ZipFile(RAW_FIREFOX_ZIP) as zf:
        with zf.open("Firefox_bugs.csv") as fh:
            bugs_df = pd.read_csv(fh, low_memory=False)
    dups_df = pd.read_csv(RAW_FIREFOX_DUPS, low_memory=False)
    return bugs_df, dups_df


def run_preprocessing() -> dict[str, int]:
    """Run preprocessing, duplicate clustering, and leakage-safe train/test split."""
    bugs_df, dups_df = load_firefox_raw()

    bugs_df = bugs_df.drop_duplicates(subset=["Issue id"]).copy()
    bugs_df["issue_id"] = bugs_df["Issue id"].astype(int)
    bugs_df["summary"] = bugs_df["Summary"].fillna("").astype(str).str.strip()
    bugs_df["description"] = bugs_df["Description"].fillna("").astype(str).str.strip()
    bugs_df["priority"] = bugs_df["Priority"].fillna("--").astype(str).str.strip()
    bugs_df["status"] = bugs_df["Status"].fillna("NEW").astype(str).str.strip()
    bugs_df["resolution"] = bugs_df["Resolution"].fillna("").astype(str).str.strip()
    bugs_df["clean_text"] = [
        clean_text(s, d) for s, d in zip(bugs_df["summary"], bugs_df["description"])
    ]

    valid_ids = set(bugs_df["issue_id"].tolist())
    uf = UnionFind(list(valid_ids))

    undirected_edges: set[tuple[int, int]] = set()
    for _, row in dups_df.iterrows():
        src = int(row["Issue id"])
        for tok in str(row["Duplicate id"]).split(","):
            tok = tok.strip()
            if tok.isdigit():
                tgt = int(tok)
                if src in valid_ids and tgt in valid_ids and src != tgt:
                    pair = (src, tgt) if src < tgt else (tgt, src)
                    undirected_edges.add(pair)
                    uf.union(src, tgt)

    bugs_df["cluster_id"] = [uf.find(i) for i in bugs_df["issue_id"]]

    pairs_records = [
        {"issue_id_a": a, "issue_id_b": b, "cluster_id": uf.find(a)}
        for a, b in sorted(undirected_edges)
    ]
    pairs_df = pd.DataFrame(pairs_records)

    # Priority classification subset: exclude unassigned '--' without fabricating labels
    labeled_df = bugs_df[bugs_df["priority"].isin(["P1", "P2", "P3", "P4", "P5"])].copy()
    labeled_df = labeled_df[labeled_df["clean_text"].str.len() > 0].reset_index(drop=True)

    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    train_idx, test_idx = next(
        sgkf.split(labeled_df["clean_text"], labeled_df["priority"], labeled_df["cluster_id"])
    )
    train_df = labeled_df.iloc[train_idx].copy()
    test_df = labeled_df.iloc[test_idx].copy()

    # Verify zero duplicate-cluster leakage between train and test
    overlap = set(train_df["cluster_id"]) & set(test_df["cluster_id"])
    assert len(overlap) == 0, f"Data leakage detected in {len(overlap)} clusters!"

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    cols_to_save = [
        "issue_id",
        "summary",
        "description",
        "clean_text",
        "priority",
        "status",
        "resolution",
        "cluster_id",
    ]
    bugs_df[cols_to_save].to_csv(PROCESSED_DIR / "firefox_bugs_clean.csv", index=False)
    pairs_df.to_csv(PROCESSED_DIR / "firefox_duplicate_pairs.csv", index=False)
    train_df[cols_to_save].to_csv(PROCESSED_DIR / "priority_train.csv", index=False)
    test_df[cols_to_save].to_csv(PROCESSED_DIR / "priority_test.csv", index=False)

    # Export 1,000 representative real reports for initial SQLite seeding
    # Include up to 400 reports from verified duplicate pairs + 600 stratified priority samples
    dup_issue_ids = sorted(
        set(pairs_df["issue_id_a"].tolist()[:250]) | set(pairs_df["issue_id_b"].tolist()[:250])
    )
    dup_seed_df = bugs_df[bugs_df["issue_id"].isin(dup_issue_ids)].head(400)
    remaining_df = bugs_df[~bugs_df["issue_id"].isin(set(dup_seed_df["issue_id"]))]
    labeled_rem = remaining_df[remaining_df["priority"].isin(["P1", "P2", "P3", "P4", "P5"])]
    sample_seed_df = labeled_rem.sample(n=min(600, len(labeled_rem)), random_state=42)
    seed_df = pd.concat([dup_seed_df, sample_seed_df], ignore_index=True).drop_duplicates(
        subset=["issue_id"]
    )
    seed_records = [
        {
            "external_issue_id": f"FF-{int(r.issue_id)}",
            "title": str(r.summary),
            "description": str(r.description),
            "priority": None if r.priority == "--" else str(r.priority),
            "status": str(r.status),
        }
        for r in seed_df.itertuples()
    ]
    (ARTIFACTS_DIR / "seed_bugs.json").write_text(
        json.dumps(seed_records, indent=2), encoding="utf-8"
    )

    summary = {
        "total_clean_bugs": len(bugs_df),
        "unique_duplicate_pairs": len(pairs_df),
        "labeled_priority_rows": len(labeled_df),
        "priority_train_rows": len(train_df),
        "priority_test_rows": len(test_df),
        "seed_bugs_exported": len(seed_records),
    }
    print("Preprocessing complete:", json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    run_preprocessing()

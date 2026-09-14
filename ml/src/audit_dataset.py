"""Reproducible audit script for the GitBugs dataset.

Inspects all available project files in ml/data/raw/gitbugs, checks schema,
missingness, priority label distribution, duplicate pair completeness, repeated
issue IDs, and empty/malformed text fields, then outputs a JSON report.
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path
from typing import Any

import pandas as pd


RAW_ROOT = Path(__file__).resolve().parents[1] / "data" / "raw" / "gitbugs"
OUTPUT_JSON = Path(__file__).resolve().parents[1] / "artifacts" / "dataset_audit.json"


PROJECT_SPECS = [
    ("cassandra", "cassandra/cassandra_bugs.csv", "cassandra/cassandra_bugs-combined.csv"),
    ("firefox", "firefox/Firefox_bugs.csv.zip", "firefox/Firefox_bugs-combined.csv"),
    ("hadoop", "hadoop/hadoop_bugs.csv", "hadoop/hadoop_bugs-combined.csv"),
    ("hbase", "hbase/hbase_bugs.csv", "hbase/hbase_bugs-combined.csv"),
    ("seamonkey", "seamonkey/SeaMonkey_bugs.csv", "seamonkey/SeaMonkey_bugs-combined.csv"),
    ("spark", "spark/spark_bugs.csv", "spark/spark_bugs-combined.csv"),
    ("thunderbird", "thunderbird/Thunderbird_bugs.csv", "thunderbird/Thunderbird_bugs-combined.csv"),
    ("vscode", "ms_vscode_bugs/vscode_bugs.csv.zip", "ms_vscode_bugs/vscode_bugs-combined.csv"),
]


def load_main_csv(rel_path: str) -> pd.DataFrame:
    """Load a main project bug report CSV (plain or zipped)."""
    full_path = RAW_ROOT / rel_path
    if full_path.suffix == ".zip":
        with zipfile.ZipFile(full_path) as zf:
            csv_members = [
                m for m in zf.namelist()
                if m.endswith(".csv") and not m.startswith("__MACOSX/")
            ]
            if not csv_members:
                raise FileNotFoundError(f"No CSV found inside {full_path}")
            with zf.open(csv_members[0]) as fh:
                return pd.read_csv(fh, low_memory=False)
    return pd.read_csv(full_path, low_memory=False)


def audit_project(name: str, main_rel: str, dup_rel: str) -> dict[str, Any]:
    """Audit a single GitBugs project and return structured findings."""
    df = load_main_csv(main_rel)
    dup_df = pd.read_csv(RAW_ROOT / dup_rel, low_memory=False)

    n_rows = len(df)
    columns = list(df.columns)

    missing_summary = {}
    for col in ["Summary", "Description", "Priority", "Status", "Resolution", "Issue id"]:
        if col in df.columns:
            null_count = int(df[col].isna().sum())
            empty_str = int((df[col].fillna("").astype(str).str.strip() == "").sum())
            missing_summary[col] = {
                "null_count": null_count,
                "empty_or_null_count": empty_str,
                "completeness_pct": round((n_rows - empty_str) / max(n_rows, 1) * 100, 2),
            }
        else:
            missing_summary[col] = {"present": False}

    repeated_ids = int(df["Issue id"].duplicated().sum()) if "Issue id" in df.columns else None

    priority_dist = None
    usable_priority_rows = 0
    if "Priority" in df.columns:
        vc = df["Priority"].fillna("<NA>").astype(str).value_counts().to_dict()
        priority_dist = {str(k): int(v) for k, v in vc.items()}
        usable_priority_rows = int(
            df["Priority"].dropna().astype(str).loc[lambda s: ~s.isin(["--", "", "nan", "None"])].shape[0]
        )

    # Duplicate pair audit (handles comma-separated values in Duplicate id / Duplicates)
    dup_col = "Duplicate id" if "Duplicate id" in dup_df.columns else "Duplicates"
    main_ids = set(df["Issue id"].dropna().astype(str).str.strip())

    raw_pair_rows = len(dup_df)
    directed_valid = 0
    undirected_edges: set[tuple[str, str]] = set()
    multi_target_rows = 0

    for _, row in dup_df.iterrows():
        src = str(row["Issue id"]).strip()
        raw_targets = str(row[dup_col])
        tokens = [t.strip() for t in raw_targets.split(",") if t.strip() and t.strip().lower() != "nan"]
        if len(tokens) > 1:
            multi_target_rows += 1
        for tgt in tokens:
            if src in main_ids and tgt in main_ids and src != tgt:
                directed_valid += 1
                pair = (src, tgt) if src < tgt else (tgt, src)
                undirected_edges.add(pair)

    return {
        "project": name,
        "main_file": main_rel,
        "duplicates_file": dup_rel,
        "rows": n_rows,
        "columns": columns,
        "repeated_issue_ids": repeated_ids,
        "missing_fields": missing_summary,
        "priority_distribution": priority_dist,
        "usable_priority_rows": usable_priority_rows,
        "duplicate_file_rows": raw_pair_rows,
        "duplicate_multi_target_rows": multi_target_rows,
        "valid_directed_pairs_in_main": directed_valid,
        "unique_undirected_pairs_in_main": len(undirected_edges),
    }


def main() -> None:
    results = []
    for name, main_rel, dup_rel in PROJECT_SPECS:
        results.append(audit_project(name, main_rel, dup_rel))

    # Note Mozilla Core absence in cloned repository
    mozilla_note = {
        "project": "mozillacore",
        "available_locally": False,
        "reason": "Core_bugs-combined.csv is present (17,899 rows), but main bug report CSV is hosted externally on Google Drive per mozillacore/README.md.",
    }

    payload = {
        "projects": results,
        "unavailable_projects": [mozilla_note],
    }

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print(f"Wrote dataset audit to {OUTPUT_JSON}")
    for item in results:
        print(
            f"- {item['project']:11s} | rows={item['rows']:6d} | "
            f"usable_priority={item['usable_priority_rows']:6d} | "
            f"desc_complete={item['missing_fields']['Description']['completeness_pct']:5.1f}% | "
            f"unique_dup_pairs={item['unique_undirected_pairs_in_main']:4d}"
        )


if __name__ == "__main__":
    main()

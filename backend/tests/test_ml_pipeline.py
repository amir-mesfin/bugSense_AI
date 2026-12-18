"""Unit tests for ML preprocessing and duplicate similarity helpers."""

from __future__ import annotations

import sys
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer


PROJECT_ROOT = Path(__file__).resolve().parents[2]
ML_SRC = PROJECT_ROOT / "ml" / "src"
if str(ML_SRC) not in sys.path:
    sys.path.insert(0, str(ML_SRC))

from detect_duplicates import find_similar_in_texts  # noqa: E402
from preprocess import UnionFind, clean_text  # noqa: E402
from bootstrap_models import bootstrap_from_seed  # noqa: E402


def test_clean_text_strips_user_agent_boilerplate():
    raw_desc = (
        "User Agent: Mozilla/5.0 (X11; Linux x86_64; rv:73.0) Gecko/20100101 Firefox/73.0\n\n"
        "Steps to reproduce: open urlbar."
    )
    cleaned = clean_text("No suggestions in urlbar", raw_desc)
    assert "User Agent:" not in cleaned
    assert "No suggestions in urlbar" in cleaned
    assert "Steps to reproduce: open urlbar." in cleaned


def test_union_find_groups_transitive_duplicates():
    uf = UnionFind([1, 2, 3, 4])
    uf.union(1, 2)
    uf.union(2, 3)
    assert uf.find(1) == uf.find(3)
    assert uf.find(1) != uf.find(4)


def test_find_similar_in_texts_ranks_closest_match_first():
    corpus = [
        "PDF viewer TypeError info.PDFFormatVersion is undefined",
        "Bookmark toolbar icon spacing misalignment on macOS",
        "Browser crashes when opening Web Console in DevTools",
    ]
    vec = TfidfVectorizer(ngram_range=(1, 2)).fit(corpus)
    matches = find_similar_in_texts(
        "TypeError info.PDFFormatVersion undefined in PDF viewer",
        corpus,
        vec,
        top_k=2,
        min_score=0.05,
    )
    assert len(matches) >= 1
    assert matches[0][0] == 0
    assert matches[0][1] > 0.2


def test_bootstrap_from_seed_creates_loadable_artifacts(tmp_path: Path):
    result = bootstrap_from_seed(artifacts_dir=tmp_path, force=False)
    assert result["skipped"] is False
    assert set(result["built"]) == {"priority_model.joblib", "duplicate_index.joblib"}
    assert (tmp_path / "priority_model.joblib").exists()
    assert (tmp_path / "duplicate_index.joblib").exists()

    # Second run without --force skips existing artifacts
    second = bootstrap_from_seed(artifacts_dir=tmp_path, force=False)
    assert second["skipped"] is True

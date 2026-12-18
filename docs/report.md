# BugSense AI — Technical Report

## 1. Executive Summary
BugSense AI is a human-in-the-loop bug triage and duplicate candidate detection system designed as a modular monolith (React + Tailwind CSS frontend, FastAPI + SQLModel/SQLite backend, Scikit-learn ML modules). Rather than automating destructive issue-tracker actions, the system surfaces interpretable priority recommendations (`P1`–`P5` with class probabilities) and ranked duplicate candidates (with cosine similarity scores) while recording explicit reviewer confirmations, rejections, and overrides.

## 2. Dataset Selection & Audit Findings
We audited eight local project datasets from GitBugs (`https://github.com/av9ash/gitbugs`, arXiv:2504.09651) using `ml/src/audit_dataset.py`:
- **Excluded on evidence:** `vscode` lacks a `Priority` column; `seamonkey` (89.3% `--`) and `thunderbird` (86.9% `--`) lack sufficient labeled priority rows; Apache Jira datasets (`spark`, `hbase`, `hadoop`, `cassandra`) exhibit severe majority-class skew (72.8%–93.1% in a single class) and fewer duplicate pairs; `mozillacore` only bundles duplicate links locally while its main CSV resides externally.
- **Selected (`firefox`):** 24,824 bug reports, 100.0% non-empty summaries, 97.60% non-empty descriptions, 12,650 priority-labeled rows (`P1`–`P5`), and 2,477 unique undirected duplicate pairs (after exploding comma-separated `Duplicate id` entries).

## 3. Methods & Leakage Prevention
- **Leakage-Safe Splitting:** Duplicate links form connected components via Union-Find (`cluster_id`). Using `StratifiedGroupKFold(n_splits=5)` grouped by `cluster_id` guarantees zero duplicate-cluster overlap between the 10,120 training reports and 2,530 test reports.
- **Priority Classifier (`tfidf-logreg-firefox-v1`):** `TfidfVectorizer(ngram_range=(1,2), min_df=3, max_features=30000, sublinear_tf=True)` + `LogisticRegression(class_weight="balanced")`.
- **Duplicate Detector (`tfidf-cosine-firefox-v1`):** `TfidfVectorizer(ngram_range=(1,2), min_df=2, max_features=50000, sublinear_tf=True)` with L2-normalized cosine similarity over SQLite-stored reports.

## 4. Measured Evaluation Results
- **Priority Classification (`n = 2,530` held-out):** Accuracy = `0.6609`, Macro F1 = `0.4889`, Weighted F1 = `0.6694`. Class-level F1: `P5 = 0.9137` (`n=931`), `P3 = 0.5903` (`n=758`), `P1 = 0.5262` (`n=465`), `P2 = 0.4143` (`n=364`), `P4 = 0.0000` (`n=12`).
- **Duplicate Retrieval (`1,000` queries across `24,824` reports):** Recall@1 = `0.2030`, Recall@5 = `0.3750`, Recall@10 = `0.4390`, Precision@5 = `0.0846`, MRR@10 = `0.2760`.

## 5. Limitations & Future Work
1. **Adjacent-tier ambiguity & `P4` rarity:** Adjacent Mozilla priority levels (`P1`/`P2`/`P3`) overlap substantially in text, and `P4` has too few examples (57 total) for reliable learning.
2. **Lexical vs. semantic matching:** TF-IDF struggles when two duplicate reports describe the same root cause using different wording.
3. **Future Work:** Evaluate BM25 or lightweight sentence-embedding bi-encoders on CPU, incorporate component/product metadata if captured at submission time, and calibrate probability thresholds for reviewer confidence indicators.

# Machine Learning Methodology and Evaluation

## 1. Selected Dataset & Leakage Prevention
- **Dataset:** GitBugs `firefox` (`24,824` bug reports, `2,477` unique undirected duplicate pairs).
- **Text Construction (`ml/src/preprocess.py`):** Concatenates `Summary` and `Description`, strips repetitive `User Agent: Mozilla/5.0 ...` boilerplate prefixes, and normalizes whitespace.
- **Leakage-Safe Splitting:** Connected components of duplicate links are computed via Union-Find (`cluster_id`). The `12,650` priority-labeled reports (`P1`–`P5`, excluding `12,174` unassigned `--` rows) are split 80/20 (`10,120` train / `2,530` test) using `StratifiedGroupKFold(n_splits=5)` grouped by `cluster_id`. Zero duplicate clusters cross between train and test.

## 2. Priority Classification Baseline (`ml/src/train_priority.py`)
- **Model version:** `tfidf-logreg-firefox-v1`
- **Features:** `TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_df=0.95, max_features=30000, sublinear_tf=True)`
- **Classifier:** `LogisticRegression(max_iter=1000, class_weight="balanced", random_state=42)`
- **Output:** Predicted label (`P1`–`P5`), confidence score (maximum predicted class probability), and full class probability distribution.

### Measured Held-Out Test Results (`n = 2,530`)
| Metric | Measured Value |
| :--- | ---: |
| Accuracy | **0.6609** (66.09%) |
| Macro F1 | **0.4889** |
| Weighted F1 | **0.6694** |

| Class | Precision | Recall | F1-Score | Support |
| :--- | ---: | ---: | ---: | ---: |
| `P1` | 0.5133 | 0.5398 | 0.5262 | 465 |
| `P2` | 0.3758 | 0.4615 | 0.4143 | 364 |
| `P3` | 0.5895 | 0.5910 | 0.5903 | 758 |
| `P4` | 0.0000 | 0.0000 | 0.0000 | 12 |
| `P5` | 0.9687 | 0.8647 | 0.9137 | 931 |

**Confusion Matrix (rows = true `[P1, P2, P3, P4, P5]`, cols = predicted):**
```
[[251, 101, 102,   1,  10],
 [ 83, 168, 107,   1,   5],
 [143, 156, 448,   0,  11],
 [  1,   6,   5,   0,   0],
 [ 11,  16,  98,   1, 805]]
```

## 3. Duplicate Candidate Retrieval Baseline (`ml/src/detect_duplicates.py`)
- **Model version:** `tfidf-cosine-firefox-v1`
- **Features:** `TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_df=0.95, max_features=50000, sublinear_tf=True)` over all `24,824` Firefox reports.
- **Similarity Scoring:** L2-normalized TF-IDF cosine similarity returning top-$k$ ranked candidate matches.

### Measured Retrieval Results (`1,000` duplicate-bearing queries across `24,824` reports)
| Metric | Measured Value |
| :--- | ---: |
| Recall@1 | **0.2030** (20.3%) |
| Recall@5 | **0.3750** (37.5%) |
| Recall@10 | **0.4390** (43.9%) |
| Precision@5 | **0.0846** |
| MRR@10 | **0.2760** |

*(Note: Because most duplicate-bearing issues have only 1–2 true duplicates in the corpus, the theoretical upper bound on Precision@5 is typically ~0.20–0.40.)*

## 4. Limitations & Responsible Interpretation
1. **Priority ≠ Severity:** Predictions reflect Mozilla Firefox triage conventions (`P1` highest to `P5` lowest), not software defect severity.
2. **Severe `P4` sparsity:** Only 57 `P4` samples exist across the entire dataset (12 in test), resulting in `0.00` F1 for `P4`. Predictions adjacent to `P1`/`P2`/`P3` frequently overlap because adjacent triage tiers are inherently subjective.
3. **Lexical matching limits:** TF-IDF cosine similarity captures shared keywords and error tokens well (e.g., intermittent test names or `TypeError` signatures) but misses paraphrases that use different terminology for the same underlying defect.
4. **Similarity is not certainty:** High cosine similarity indicates lexical overlap only; a human reviewer must confirm or reject every duplicate suggestion.

# Dataset Audit and Selection Analysis

**Source:** GitBugs repository (`https://github.com/av9ash/gitbugs`, arXiv:2504.09651)  
**Audit script:** `ml/src/audit_dataset.py`  
**Audit output:** `ml/artifacts/dataset_audit.json`

## 1. Cross-Project Audit Summary

Eight project archives are directly present in the cloned repository; a ninth (`mozillacore`) only includes `Core_bugs-combined.csv` (17,899 rows) while its main bug report CSV is hosted externally on Google Drive and was not bundled locally.

| Project | Rows | Repeated Issue IDs | Summary Complete | Description Complete | Usable Priority Rows | Unique Duplicate Pairs (Both in Main CSV) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `firefox` | 24,824 | 0 | 100.0% | 97.60% | 12,650 (excl. `--`) | 2,477 |
| `thunderbird` | 15,192 | 0 | 100.0% | 98.81% | 1,992 (excl. `--`) | 1,975 |
| `seamonkey` | 1,076 | 0 | 100.0% | 99.81% | 115 (excl. `--`) | 46 |
| `spark` | 20,275 | 0 | 100.0% | 70.83% | 20,275 | 269 |
| `hbase` | 5,403 | 0 | 100.0% | 84.88% | 5,403 | 61 |
| `hadoop` | 2,503 | 0 | 100.0% | 94.29% | 2,503 | 66 |
| `cassandra` | 4,612 | 0 | 100.0% | 97.48% | 4,612 | 164 |
| `vscode` | 32,829 | 1 | 100.0% | 99.29% | 0 (no `Priority` col) | 0 (ID format mismatch / unlinked) |

## 2. Schema & Data Quality Findings

1. **No independent `Severity` column exists** in any of the audited CSVs (`Summary`, `Issue id`, `Status`, `Priority`, `Resolution`, `Created`, `Resolved`, `Description`, plus `Affects Version/s` in Apache Jira projects; `vscode` lacks `Priority` and `Status`). Per project scope, BugSense AI predicts **Priority only** and does not invent or rename priority as severity.
2. **Unassigned priorities (`--`) in Mozilla Bugzilla projects:** `firefox` has 12,174 `--` rows (49.0%), `thunderbird` has 13,200 `--` rows (86.9%), and `seamonkey` has 961 `--` rows (89.3%).
3. **Severe class imbalance in Jira projects:**
   - `spark`: `Major` = 15,148 (74.7%), `Minor` = 4,182 (20.6%), `Trivial` = 482, `Critical` = 237, `Blocker` = 226. Also 29.2% of Spark descriptions are empty.
   - `hbase`: `Major` = 3,932 (72.8%), `Minor` = 1,084, `Critical` = 183, `Trivial` = 116, `Blocker` = 88.
   - `cassandra`: `Normal` = 4,293 (93.1%), `Low` = 193, `Urgent` = 68, `High` = 58.
4. **Comma-separated duplicate targets:** In `*-combined.csv`, `Duplicate id` frequently contains comma-separated IDs (e.g., 573 multi-target rows in `Firefox_bugs-combined.csv`). Naive integer parsing drops multi-target pairs; exploding on `,` recovers 4,954 valid directed links (2,477 unique undirected duplicate pairs) where both endpoints appear in `Firefox_bugs.csv`.

## 3. Evidence-Based Subset Selection: `firefox`

We select **`firefox`** (`Firefox_bugs.csv` + `Firefox_bugs-combined.csv`) as the primary dataset for both ML baselines because:
- It has the **largest number of verified in-corpus duplicate pairs** (`2,477` unique undirected pairs) for honest retrieval evaluation.
- It has **12,650 priority-labeled reports** (`P5`: 4,654, `P3`: 3,791, `P1`: 2,325, `P2`: 1,823, `P4`: 57) with much stronger class representation across `P1/P2/P3/P5` than Apache Jira projects.
- It has **97.60% non-empty descriptions** and **0 repeated `Issue id`s**.

### Explicit Limitations of the Selected Subset
- **Rarity of `P4`:** Only 57 `P4` reports exist in `Firefox_bugs.csv` (0.45% of labeled rows), making `P4` very hard to predict reliably and lowering macro-averaged F1.
- **Unassigned `--` records:** 12,174 reports have `Priority == "--"`. These are excluded from supervised priority training/evaluation (never relabeled), while still remaining valid searchable bug reports in the duplicate detection corpus.
- **Noisy Mozilla templates:** Many descriptions begin with boilerplate (`User Agent: Mozilla/5.0 ...`, `Steps to reproduce:`, `Actual results:`). Preprocessing must avoid leaking metadata while preserving technical error text.
- **Duplicate-pair leakage risk:** Multiple reports can belong to the same connected component of duplicate links. Splitting randomly by row risks putting one report in train and its duplicate in test; therefore, preprocessing uses **group-aware splitting by duplicate connected component** so all reports in a duplicate cluster stay in the same split.

# Testing and Verification Report

## 1. Automated Backend & ML Tests (`pytest`)
Command executed from project root:
```bash
.venv/bin/python -m pytest backend/tests -v
```
Result: **11 passed in ~2.2s**

| Test Case | Scope | Result |
| :--- | :--- | :--- |
| `test_health_endpoint_reports_status` | `GET /api/health` DB & ML model readiness | Passed |
| `test_priority_prediction_real_model` | `POST /api/ai/priority` with trained artifact | Passed |
| `test_unavailable_ml_artifacts_return_clear_messages` | Graceful fallback when `.joblib` missing | Passed |
| `test_create_bug_duplicate_detection_and_human_review_flow` | `POST /api/bugs` -> duplicate candidate -> `POST /api/duplicates/{id}/review` -> `PATCH /api/bugs/{id}` -> `GET /api/dashboard/stats` | Passed |
| `test_list_bugs_filtering_and_404` | `GET /api/bugs?search=...` & `404` on unknown ID | Passed |
| `test_patch_bug_status_and_clear_priority_undo_flow` | `PATCH /api/bugs/{id}` status-only update & `priority: null` undo clearing | Passed |
| `test_duplicate_search_and_review_reset_and_filters` | `POST /api/ai/duplicates` exclusion, compound `GET /api/bugs` filters, duplicate `pending` reset & `404` | Passed |
| `test_clean_text_strips_user_agent_boilerplate` | `ml/src/preprocess.py` text cleaning | Passed |
| `test_union_find_groups_transitive_duplicates` | `ml/src/preprocess.py` duplicate cluster grouping | Passed |
| `test_find_similar_in_texts_ranks_closest_match_first` | `ml/src/detect_duplicates.py` ranking | Passed |
| `test_bootstrap_from_seed_creates_loadable_artifacts` | `ml/src/bootstrap_models.py` seed-based artifact bootstrap & skip guard | Passed |

## 2. Live API & Startup Seeding Verification
Started FastAPI with `uvicorn app.main:app --host 127.0.0.1 --port 8011` and verified:
- `GET /api/health`: `status="ok"`, `database="connected"`, `bug_count=991` (auto-seeded from `ml/artifacts/seed_bugs.json`), `priority_model.available=True`, `duplicate_index.available=True`.
- `POST /api/bugs`: Created bug `#992`, predicted `P1` (`0.4259`), and matched seeded Firefox candidates (`FF-1617126`, `FF-1614077`).
- `GET /api/dashboard/stats`: Returned `total_bugs=992`, `user_submitted_bugs=1`.

## 3. Frontend Production Build Check
Command executed in `frontend/`:
```bash
npm run build
```
Result: **Built cleanly in 3.47s** (`vite v6.4.6`, `1595 modules transformed`, outputs `dist/index.html`, `dist/assets/index-BHRgyQWc.css`, `dist/assets/index-BwoC8xMz.js`).

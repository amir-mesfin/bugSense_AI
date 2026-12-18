# BugSense AI — System Architecture

## 1. Modular Monolith Overview
BugSense AI separates presentation, REST API orchestration, domain persistence, and ML inference into clean modules inside one repository and deployable backend process.

```
React + Tailwind CSS UI (Vite)
        │  HTTP / JSON (REST)
        ▼
FastAPI API Routers (/api/health, /api/bugs, /api/ai, /api/dashboard, /api/duplicates)
        │
        ├──► Application Services
        │      ├── priority_service.py   (loads TF-IDF + LogisticRegression artifact)
        │      └── duplicate_service.py  (loads TF-IDF vectorizer + corpus matrix + live DB bugs)
        │
        └──► SQLModel / SQLite Persistence (bugsense.db)
               ├── BugReport
               └── DuplicateCandidate
```

## 2. Data Model (SQLite via SQLModel)
- **`BugReport`**:
  - `id`: integer primary key
  - `external_issue_id`: optional string (populated when seeded from GitBugs Firefox reports)
  - `title`: string (required)
  - `description`: text (required/default empty string)
  - `priority`: optional string (`P1`–`P5` or `Unassigned`)
  - `predicted_priority`: optional string
  - `prediction_confidence`: optional float
  - `prediction_model_version`: optional string
  - `status`: string (`Open`, `Triaged`, `Confirmed Duplicate`, `Closed`, etc.)
  - `is_seeded`: boolean (distinguishes historical corpus records from user-submitted reports)
  - `created_at`, `updated_at`: UTC timestamps
- **`DuplicateCandidate`**:
  - `id`: integer primary key
  - `source_bug_id`: FK -> `BugReport.id`
  - `candidate_bug_id`: FK -> `BugReport.id`
  - `similarity_score`: float (`0.0`–`1.0`)
  - `review_decision`: string (`pending`, `confirmed`, `rejected`)
  - `reviewer_note`: optional string
  - `reviewed_at`: optional UTC timestamp

## 3. ML Artifact Integration
- Offline training scripts in `ml/src/` read audited data from `ml/data/raw/gitbugs`, write leakage-safe splits to `ml/data/processed/`, evaluate on held-out test sets, and export `priority_model.joblib`, `duplicate_index.joblib`, and `metrics.json` to `ml/artifacts/`.
- On startup (or lazy load), `priority_service.py` and `duplicate_service.py` load the artifacts. If artifacts are absent, endpoints return an explicit `available: false` / descriptive message rather than crashing or fabricating predictions.
- When searching duplicates, `duplicate_service.py` scores against both the indexed corpus and newly submitted reports stored in SQLite so newly created reports become searchable immediately.

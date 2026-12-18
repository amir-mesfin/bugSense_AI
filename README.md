# BugSense AI

**AI-Powered Bug Triage and Duplicate Issue Detection**  
A modular monolith web application built with **FastAPI**, **SQLModel (SQLite)**, **Scikit-learn**, and **React + Tailwind CSS**. BugSense AI assists human reviewers by estimating bug priority (`P1`–`P5`) and ranking potential duplicate reports using TF-IDF cosine similarity—without automatically closing, merging, or reassigning issues.

## Project Structure

```
BugSense AI/
├── backend/
│   ├── app/
│   │   ├── api/              # bugs.py, predictions.py, duplicates.py, dashboard.py
│   │   ├── core/             # config.py
│   │   ├── models/           # bug.py (SQLModel tables)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # priority_service.py, duplicate_service.py
│   │   ├── database.py
│   │   └── main.py
│   ├── tests/                # Pytest API and ML unit tests
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/       # PriorityBadge, ReviewBadge
│       ├── pages/            # SubmitBugPage, BugListPage, DashboardPage
│       └── services/         # api.js
├── ml/
│   ├── data/                 # raw/ and processed/ (excluded from git)
│   ├── src/                  # audit_dataset.py, preprocess.py, train_priority.py,
│   │                         # detect_duplicates.py, evaluate.py
│   └── artifacts/            # dataset_audit.json, evaluation_metrics.json,
│                             # seed_bugs.json, *.joblib models
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   ├── dataset_analysis.md
│   ├── ml_methodology.md
│   ├── testing.md
│   └── report.md
├── .env.example
├── .gitignore
└── README.md
```

## Setup & Installation

### 1. Python Environment (Backend & ML)
```bash
python3 -m venv --system-site-packages .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Data Preparation & Model Training (GitBugs Firefox Subset)
**Quick start (fresh clone without downloading GitBugs):**  
Bootstrap baseline `.joblib` artifacts directly from the tracked `ml/artifacts/seed_bugs.json` (`991` real Firefox reports):
```bash
python ml/src/bootstrap_models.py --if-missing
```

**Full corpus training (24,824 Firefox reports):**  
Place or clone the GitBugs repository (`https://github.com/av9ash/gitbugs`) into `ml/data/raw/gitbugs`, then run:
```bash
python ml/src/audit_dataset.py
python ml/src/preprocess.py
python ml/src/train_priority.py
python ml/src/detect_duplicates.py
python ml/src/evaluate.py
```

### 3. Frontend Setup
```bash
cd frontend
npm install
```

## Running Locally

### Start Backend API (port 8000)
```bash
cd backend
../.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
On first startup, the backend initializes SQLite (`backend/bugsense.db`) and seeds 991 real Firefox bug reports from `ml/artifacts/seed_bugs.json` so duplicate search and the dashboard work immediately.

### Start Frontend UI (port 5173)
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

## Running Tests & Verification

```bash
# Backend & ML unit/integration tests
.venv/bin/python -m pytest backend/tests -v

# Frontend production build check
cd frontend && npm run build
```

## API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | API, SQLite, and ML artifact status |
| `POST` | `/api/bugs` | Create bug report + run priority & duplicate AI |
| `GET` | `/api/bugs` | List/filter bug reports |
| `GET` | `/api/bugs/{id}` | Retrieve bug report and duplicate candidates |
| `PATCH` | `/api/bugs/{id}` | Human priority override and status update |
| `POST` | `/api/ai/priority` | Predict priority (`P1`–`P5`) with probabilities |
| `POST` | `/api/ai/duplicates` | Search ranked duplicate candidates |
| `POST` | `/api/duplicates/{id}/review` | Confirm or reject a duplicate candidate |
| `GET` | `/api/dashboard/stats` | Live DB statistics and held-out ML metrics |

## Known Limitations
- **Priority ≠ Severity:** Trained on Firefox `P1`–`P5` triage labels; does not predict software severity.
- **`P4` Sparsity:** Only 57 `P4` samples exist in the Firefox subset (`0.00` F1 on 12 test rows).
- **Lexical Similarity Only:** TF-IDF cosine similarity detects shared terms and error messages, not semantic paraphrases, and similarity never guarantees duplication.

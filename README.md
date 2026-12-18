# BugSense AI

**AI-Powered Bug Triage and Duplicate Issue Detection**  
A modular monolith web application built with **FastAPI**, **SQLModel (SQLite)**, **Scikit-learn**, and **React + Vite**. BugSense AI assists human reviewers through a single triage loop—estimating bug priority (`P1`–`P5`) and ranking potential duplicate reports using TF-IDF cosine similarity—without automatically closing, merging, or reassigning issues.

## Project Structure

```text
BugSense AI/
├── .github/workflows/ci.yml      # GitHub Actions CI (backend pytest + frontend build)
├── backend/
│   ├── app/
│   │   ├── api/                  # bugs.py, predictions.py, duplicates.py, dashboard.py
│   │   ├── core/                 # config.py (CORS, SQLite, ML artifact paths)
│   │   ├── models/               # bug.py (SQLModel tables)
│   │   ├── schemas/              # Pydantic request/response schemas
│   │   ├── services/             # priority_service.py, duplicate_service.py
│   │   ├── database.py           # SQLite engine & 991-report Firefox startup seed
│   │   └── main.py               # FastAPI entrypoint
│   ├── tests/                    # Pytest API and ML unit/integration tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/           # AppShell, PageHeader, QueueRow, DuplicatePair, ui
│   │   ├── constants/            # triage.js (priority & state options)
│   │   ├── pages/                # DashboardPage, ReviewQueuePage, DuplicatesPage,
│   │   │                         # AllReportsPage, NewReportPage, ReportDetailPage,
│   │   │                         # ModelPage, HowItWorksPage
│   │   ├── services/             # api.js (REST client using VITE_API_BASE_URL)
│   │   └── styles/               # tokens.css (dark/light themes), components.css
│   ├── package.json
│   ├── vercel.json               # Vercel SPA build & rewrite config
│   └── vite.config.js
├── ml/
│   ├── data/                     # raw/ and processed/ (excluded from git)
│   ├── notebooks/                # BugSense_ML_Analysis_and_Presentation.ipynb
│   ├── src/                      # audit_dataset.py, preprocess.py, train_priority.py,
│   │                             # detect_duplicates.py, evaluate.py, bootstrap_models.py
│   └── artifacts/                # dataset_audit.json, evaluation_metrics.json,
│                                 # seed_bugs.json, *.joblib models (gitignored)
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   ├── dataset_analysis.md
│   ├── ml_methodology.md
│   ├── testing.md
│   ├── report.md
│   └── boards/                   # Standalone architecture & ML HTML boards
├── render.yaml                   # Render Web Service blueprint for backend + ML
├── .env.example
├── .gitignore
└── README.md
```

## Setup & Installation (Local)

### 1. Python Environment (Backend & ML)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Data Preparation & Model Artifacts (GitBugs Firefox Subset)
**Quick start (fresh clone without downloading raw GitBugs data):**  
Bootstrap baseline `.joblib` artifacts directly from the tracked `ml/artifacts/seed_bugs.json` (`991` real Firefox reports):
```bash
python ml/src/bootstrap_models.py --if-missing
```

**Full corpus training (`24,824` Firefox reports):**  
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

### Start Backend API (port `8000`)
```bash
cd backend
../.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
On first startup, the backend initializes SQLite (`backend/bugsense.db`) and seeds `991` real Firefox bug reports from `ml/artifacts/seed_bugs.json` so duplicate search and the dashboard work immediately.

### Start Frontend UI (port `5173`)
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### Open the ML Analysis Notebook (Optional)
```bash
.venv/bin/python -m jupyter lab "ml/notebooks/BugSense_ML_Analysis_and_Presentation.ipynb"
```

## Deployment (Render + Vercel)

BugSense AI deploys cleanly as two linked services: **Render** hosts the FastAPI + Scikit-learn backend, and **Vercel** hosts the React + Vite frontend.

### 1. Deploy Backend + ML on Render
You can either connect the repo as a **Blueprint** using [`render.yaml`](render.yaml) or create a **Web Service** manually with:
- **Root Directory:** `.` *(leave at repository root so `backend/` can load `ml/artifacts/`)*
- **Runtime:** `Python 3`
- **Build Command:**
  ```bash
  pip install -r backend/requirements.txt && python ml/src/bootstrap_models.py --if-missing
  ```
- **Start Command:**
  ```bash
  cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT
  ```
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  | Key | Value |
  | :--- | :--- |
  | `PYTHON_VERSION` | `3.12.8` |
  | `APP_NAME` | `BugSense AI` |
  | `SEED_ON_STARTUP` | `true` |
  | `CORS_ORIGINS` | `https://<your-project>.vercel.app,http://localhost:5173` |
  | `CORS_ORIGIN_REGEX` | `https://.*\.vercel\.app` |

> **Note on Render free tier:** Render's free filesystem resets on redeploys/restarts, so SQLite automatically re-seeds the `991` Firefox reports on startup (`SEED_ON_STARTUP=true`) while `bootstrap_models.py --if-missing` rebuilds the `.joblib` models during every deploy build.

### 2. Deploy Frontend on Vercel
1. Import the repository in **Vercel** (`Add New → Project`).
2. Set **Root Directory** to `frontend` (Vercel automatically picks up [`frontend/vercel.json`](frontend/vercel.json) with Vite build settings and SPA rewrites).
3. Add the environment variable:
   | Key | Value |
   | :--- | :--- |
   | `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com` *(no trailing slash needed)* |
4. Deploy. Once live, add your exact Vercel production URL to `CORS_ORIGINS` on Render if you prefer strict origin allowlisting without `CORS_ORIGIN_REGEX`.

## Running Tests & Verification

```bash
# Backend & ML unit/integration tests (11 tests)
.venv/bin/python -m pytest backend/tests -v

# Frontend production build check
cd frontend && npm run build
```

## API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Root service status & links (`/api/health`, `/docs`) |
| `GET` | `/api/health` | API, SQLite, and ML artifact status |
| `POST` | `/api/bugs` | Create bug report + run priority & duplicate AI |
| `GET` | `/api/bugs` | List/filter bug reports |
| `GET` | `/api/bugs/{id}` | Retrieve bug report and duplicate candidates |
| `PATCH` | `/api/bugs/{id}` | Human priority override, undo (`priority: null`), and state update |
| `POST` | `/api/ai/priority` | Predict priority (`P1`–`P5`) with probabilities |
| `POST` | `/api/ai/duplicates` | Search ranked duplicate candidates |
| `POST` | `/api/duplicates/{id}/review` | Confirm, reject, or reset a duplicate candidate |
| `GET` | `/api/dashboard/stats` | Live DB statistics and held-out ML metrics |

## Known Limitations
- **Priority ≠ Severity:** Trained on Firefox `P1`–`P5` triage labels; does not predict software severity.
- **`P4` Sparsity:** Only `57` `P4` samples exist in the Firefox subset (`0.00` F1 on `12` test rows).
- **Lexical Similarity Only:** TF-IDF cosine similarity detects shared terms and error messages, not semantic paraphrases, and similarity never guarantees duplication.

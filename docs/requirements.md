# BugSense AI — Requirements Specification

## 1. Purpose
BugSense AI is a modular web-based triage assistant that helps software teams review incoming bug reports by:
1. Storing bug reports (`title`, `description`, optional `status` / `priority`).
2. Predicting a likely priority label (`P1`–`P5` aligned with the audited Firefox GitBugs dataset) with class probability estimates and model version metadata.
3. Retrieving ranked duplicate candidate bug reports with cosine similarity scores (explicitly framed as recommendations, never automatic decisions).
4. Providing a triage dashboard calculated from persisted database records.
5. Allowing human reviewers to confirm or reject suggested duplicate matches and override/correct predicted priorities.

## 2. Functional Requirements
- **FR-1 Bug Report Management**: Users can submit a new bug report (`POST /api/bugs`), list existing reports with filtering/pagination (`GET /api/bugs`), and inspect an individual report (`GET /api/bugs/{id}`).
- **FR-2 Priority Prediction**: Users or the submission workflow can request priority prediction (`POST /api/ai/priority`) returning `predicted_priority`, `confidence`, `probabilities`, `model_version`, and availability status.
- **FR-3 Duplicate Candidate Detection**: Users or the submission workflow can search similar existing bug reports (`POST /api/ai/duplicates`), returning ranked matches (`bug_id`, `external_issue_id`, `title`, `similarity_score`, `priority`, `status`, `review_status`) without claiming certainty.
- **FR-4 Human-in-the-Loop Review**: Reviewers can confirm or reject a duplicate candidate (`POST /api/duplicates/{id}/review`) and correct/update a report's priority or triage status (`PATCH /api/bugs/{id}` or review endpoint).
- **FR-5 Triage Dashboard**: `GET /api/dashboard/stats` returns totals, priority distribution, status distribution, and duplicate review counts computed directly from SQLite.
- **FR-6 Health Check**: `GET /api/health` reports API health and whether ML artifacts are loaded.

## 3. Non-Functional & Scope Boundaries
- Modular monolith: React + Tailwind CSS frontend communicating with FastAPI REST API; FastAPI loads Scikit-learn `.joblib` artifacts in-process and stores data in SQLite via SQLModel.
- Out of scope: automatic closing/merging/assignment, Jira/GitHub sync, enterprise auth/RBAC, separate ML microservices, transformer fine-tuning.
- Severity is **not** predicted separately because the audited GitBugs dataset does not include an independent severity column.

"""Integration and unit tests for BugSense AI backend routes and ML services."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.services.duplicate_service import DuplicateService
from app.services.priority_service import PriorityService


def test_health_endpoint_reports_status(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert data["priority_model"]["available"] is True
    assert data["duplicate_index"]["available"] is True


def test_priority_prediction_real_model(client: TestClient):
    resp = client.post(
        "/api/ai/priority",
        json={
            "title": "Browser crashes with segmentation fault on opening DevTools",
            "description": "Steps to reproduce: open DevTools inspector on Linux Wayland and reload.",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["available"] is True
    assert data["predicted_priority"] in {"P1", "P2", "P3", "P4", "P5"}
    assert 0.0 <= data["confidence"] <= 1.0
    assert abs(sum(data["probabilities"].values()) - 1.0) < 0.02
    assert data["model_version"] == "tfidf-logreg-firefox-v1"


def test_unavailable_ml_artifacts_return_clear_messages(tmp_path: Path):
    missing_priority = PriorityService(artifact_path=tmp_path / "missing_priority.joblib")
    pred = missing_priority.predict("Crash on startup", "Fails immediately")
    assert pred.available is False
    assert "not found" in (pred.message or "").lower()

    missing_dup = DuplicateService(artifact_path=tmp_path / "missing_dup.joblib")
    status = missing_dup.status()
    assert status["available"] is False
    assert "not found" in (status["details"] or "").lower()


def test_create_bug_duplicate_detection_and_human_review_flow(client: TestClient):
    # 1. Seed an initial report via POST /api/bugs
    first = client.post(
        "/api/bugs",
        json={
            "title": "Address bar does not truncate long subdomain origins correctly",
            "description": "Visiting a very long subdomain URL causes origin elision overflow in urlbar.",
        },
    )
    assert first.status_code == 201
    first_data = first.json()
    assert first_data["predicted_priority"] in {"P1", "P2", "P3", "P4", "P5"}

    # 2. Submit a similar second bug report and expect the first to appear as a duplicate candidate
    second = client.post(
        "/api/bugs",
        json={
            "title": "URL address bar elides long subdomain origins improperly",
            "description": "Long subdomain URL triggers origin truncation bug in address bar.",
        },
    )
    assert second.status_code == 201
    second_data = second.json()
    assert len(second_data["duplicate_candidates"]) >= 1
    top_cand = second_data["duplicate_candidates"][0]
    assert top_cand["candidate_bug_id"] == first_data["id"]
    assert top_cand["review_decision"] == "pending"
    assert top_cand["similarity_score"] > 0.1

    # 3. Confirm the duplicate candidate as a human reviewer
    review_resp = client.post(
        f"/api/duplicates/{top_cand['id']}/review",
        json={"decision": "confirmed", "reviewer_note": "Same urlbar elision issue"},
    )
    assert review_resp.status_code == 200
    assert review_resp.json()["review_decision"] == "confirmed"
    assert review_resp.json()["reviewed_at"] is not None

    # 4. Override predicted priority via human review
    patch_resp = client.patch(
        f"/api/bugs/{second_data['id']}",
        json={"priority": "P2", "status": "Triaged"},
    )
    assert patch_resp.status_code == 200
    patched = patch_resp.json()
    assert patched["priority"] == "P2"
    assert patched["priority_reviewed"] is True
    assert patched["status"] == "Triaged"

    # 5. Verify dashboard stats reflect the stored DB state accurately
    stats_resp = client.get("/api/dashboard/stats")
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["total_bugs"] == 2
    assert stats["user_submitted_bugs"] == 2
    assert stats["human_reviewed_priorities"] == 1
    assert stats["duplicate_reviews"]["confirmed"] == 1
    assert stats["duplicate_reviews"]["total_candidates"] >= 1


def test_list_bugs_filtering_and_404(client: TestClient):
    client.post(
        "/api/bugs",
        json={"title": "PDF viewer TypeError when header is invalid", "description": "Console error"},
    )
    client.post(
        "/api/bugs",
        json={"title": "Tab middle-click closes unsaved form page", "description": "Data loss"},
    )

    list_resp = client.get("/api/bugs", params={"search": "PDF"})
    assert list_resp.status_code == 200
    body = list_resp.json()
    assert body["total"] == 1
    assert "PDF" in body["items"][0]["title"]

    missing_resp = client.get("/api/bugs/999999")
    assert missing_resp.status_code == 404

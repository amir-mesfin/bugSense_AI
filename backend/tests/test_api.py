"""Integration and unit tests for BugSense AI backend routes and ML services."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.services.duplicate_service import DuplicateService
from app.services.priority_service import PriorityService


def test_health_endpoint_reports_status(client: TestClient):
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert root_resp.json()["health"] == "/api/health"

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


def test_patch_bug_status_and_clear_priority_undo_flow(client: TestClient):
    created = client.post(
        "/api/bugs",
        json={
            "title": "Settings tab freezes when clearing site data",
            "description": "Clicking Clear Data blocks the main thread.",
            "run_ai": False,
        },
    ).json()
    bug_id = created["id"]

    # Update status only without setting priority
    status_only = client.patch(f"/api/bugs/{bug_id}", json={"status": "Triaged"}).json()
    assert status_only["status"] == "Triaged"
    assert status_only["priority"] is None
    assert status_only["priority_reviewed"] is False

    # Assign priority, then undo back to priority=None
    assigned = client.patch(f"/api/bugs/{bug_id}", json={"priority": "P2"}).json()
    assert assigned["priority"] == "P2"
    assert assigned["priority_reviewed"] is True

    undone = client.patch(
        f"/api/bugs/{bug_id}",
        json={"priority": None, "status": "Open", "priority_reviewed": False},
    ).json()
    assert undone["priority"] is None
    assert undone["priority_reviewed"] is False
    assert undone["status"] == "Open"


def test_duplicate_search_and_review_reset_and_filters(client: TestClient):
    first = client.post(
        "/api/bugs",
        json={
            "title": "PDF viewer throws TypeError on malformed header",
            "description": "Console logs TypeError: info.PDFFormatVersion is undefined",
        },
    ).json()
    second = client.post(
        "/api/bugs",
        json={
            "title": "PDF viewer throws TypeError when PDF header is invalid",
            "description": "TypeError: info.PDFFormatVersion is undefined in console",
        },
    ).json()

    # Ad-hoc duplicate search respects exclude_bug_id
    dup_resp = client.post(
        "/api/ai/duplicates",
        json={
            "title": second["title"],
            "description": second["description"],
            "top_k": 5,
            "min_score": 0.05,
            "exclude_bug_id": second["id"],
        },
    )
    assert dup_resp.status_code == 200
    matches = dup_resp.json()["matches"]
    assert all(m["bug_id"] != second["id"] for m in matches)
    assert any(m["bug_id"] == first["id"] for m in matches)

    # Filter unassigned + submitted + status
    unassigned = client.get(
        "/api/bugs",
        params={"source": "submitted", "priority": "Unassigned", "status": "Open"},
    ).json()
    assert unassigned["total"] == 2

    # Reset duplicate candidate back to pending clears reviewed_at; missing returns 404
    cand_id = second["duplicate_candidates"][0]["id"]
    client.post(f"/api/duplicates/{cand_id}/review", json={"decision": "rejected"})
    reset_resp = client.post(f"/api/duplicates/{cand_id}/review", json={"decision": "pending"})
    assert reset_resp.status_code == 200
    assert reset_resp.json()["review_decision"] == "pending"
    assert reset_resp.json()["reviewed_at"] is None

    assert (
        client.post("/api/duplicates/999999/review", json={"decision": "confirmed"}).status_code
        == 404
    )

"""SQLite + SQLModel database engine, session dependency, and seeding."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Generator

from sqlmodel import Session, SQLModel, create_engine, select

from app.core.config import settings
from app.models.bug import BugReport, DuplicateCandidate  # noqa: F401


def _build_engine():
    connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
    return create_engine(settings.database_url, echo=False, connect_args=connect_args)


engine = _build_engine()


def init_db() -> None:
    """Create database tables if they do not exist."""
    SQLModel.metadata.create_all(engine)


def seed_initial_bugs(session: Session, seed_path: Path | None = None) -> int:
    """Seed initial GitBugs Firefox sample records if database is empty."""
    existing = session.exec(select(BugReport.id).limit(1)).first()
    if existing is not None:
        return 0

    path = seed_path or (settings.ml_artifacts_dir / "seed_bugs.json")
    if not path.exists():
        return 0

    records = json.loads(path.read_text(encoding="utf-8"))
    bugs = [
        BugReport(
            external_issue_id=item.get("external_issue_id"),
            title=item["title"],
            description=item.get("description") or "",
            priority=item.get("priority"),
            status=item.get("status") or "NEW",
            is_seeded=True,
        )
        for item in records
    ]
    session.add_all(bugs)
    session.commit()
    return len(bugs)


def get_session() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a SQLModel session."""
    with Session(engine) as session:
        yield session

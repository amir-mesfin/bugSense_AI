"""FastAPI entrypoint for the BugSense AI modular monolith."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.api import bugs, dashboard, duplicates, predictions
from app.core.config import settings
from app.database import engine, init_db, seed_initial_bugs


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    if settings.seed_on_startup:
        with Session(engine) as session:
            seed_initial_bugs(session)
    yield


def create_app(enable_lifespan: bool = True) -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        description="AI-Powered Bug Triage and Duplicate Issue Detection REST API",
        version="0.1.0",
        lifespan=lifespan if enable_lifespan else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/", tags=["dashboard"])
    def root() -> dict[str, str]:
        return {
            "status": "ok",
            "service": settings.app_name,
            "health": "/api/health",
            "docs": "/docs",
        }

    app.include_router(dashboard.router)
    app.include_router(bugs.router)
    app.include_router(predictions.router)
    app.include_router(duplicates.router)
    return app


app = create_app()

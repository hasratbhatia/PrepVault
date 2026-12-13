from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import get_settings
from app.core.database import close_mongo_client, ensure_indexes, get_db
from app.core.rate_limit import limiter
from app.routers import admin, analytics, auth, coding, interviews, learning, profile, resumes, study_plan
from app.seeds.seed_data import seed_database

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize MongoDB indexes and seed default catalog/accounts on startup."""
    try:
        db = get_db()
        ensure_indexes(db)
        seed_database(db)
        logger.info("MongoDB indexes ensured and seed verified.")
    except Exception as exc:
        logger.warning("Startup DB initialization skipped/deferred: %s", exc)
    yield
    close_mongo_client()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description="PrepVault (AI Prep Studio) — Multi-Domain AI Interview Preparation Platform",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.API_V1_PREFIX
    app.include_router(auth.router, prefix=prefix)
    app.include_router(profile.router, prefix=prefix)
    app.include_router(interviews.router, prefix=prefix)
    app.include_router(coding.router, prefix=prefix)
    app.include_router(learning.router, prefix=prefix)
    app.include_router(resumes.router, prefix=prefix)
    app.include_router(study_plan.router, prefix=prefix)
    app.include_router(analytics.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)

    @app.get("/health", tags=["Health"])
    @app.get(f"{prefix}/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        db_status = "connected"
        try:
            get_db().command("ping")
        except Exception:
            db_status = "unavailable"
        return {
            "status": "ok",
            "app": settings.APP_NAME,
            "database": db_status,
        }

    return app


app = create_app()

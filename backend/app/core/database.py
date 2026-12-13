from datetime import datetime, timezone
from typing import Any, Optional
import uuid
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

from app.core.config import get_settings

_client: Optional[MongoClient] = None


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def new_id() -> str:
    """Generate a UUID4 string identifier for MongoDB documents."""
    return str(uuid.uuid4())


def serialize_doc(doc: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Convert MongoDB document `_id` to `id` cleanly without mutating input."""
    if doc is None:
        return None
    copied = dict(doc)
    if "_id" in copied:
        copied.setdefault("id", str(copied.pop("_id")))
    return copied


def get_mongo_client() -> MongoClient:
    """Return singleton PyMongo client."""
    global _client
    if _client is None:
        settings = get_settings()
        _client = MongoClient(
            settings.MONGODB_URI,
            serverSelectionTimeoutMS=5000,
            tz_aware=True,
        )
    return _client


def close_mongo_client() -> None:
    """Close singleton PyMongo client on shutdown."""
    global _client
    if _client is not None:
        _client.close()
        _client = None


def get_db() -> Database:
    """FastAPI dependency returning the configured MongoDB database handle."""
    settings = get_settings()
    return get_mongo_client()[settings.MONGODB_DB_NAME]


def ensure_indexes(db: Database) -> None:
    """Create indexes across all PrepVault MongoDB collections."""
    # Users & Profiles & Admins
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("role", ASCENDING), ("is_active", ASCENDING)])
    db.student_profiles.create_index([("user_id", ASCENDING)], unique=True)
    db.professional_profiles.create_index([("user_id", ASCENDING)], unique=True)
    db.admins.create_index([("email", ASCENDING)], unique=True)

    # Catalog & Content
    db.job_roles.create_index([("slug", ASCENDING)], unique=True)
    db.skills.create_index([("slug", ASCENDING)], unique=True)
    db.questions.create_index([("mode", ASCENDING), ("difficulty", ASCENDING)])
    db.questions.create_index([("domain", ASCENDING), ("audience", ASCENDING)])
    db.coding_problems.create_index([("slug", ASCENDING)], unique=True)
    db.coding_problems.create_index([("difficulty", ASCENDING), ("topic", ASCENDING)])

    # Interviews & Evaluations
    db.interview_sessions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.interview_questions.create_index([("session_id", ASCENDING), ("sequence_number", ASCENDING)])
    db.answers.create_index([("interview_question_id", ASCENDING)], unique=True)
    db.answers.create_index([("user_id", ASCENDING), ("submitted_at", DESCENDING)])
    db.evaluations.create_index([("answer_id", ASCENDING)], unique=True)
    db.evaluations.create_index([("user_id", ASCENDING), ("evaluated_at", DESCENDING)])
    db.coding_submissions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.coding_submissions.create_index([("problem_id", ASCENDING)])

    # Resume, Study Plans, Recommendations, Progress, Gamification
    db.resume_records.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.study_plans.create_index([("user_id", ASCENDING), ("is_active", ASCENDING)])
    db.recommendations.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    db.progress.create_index([("user_id", ASCENDING), ("topic", ASCENDING)], unique=True)
    db.topic_progress.create_index([("user_id", ASCENDING), ("topic_id", ASCENDING)], unique=True)
    db.topic_progress.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    db.topic_assessments.create_index([("user_id", ASCENDING), ("topic_id", ASCENDING), ("created_at", DESCENDING)])
    db.coding_sessions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.interview_question_history.create_index([("user_id", ASCENDING), ("prompt_hash", ASCENDING)], unique=True)
    db.interview_question_history.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.achievements.create_index([("user_id", ASCENDING), ("badge_code", ASCENDING)], unique=True)
    db.notifications.create_index([("user_id", ASCENDING), ("is_read", ASCENDING), ("created_at", DESCENDING)])

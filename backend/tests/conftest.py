from starlette.requests import Request
import mongomock
import pytest

from app.core.database import ensure_indexes
from app.seeds.seed_data import seed_database


@pytest.fixture()
def mock_db():
    """Provide a fresh isolated mongomock database pre-seeded with catalog & demo accounts."""
    client = mongomock.MongoClient()
    db = client["prepvault_test_db"]
    ensure_indexes(db)
    seed_database(db)
    yield db
    client.close()


@pytest.fixture()
def dummy_request() -> Request:
    """Provide a minimal Starlette Request object for rate-limited auth/AI handlers."""
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/test",
        "headers": [],
        "client": ("127.0.0.1", 50000),
        "server": ("127.0.0.1", 8000),
        "scheme": "http",
    }
    return Request(scope)

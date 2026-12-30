import os
import tempfile

# Set before the app is imported, so tests never touch Maya's real data or the AI.
os.environ["PORTAL_DATA_DIR"] = tempfile.mkdtemp()
os.environ["OLLAMA_URL"] = "http://127.0.0.1:9"
os.environ["PORTAL_HOSTS"] = "testserver"
os.environ["PORTAL_TODAY"] = "2026-12-28"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import Session, SQLModel  # noqa: E402

from app.core.db import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client
    SQLModel.metadata.drop_all(engine)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP TABLE IF EXISTS section_fts")


@pytest.fixture
def session(client):
    with Session(engine) as test_session:
        yield test_session

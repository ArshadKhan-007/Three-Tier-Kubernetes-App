from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    # Exercise the real API and SQLAlchemy against an isolated, temporary DB.
    # The application creates its schema during import.
    database = tmp_path_factory.mktemp("db") / "tasks.sqlite"
    engine = create_engine(
        f"sqlite:///{database}", connect_args={"check_same_thread": False}
    )
    with patch("sqlalchemy.create_engine", return_value=engine):
        from app.main import app
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_create_list_delete(client):
    created = client.post("/api/v1/items", json={"title": "Test task"})
    assert created.status_code == 200
    task = created.json()
    assert task["title"] == "Test task"

    listed = client.get("/api/v1/items")
    assert listed.status_code == 200
    assert task in listed.json()

    deleted = client.delete(f"/api/v1/items/{task['id']}")
    assert deleted.status_code == 200
    assert deleted.json() == {"message": "Task deleted"}
    assert task not in client.get("/api/v1/items").json()


def test_delete_missing_task(client):
    response = client.delete("/api/v1/items/999999")
    assert response.status_code == 404
    assert response.json() == {"detail": "Task not found"}


def test_create_requires_title(client):
    response = client.post("/api/v1/items", json={})
    assert response.status_code == 422

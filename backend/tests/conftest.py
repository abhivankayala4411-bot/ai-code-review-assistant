from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.database import Base, get_db
from app.main import app as fastapi_app


SAMPLE_VULNERABLE_CODE = '''import os

def risky(user_input):
    """Evaluate user input directly."""
    value = eval(user_input)
    try:
        return value
    except:
        return None


def complex_processor(items):
    total = 0
    for item in items:
        if item > 100:
            total += 5
        if item > 90:
            total += 4
        if item > 80:
            total += 3
        if item > 70:
            total += 2
        if item > 60:
            total += 1
        if item < 0:
            total -= 1
        if item == 0:
            total += 0
        if item % 2 == 0:
            total += 1
        if item % 3 == 0:
            total += 1
        if item % 5 == 0:
            total += 1
        if total > 1000:
            total = 1000
        if total < -1000:
            total = -1000
    return total
'''


@pytest.fixture()
def client(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'test.db'}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    fastapi_app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(fastapi_app)
    try:
        yield test_client
    finally:
        test_client.close()
        fastapi_app.dependency_overrides.clear()
        engine.dispose()


def register_user(client: TestClient, email: str, name: str = "Test User", password: str = "password123"):
    response = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password},
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    return {
        "token": payload["access_token"],
        "user": payload["user"],
        "headers": {"Authorization": f"Bearer {payload['access_token']}"},
    }


@pytest.fixture()
def user(client):
    return register_user(client, "alice@example.com", "Alice")

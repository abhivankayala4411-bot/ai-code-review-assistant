from tests.conftest import register_user


def test_register_and_duplicate_email(client):
    response = client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "Alice@Example.com", "password": "password123"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["user"]["email"] == "alice@example.com"
    assert "password" not in data["user"]

    duplicate = client.post(
        "/api/auth/register",
        json={"name": "Other", "email": "alice@example.com", "password": "password123"},
    )
    assert duplicate.status_code == 409


def test_login_and_protected_route(client, user):
    assert client.get("/api/users/me").status_code == 401

    bad = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "wrong-password"},
    )
    assert bad.status_code == 401

    good = client.post(
        "/api/auth/login",
        json={"email": "ALICE@example.com", "password": "password123"},
    )
    assert good.status_code == 200
    headers = {"Authorization": f"Bearer {good.json()['access_token']}"}
    me = client.get("/api/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["name"] == "Alice"


def test_password_validation(client):
    short = client.post(
        "/api/auth/register",
        json={"name": "Short", "email": "short@example.com", "password": "short"},
    )
    assert short.status_code == 422


def test_update_profile_and_change_password(client, user):
    headers = user["headers"]
    updated = client.patch("/api/users/me", headers=headers, json={"name": "Alice Updated"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Alice Updated"

    other = register_user(client, "bob@example.com", "Bob")
    conflict = client.patch("/api/users/me", headers=headers, json={"email": "bob@example.com"})
    assert conflict.status_code == 409
    assert other["user"]["email"] == "bob@example.com"

    wrong = client.post(
        "/api/users/me/change-password",
        headers=headers,
        json={"current_password": "not-the-password", "new_password": "newpassword456"},
    )
    assert wrong.status_code == 400

    changed = client.post(
        "/api/users/me/change-password",
        headers=headers,
        json={"current_password": "password123", "new_password": "newpassword456"},
    )
    assert changed.status_code == 200

    old_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "password123"},
    )
    assert old_login.status_code == 401
    new_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "newpassword456"},
    )
    assert new_login.status_code == 200

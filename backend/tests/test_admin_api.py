import csv
import io

from conftest import ADMIN, person
from fastapi.testclient import TestClient

from app.main import app
from app.models import Admin
from app.security import set_admin


def test_every_admin_route_needs_login(client):
    checked = 0
    for path, operations in app.openapi()["paths"].items():
        if "/admin/" not in path or path.endswith(("/login", "/logout")):
            continue
        for method in operations:
            url = path.replace("{workshop_id}", "1").replace("{item_id}", "1")
            assert client.request(method, url).status_code == 401, (method, path)
            checked += 1
    assert checked >= 15


def test_login_cookie_and_hash(client, db):
    set_admin(db, **ADMIN)
    assert db.get(Admin, 1).password_hash.startswith("$argon2id$")
    assert client.post("/api/admin/login", json={**ADMIN, "password": "wrong"}).status_code == 401
    assert client.post("/api/admin/login", json={**ADMIN, "email": "x@example.com"}).status_code == 401
    cookie = client.post("/api/admin/login", json=ADMIN).headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie
    assert ADMIN["password"] not in cookie


def test_secure_cookie_in_production(client, db, monkeypatch):
    from app.config import settings
    set_admin(db, **ADMIN)
    monkeypatch.setattr(settings, "app_env", "production")
    assert "Secure" in client.post("/api/admin/login", json=ADMIN).headers["set-cookie"]


def test_logout_ends_the_session_on_the_server(admin):
    token = admin.cookies["admin_session"]
    admin.post("/api/admin/logout")
    old = TestClient(app, cookies={"admin_session": token})
    assert old.get("/api/admin/me").status_code == 401


def test_new_password_ends_old_sessions(admin, db):
    assert admin.get("/api/admin/me").status_code == 200
    set_admin(db, ADMIN["email"], "another long password")
    assert admin.get("/api/admin/me").status_code == 401


def test_login_rate_limit(client):
    codes = [client.post("/api/admin/login", json=ADMIN).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


def test_duplicate_makes_a_draft(admin, client, make):
    w = make()
    first = admin.post(f"/api/admin/workshops/{w['id']}/duplicate").json()
    second = admin.post(f"/api/admin/workshops/{w['id']}/duplicate").json()
    assert (first["slug"], second["slug"]) == ("demo-copy", "demo-copy-2")
    assert first["status"] == "draft" and first["agenda"] == w["agenda"]
    assert client.get("/api/workshops/demo-copy").status_code == 404


def test_bad_workshop_data(admin, make):
    w = make()
    good = {k: v for k, v in w.items() if k not in ("id", "isHidden", "publicState", "seatsTaken")}
    assert admin.post("/api/admin/workshops", json=good).status_code == 409  # slug is used
    for change in ({"startTime": "25:00"}, {"timezone": "Mars/Base"}, {"slug": "Not OK"}, {"fees": []},
                   {"seatsTotal": 0}, {"fees": [{"label": "A", "amount": 1}, {"label": "a", "amount": 2}]},
                   {"fees": [{"label": "A", "amount": 1}, {"amount": 2}]}, {"agenda": [{"time": "0-20 min"}]},
                   {"instructor": {"name": "A", "bio": "B", "photoUrl": "javascript:alert(1)"}}):
        assert admin.put(f"/api/admin/workshops/{w['id']}", json={**good, **change}).status_code == 422, change
    assert admin.put(f"/api/admin/workshops/{w['id']}", json={**good, "startTime": "18:30"}).status_code == 200


def test_csv(admin, client, make):
    w = make()
    client.post("/api/workshops/demo/registrations", json=person(1, fullName="=HYPERLINK(1)"))
    client.post("/api/workshops/demo/registrations", json=person(2, fullName="आशा, Rao"))
    r = admin.get(f"/api/admin/workshops/{w['id']}/registrations.csv")
    rows = list(csv.DictReader(io.StringIO(r.text.removeprefix("\ufeff"))))
    assert [x["full_name"] for x in rows] == ["'=HYPERLINK(1)", "आशा, Rao"]
    assert rows[0]["phone"] == "9876500001"


def test_delete_person(admin, client, make):
    w = make()
    client.post("/api/workshops/demo/registrations", json=person(1))
    url = f"/api/admin/workshops/{w['id']}/registrations"
    item = admin.get(url).json()[0]["id"]
    assert admin.delete(f"/api/admin/registrations/{item}").status_code == 204
    assert admin.get(url).json() == []

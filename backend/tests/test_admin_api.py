import asyncio
import csv
import io
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
from argon2.exceptions import VerifyMismatchError
from conftest import ADMIN, editable, person
from fastapi.testclient import TestClient

from app import security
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


def test_many_logins_do_not_stop_the_website(admin, make, monkeypatch):
    """Each password check needs 64 MB of memory, and the server has only 512 MB."""
    make()
    running, most = [], []

    class SlowHasher:
        def verify(self, *_):
            running.append(1)
            most.append(len(running))
            time.sleep(0.05)
            running.pop()
            raise VerifyMismatchError

    monkeypatch.setattr(security, "_hasher", SlowHasher())
    finished = []

    async def visits():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://test") as c:
            async def visit(name, request):
                finished.append((name, (await request).status_code))
            await asyncio.gather(
                *(visit("login", c.post("/api/admin/login", json=ADMIN)) for _ in range(10)),
                *(visit("page", c.get("/api/home")) for _ in range(8)))

    asyncio.run(visits())
    assert max(most) == 1
    assert sorted(finished) == [("login", 401)] * 10 + [("page", 200)] * 8
    assert ("login", 401) not in finished[:5]  # the visitors do not wait for the logins


def test_duplicate_makes_a_draft(admin, client, make):
    w = make()
    first = admin.post(f"/api/admin/workshops/{w['id']}/duplicate").json()
    second = admin.post(f"/api/admin/workshops/{w['id']}/duplicate").json()
    assert (first["slug"], second["slug"]) == ("demo-copy", "demo-copy-2")
    assert first["status"] == "draft" and first["agenda"] == w["agenda"]
    assert client.get("/api/workshops/demo-copy").status_code == 404


def test_bad_workshop_data(admin, make):
    w = make()
    good = editable(w)
    assert admin.post("/api/admin/workshops", json=good).status_code == 409  # slug is used
    for change in ({"startTime": "25:00"}, {"timezone": "Mars/Base"}, {"slug": "Not OK"}, {"fees": []},
                   {"seatsTotal": 0}, {"fees": [{"label": "A", "amount": 1}, {"label": "a", "amount": 2}]},
                   {"fees": [{"label": "A", "amount": 1}, {"amount": 2}]}, {"agenda": [{"time": "0-20 min"}]},
                   {"instructor": {"name": "A", "bio": "B", "photoUrl": "javascript:alert(1)"}}):
        assert admin.put(f"/api/admin/workshops/{w['id']}", json={**good, **change}).status_code == 422, change
    assert admin.put(f"/api/admin/workshops/{w['id']}", json={**good, "startTime": "18:30"}).status_code == 200


def test_errors_point_to_the_field(admin, make):
    """The admin form shows each text next to its field."""
    good = editable(w := make())

    def errors(method, url, data):
        r = admin.request(method, url, json=data)
        assert r.status_code in (409, 422), r.text
        return {e["field"]: e["message"] for e in r.json()["detail"]["errors"]}

    url = f"/api/admin/workshops/{w['id']}"
    two = [{"label": "A", "amount": 1}, {"label": "a", "amount": 2}]
    assert errors("PUT", url, {**good, "fees": two}) == {
        "fees": "With two or more fees, each fee needs its own name."}
    no_fee = {"fees": "Add at least one fee before you publish."}
    assert errors("PUT", url, {**good, "fees": []}) == no_fee
    assert errors("PUT", url, {k: v for k, v in good.items() if k != "fees"}) == no_fee
    assert admin.put(url, json={**good, "fees": [], "status": "draft"}).status_code == 200
    assert "agenda.0.topic" in errors("PUT", url, {**good, "agenda": [{"topic": " "}]})
    assert errors("POST", "/api/admin/workshops", good) == {
        "slug": "Another workshop already has this web address."}

    settings = {"upiId": "", "upiName": "", "contactEmail": "", "refundPolicy": ""}
    assert errors("PUT", "/api/admin/settings", {**settings, "upiId": "no-bank", "contactEmail": "hello@"}) == {
        "upiId": "A UPI ID looks like name@bank.",
        "contactEmail": "Enter a full email address, like name@example.com."}
    good_settings = {**settings, "upiId": " teacher.ai@okbank ", "contactEmail": " hello@example.com "}
    assert admin.put("/api/admin/settings", json=good_settings).json() == {
        **settings, "upiId": "teacher.ai@okbank", "contactEmail": "hello@example.com"}


def test_settings_are_on_the_website(admin, client, make):
    make()
    token = client.post("/api/workshops/demo/registrations", json=person(1)).json()["paymentToken"]
    site = {"contactEmail": "hello@example.com", "refundPolicy": "A refund rule."}
    upi = {"upiId": "teacher@bank", "upiName": "Teacher"}
    assert admin.put("/api/admin/settings", json={**site, **upi}).json() == {**site, **upi}
    assert client.get("/api/site").json() == site  # without the UPI ID
    shown = client.get(f"/api/payments/{token}").json()["upi"]
    assert (shown["id"], shown["name"]) == ("teacher@bank", "Teacher")


def test_list_shows_how_many_people(admin, client, make):
    w = make(seatsTotal=3)
    make(slug="empty")
    people = f"/api/admin/workshops/{w['id']}/registrations"
    for n in range(4):
        client.post("/api/workshops/demo/registrations", json=person(n))
    first, second, third, _ = admin.get(people).json()
    for n, p in enumerate((first, second)):
        client.post(f"/api/payments/{p['paymentToken']}/utr", json={"utr": f"12345678901{n}"})
    for p in (second, third):
        admin.put(f"/api/admin/registrations/{p['id']}/status", json={"status": "paid"})
    assert client.post("/api/workshops/demo/waitlist", json=person(5)).status_code == 201

    numbers = ("publicState", "seatsTaken", "toCheck", "notPaid", "waiting")
    listed = {x["slug"]: [x[n] for n in numbers] for x in admin.get("/api/admin/workshops").json()}
    assert listed == {"demo": ["full", 3, 1, 1, 1], "empty": ["upcoming", 0, 0, 0, 0]}
    one = admin.get(f"/api/admin/workshops/{w['id']}").json()
    assert [one[n] for n in numbers] == listed["demo"]


def test_csv(admin, client, make):
    w = make()
    pay = client.post("/api/workshops/demo/registrations",
                      json=person(1, fullName="=HYPERLINK(1)")).json()["paymentToken"]
    client.post(f"/api/payments/{pay}/utr", json={"utr": "012345678901"})
    client.post("/api/workshops/demo/registrations", json=person(2, fullName="आशा, Rao"))
    r = admin.get(f"/api/admin/workshops/{w['id']}/registrations.csv")
    assert 'filename="registrations-demo.csv"' in r.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(r.text.removeprefix("\ufeff"))))
    assert [x["full_name"] for x in rows] == ["'=HYPERLINK(1)", "आशा, Rao"]
    assert rows[0]["phone"] == "9876500001"
    assert [x["utr"] for x in rows] == ["0123 4567 8901", ""]
    india = datetime.now(ZoneInfo("Asia/Kolkata"))
    created = datetime.strptime(rows[0]["created_at"], "%Y-%m-%d %H:%M")
    assert abs(created - india.replace(tzinfo=None)) < timedelta(minutes=2)


def test_delete_person(admin, client, make):
    w = make()
    client.post("/api/workshops/demo/registrations", json=person(1))
    url = f"/api/admin/workshops/{w['id']}/registrations"
    item = admin.get(url).json()[0]["id"]
    assert admin.delete(f"/api/admin/registrations/{item}").status_code == 204
    assert admin.get(url).json() == []

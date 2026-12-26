import asyncio
import datetime as dt
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from conftest import editable, person
from fastapi.testclient import TestClient

from app import services
from app.cli import seed
from app.config import settings
from app.main import app


def register(client, n=0, slug="demo", **changes):
    return client.post(f"/api/workshops/{slug}/registrations", json=person(n, **changes))


def pay(client, n, utr=None):
    token = register(client, n).json()["paymentToken"]
    r = client.post(f"/api/payments/{token}/utr", json={"utr": utr or f"{n:012d}"})
    assert r.status_code == 200, r.text
    return token


# ---------- Workshop states ----------

def test_no_workshop(client):
    assert client.get("/api/home").json() == {"hero": None, "upcoming": [], "past": []}


def test_seed_is_valid_and_never_overwrites(client, db, monkeypatch):
    # A fixed day, because the workshop in the seed data is over after 17 January 2027.
    monkeypatch.setattr(services, "now", lambda: dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc))
    assert seed(db) == 1
    assert seed(db) == 0
    hero = client.get("/api/home").json()["hero"]
    assert hero["slug"] == "ai-disease-risk-jan-2027"
    assert (hero["startTime"], hero["mode"], hero["seatsTotal"]) == ("17:00", "Live on Zoom", 20)
    assert [item["time"] for item in hero["agenda"]] == [""] * 7  # a time is not needed
    assert hero["fees"] == [{"label": "", "amount": 795, "paymentUrl": None}]
    answers = {f["question"]: f["answer"] for f in hero["faqs"]}
    assert "right after you register" in answers["When do I pay?"]


def test_home_order(client, make):
    make(slug="late", date="2099-03-01")
    make(slug="near", date="2099-01-01")
    make(slug="old", date="2020-01-01")
    make(slug="older", date="2019-01-01")
    make(slug="done", date="2098-01-01", status="completed")
    make(slug="draft", date="2098-01-01", status="draft")
    home = client.get("/api/home").json()
    assert home["hero"]["slug"] == "near"
    assert [w["slug"] for w in home["upcoming"]] == ["late"]
    assert [w["slug"] for w in home["past"]] == ["done", "old", "older"]


def test_only_past_workshops_means_no_hero(client, make):
    make(date="2020-01-01")
    home = client.get("/api/home").json()
    assert home["hero"] is None
    assert home["past"][0]["status"] == "completed"
    assert register(client).json()["detail"]["code"] == "closed"


def test_draft_and_hidden_are_not_public(client, admin, make):
    make(slug="draft", status="draft")
    w = make()
    admin.put(f"/api/admin/workshops/{w['id']}/hidden", json={"hidden": True})
    for slug in ("draft", "demo", "nothing"):
        assert client.get(f"/api/workshops/{slug}").status_code == 404
        assert register(client, slug=slug).status_code == 404
    admin.put(f"/api/admin/workshops/{w['id']}/hidden", json={"hidden": False})
    assert client.get("/api/workshops/demo").status_code == 200


def test_full_after_last_seat_then_waitlist(client, make, upi):
    make(seatsTotal=2)
    unpaid = register(client, 9).json()["paymentToken"]
    assert client.post("/api/workshops/demo/waitlist", json=person(5)).json()["detail"]["code"] == "not_full"

    def seats():
        w = client.get("/api/workshops/demo").json()
        assert client.get("/api/home").json()["hero"] == w
        return w["status"], w["seatsLeft"]

    assert seats() == ("upcoming", None)  # unpaid takes no seat
    pay(client, 1)
    assert seats() == ("upcoming", 1)
    pay(client, 2)
    assert seats() == ("full", None)
    assert register(client, 3).json()["detail"]["code"] == "full"

    # No payment details when full
    payment = client.get(f"/api/payments/{unpaid}").json()
    assert payment["screen"] == "waiting_list" and payment["upi"] is None

    # The unpaid person can still join the waiting list, but only once. A person with a seat cannot.
    assert client.post("/api/workshops/demo/waitlist", json=person(9)).status_code == 201
    assert client.post("/api/workshops/demo/waitlist", json=person(9)).status_code == 409
    assert client.post("/api/workshops/demo/waitlist", json=person(1)).status_code == 409


def test_money_sent_after_last_seat_is_still_recorded(client, admin, make, upi):
    w = make(seatsTotal=1)
    late = register(client, 1).json()["paymentToken"]
    pay(client, 2)
    assert client.post(f"/api/payments/{late}/utr", json={"utr": "111122223333"}).json()["screen"] == "submitted"
    assert admin.get(f"/api/admin/workshops/{w['id']}").json()["seatsTaken"] == 2


# ---------- Registration ----------

def test_register_and_pay(client, admin, make, upi):
    w = make()
    r = register(client, feeLabel="Professional", phone="+91 98765 43210",
                 utmSource="instagram", utmMedium="paid", utmCampaign="jan")
    assert r.status_code == 201
    assert r.json()["registrationCode"] == "AI-1001"
    url = f"/api/payments/{r.json()['paymentToken']}"
    p = client.get(url).json()
    assert (p["screen"], p["amount"], p["status"], p["utr"]) == ("pay", 499, "registered", None)
    assert p["upi"]["link"] == (
        "upi://pay?pa=teacher.ai%40okbank&pn=AI%20%26%20Health%20Class&am=499&cu=INR&tn=AI-1001")

    assert client.post(url + "/utr", json={"utr": "123"}).status_code == 422
    p = client.post(url + "/utr", json={"utr": "123456789012"}).json()
    assert (p["screen"], p["status"], p["utr"], p["upi"]) == (
        "submitted", "payment_submitted", "123456789012", None)
    # A typing mistake can be corrected before the admin checks it
    assert client.post(url + "/utr", json={"utr": "123456789013"}).json()["utr"] == "123456789013"

    row = admin.get(f"/api/admin/workshops/{w['id']}/registrations").json()[0]
    assert (row["phone"], row["utr"], row["utmSource"], row["utmMedium"], row["utmCampaign"]) == (
        "9876543210", "123456789013", "instagram", "paid", "jan")
    assert admin.put(f"/api/admin/registrations/{row['id']}/status", json={"status": "paid"}).json()["paidAt"]
    assert client.get(url).json()["screen"] == "paid"
    assert client.post(url + "/utr", json={"utr": "999999999999"}).status_code == 409


def test_payment_not_found_by_admin_opens_the_payment_screen_again(client, admin, make, upi):
    w = make()
    token = pay(client, 1)
    row = admin.get(f"/api/admin/workshops/{w['id']}/registrations").json()[0]
    admin.put(f"/api/admin/registrations/{row['id']}/status", json={"status": "registered"})
    p = client.get(f"/api/payments/{token}").json()
    assert (p["screen"], p["utr"]) == ("pay", None)


def test_same_utr_cannot_be_used_twice(client, make, upi):
    make()
    pay(client, 1, "123456789012")
    token = register(client, 2).json()["paymentToken"]
    r = client.post(f"/api/payments/{token}/utr", json={"utr": "123456789012"})
    assert r.json()["detail"]["code"] == "utr_used"


def test_visitor_cannot_choose_amount_or_status(client, make):
    make()
    assert register(client, amount=1).status_code == 422
    assert register(client, status="paid").status_code == 422


def test_payment_waits_for_upi_settings(client, make):
    make()
    token = register(client).json()["paymentToken"]
    assert client.get(f"/api/payments/{token}").json()["screen"] == "not_ready"
    assert client.get("/api/payments/AI-1001").status_code == 404  # the code alone opens nothing


def test_continue_my_payment(client, make):
    make()
    first, second = register(client, 1).json(), register(client, 2).json()

    def find(phone, code):
        return client.post("/api/payments/find", json={"phone": phone, "registrationCode": code})

    r = find("+91 98765 00001", "ai 1001")
    assert (r.status_code, r.json()) == (200, first)  # only the code and the token, no name or email
    # The same answer for a wrong code, a wrong number, and the code of another person
    answers = [find("9876500001", "AI-9999"), find("9876599999", "AI-1001"),
               find("9876500001", second["registrationCode"])]
    assert {(a.status_code, a.text) for a in answers} == {(404, answers[0].text)}
    fields = [e["field"] for e in find("123", "hello").json()["detail"]["errors"]]
    assert fields == ["phone", "registrationCode"]


def test_nobody_can_try_all_codes_with_one_phone_number(client, make, monkeypatch):
    make()
    register(client, 1)
    monkeypatch.setattr(settings, "trusted_proxy_hops", 1)

    def find(n, phone="9876500001"):
        return client.post("/api/payments/find", json={"phone": phone, "registrationCode": f"{2000 + n}"},
                           headers={"X-Forwarded-For": f"10.0.0.{n}"}).status_code  # always a new address

    assert [find(n) for n in range(11)] == [404] * 10 + [429]
    assert find(12, "9876500002") == 404  # other people are not blocked


def test_fee_edit_does_not_change_old_registration(client, admin, make, upi):
    w = make()
    token = register(client).json()["paymentToken"]
    edited = editable(w, fees=[{"label": "Student", "amount": 350}], date="2099-02-02")
    assert admin.put(f"/api/admin/workshops/{w['id']}", json=edited).status_code == 200
    public = client.get("/api/workshops/demo").json()
    assert (public["fees"][0]["amount"], public["date"]) == (350, "2099-02-02")
    assert client.get(f"/api/payments/{token}").json()["amount"] == 299


def test_duplicate_phone(client, make):
    make()
    make(slug="other")
    assert register(client, phone="9876543210").status_code == 201
    assert register(client, 2, phone="+91-98765 43210").json()["detail"]["code"] == "duplicate"
    assert register(client, slug="other", phone="9876543210").status_code == 201


def test_second_try_after_a_lost_answer_opens_the_same_registration(client, admin, make):
    w = make()
    token = "a" * 48
    first = register(client, 1, paymentToken=token)
    assert first.json() == {"registrationCode": "AI-1001", "paymentToken": token}
    again = register(client, 1, paymentToken=token)
    assert (again.status_code, again.json()) == (201, first.json())
    assert len(admin.get(f"/api/admin/workshops/{w['id']}/registrations").json()) == 1
    # Another browser does not know the token, so it gets no code and no payment link.
    assert register(client, 1, paymentToken="b" * 48).json()["detail"]["code"] == "duplicate"
    assert register(client, 2, paymentToken="short").status_code == 422


def test_duplicate_phone_at_the_same_moment(make):
    make()
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda n: register(TestClient(app), n, phone="9876543210").status_code, range(8)))
    assert sorted(codes) == [201] + [409] * 7


@pytest.mark.parametrize("changes,field", [
    ({"fullName": " "}, "fullName"), ({"email": "nope"}, "email"),
    ({"phone": "123"}, "phone"), ({"consent": False}, "consent"),
])
def test_server_validation(client, make, changes, field):
    make()
    r = register(client, **changes)
    assert r.status_code == 422
    assert [e["field"] for e in r.json()["detail"]["errors"]] == [field]
    assert "secret" not in r.text.lower()


@pytest.mark.parametrize("email", ["", "asha", "asha@", "asha@gmail", "a..b@example.com", "asha rao@example.com"])
def test_wrong_email_gets_a_simple_message(client, make, email):
    make()
    error = register(client, email=email).json()["detail"]["errors"]
    assert error == [{"field": "email", "message": "Enter a full email address, like name@example.com."}]


def test_unknown_fee(client, make):
    make()
    for label in ("Free", ""):
        assert register(client, feeLabel=label).json()["detail"]["code"] == "unknown_fee"


def test_one_fee_needs_no_label(client, admin, make, upi):
    w = make(fees=[{"amount": 795}])
    token = register(client, feeLabel="").json()["paymentToken"]
    payment = client.get(f"/api/payments/{token}").json()
    assert (payment["feeLabel"], payment["amount"]) == ("", 795)
    assert "&am=795&" in payment["upi"]["link"]
    assert admin.get(f"/api/admin/workshops/{w['id']}/registrations").json()[0]["amount"] == 795


def test_spam_field(client, admin, make):
    w = make()
    assert register(client, website="http://spam").status_code == 400
    assert admin.get(f"/api/admin/workshops/{w['id']}/registrations").json() == []


def test_rate_limit(client, make):
    make()
    codes = [register(client, n).status_code for n in range(21)]
    assert codes == [201] * 20 + [429]


def test_notify_me(client, admin):
    body = {"fullName": "Asha", "phone": "9876543210", "consent": True, "utmSource": "instagram"}
    assert client.post("/api/notify", json=body).status_code == 201
    assert client.post("/api/notify", json=body).status_code == 201
    assert len(admin.get("/api/admin/notify").json()) == 1


def test_many_visitors_in_the_same_moment(make):
    """After a post on Instagram. Without the "slots" in db.py, all requests wait for each other."""
    make()

    async def visit():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://test") as c:
            return await asyncio.gather(*(c.get("/api/home") for _ in range(80)))

    answers = asyncio.run(asyncio.wait_for(visit(), 10))
    assert [r.status_code for r in answers] == [200] * 80


# ---------- Privacy ----------

def test_public_api_never_returns_people_or_upi(client, make, upi):
    make(seatsTotal=1)
    waiting = register(client, 2).json()["paymentToken"]
    token = pay(client, 1)
    client.post("/api/workshops/demo/waitlist", json=person(3))
    paths = ["/api/home", "/api/site", "/api/workshops/demo", f"/api/payments/{token}", f"/api/payments/{waiting}"]
    for path in paths:
        r = client.get(path)
        assert r.status_code == 200
        for private in ("secret", "98765", "okbank"):
            assert private not in r.text.lower(), path
    # A picture has no text to search in. It must not depend on the people or on the settings.
    before = client.get("/api/workshops/demo/link-picture.png").content
    register(client, 4), client.post("/api/workshops/demo/waitlist", json=person(5))
    assert client.get("/api/workshops/demo/link-picture.png").content == before


def test_every_public_get_route_is_covered_above():
    """If you add a public route, add it to the privacy test too."""
    routes = {p for p, ops in app.openapi()["paths"].items() if "get" in ops and "/admin/" not in p}
    assert routes == {"/api/health", "/api/site", "/api/home", "/api/workshops/{slug}", "/api/payments/{token}",
                      "/api/link-picture.png", "/api/workshops/{slug}/link-picture.png"}

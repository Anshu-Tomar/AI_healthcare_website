import datetime as dt
import io

import pytest
from conftest import editable
from PIL import Image

from app import link_picture as p
from app.models import Workshop


def workshop(**changes):
    return Workshop(**{
        "slug": "demo", "hook": "Can AI predict diabetes risk?", "title": "Title", "date": dt.date(2027, 1, 17),
        "start_time": "17:00", "timezone": "Asia/Kolkata", "duration_minutes": 120,
        "fees": [{"label": "", "amount": 795}], **changes})


@pytest.mark.parametrize("changes,state,expected", [
    ({}, "upcoming", ("Sun, 17 Jan 2027", "5:00 PM to 7:00 PM IST", "₹795")),
    ({"start_time": ""}, "upcoming", ("Sun, 17 Jan 2027", "Time will be announced soon", "₹795")),
    ({"start_time": "23:30", "timezone": "America/New_York"}, "upcoming",
     ("Sun, 17 Jan 2027", "11:30 PM to 1:30 AM (America/New York)", "₹795")),
    ({"fees": [{"label": "A", "amount": 1499}, {"label": "B", "amount": 100000}]}, "upcoming",
     ("Sun, 17 Jan 2027", "5:00 PM to 7:00 PM IST", "from ₹1,499")),
    ({"fees": [{"label": "", "amount": 100000}]}, "upcoming",
     ("Sun, 17 Jan 2027", "5:00 PM to 7:00 PM IST", "₹1,00,000")),
    ({}, "full", ("Sun, 17 Jan 2027", "5:00 PM to 7:00 PM IST", "Full")),
    ({"start_time": ""}, "completed", ("Sun, 17 Jan 2027", "", "Completed")),
])
def test_words_are_the_same_as_on_the_website(changes, state, expected):
    assert p.texts(workshop(**changes), state) == ("Can AI predict diabetes risk?", *expected)


@pytest.mark.parametrize("hook,expected", [
    ("Can AI help? 🩺 ✨", "Can AI help?"), ("🩺", "Title"), ("एआई", "Title"), ("Café – “AI”", "Café – “AI”")])
def test_letters_that_the_font_does_not_have(hook, expected):
    assert p.texts(workshop(hook=hook), "upcoming").hook == expected


@pytest.mark.parametrize("hook,key", [
    ("Can AI predict diabetes risk?", "diabetes risk?"), ("Can AI read an X-ray?", "X-ray?"), ("AI", "AI")])
def test_the_highlighter_is_on_the_same_words_as_on_the_website(hook, key):
    _, lines = p.headline(hook, 296)
    assert " ".join(word for line in lines for word, marked in line if marked) == key


@pytest.mark.parametrize("hook", [
    "AI", "Can AI predict diabetes risk?", "word " * 40, "Pneumonoultramicroscopicsilicovolcanoconiosis and AI",
    "How can nurses and pharmacists use AI tools safely in a busy Indian hospital every single day?"])
def test_every_headline_fits(hook):
    font, lines = p.headline(hook.strip(), 296)
    assert " ".join(word for line in lines for word, _ in line) == hook.strip()  # no word is lost
    assert len(lines) * font.size * 1.1 <= 296
    assert all(font.getlength(" ".join(word for word, _ in line)) <= p.WIDTH for line in lines)


def picture(client, url):
    r = client.get(url)
    assert (r.status_code, r.headers["content-type"]) == (200, "image/png")
    # WhatsApp does not show pictures that are too large.
    assert len(r.content) < 200_000
    assert Image.open(io.BytesIO(r.content)).size == p.SIZE
    assert r.headers["cache-control"] == "public, max-age=86400"
    assert "x-robots-tag" not in r.headers
    return r.content


def test_pictures(client, make):
    make()
    w = client.get("/api/home").json()["hero"]
    assert w["linkPicture"] == client.get("/api/workshops/demo").json()["linkPicture"]
    assert picture(client, w["linkPicture"]) != picture(client, "/api/link-picture.png")


def test_a_change_in_admin_gives_a_new_address(client, admin, make):
    w = make()

    def address(**changes):
        assert admin.put(f"/api/admin/workshops/{w['id']}", json=editable(w, **changes)).status_code == 200
        return client.get("/api/workshops/demo").json()["linkPicture"]

    first = address()
    assert address(summary="New", faqs=[]) == first  # not on the picture
    changed = [address(**c) for c in (
        {"date": "2099-01-18"}, {"startTime": "17:00"}, {"hook": "New?"}, {"status": "full"},
        {"fees": [{"label": "", "amount": 795}]})]
    assert len({first, *changed}) == 6


def test_no_picture_of_a_workshop_that_is_not_public(client, admin, make):
    make(slug="draft", status="draft")
    w = make()
    admin.put(f"/api/admin/workshops/{w['id']}/hidden", json={"hidden": True})
    for slug in ("draft", "demo", "nothing"):
        r = client.get(f"/api/workshops/{slug}/link-picture.png")
        assert (r.status_code, r.headers["cache-control"]) == (404, "no-store")

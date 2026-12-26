import datetime as dt

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from starlette.requests import Request

from app import ratelimit
from app.config import settings
from app.models import Workshop
from app.schemas import SettingsIn, UtrIn, clean_code, clean_phone
from app.services import csv_safe, payment_screen, public_state, seats_left, upi_link


def workshop(**kw):
    return Workshop(**{"status": "upcoming", "is_hidden": False, "date": dt.date(2027, 1, 17),
                       "timezone": "Asia/Kolkata", "seats_total": 2, **kw})


BEFORE = dt.datetime(2027, 1, 10, tzinfo=dt.timezone.utc)


@pytest.mark.parametrize("changes,taken,expected", [
    ({}, 0, "upcoming"),
    ({}, 1, "upcoming"),
    ({}, 2, "full"),
    ({}, 3, "full"),
    ({"status": "full"}, 0, "full"),
    ({"status": "completed"}, 0, "completed"),
    ({"status": "draft"}, 0, None),
    ({"is_hidden": True}, 0, None),
])
def test_state(changes, taken, expected):
    assert public_state(workshop(**changes), taken, BEFORE) == expected


@pytest.mark.parametrize("total,taken,left", [
    (20, 0, None), (20, 9, None), (20, 10, 10), (20, 19, 1), (20, 20, None), (20, 21, None), (5, 2, None), (5, 3, 2), (1, 0, 1)])
def test_seats_left_only_from_half(total, taken, left):
    assert seats_left(workshop(seats_total=total), taken) == left


def test_workshop_becomes_past_at_midnight_in_its_own_timezone():
    # Midnight in India is 18:30 UTC.
    last_minute = dt.datetime(2027, 1, 17, 18, 29, tzinfo=dt.timezone.utc)
    assert public_state(workshop(), 0, last_minute) == "upcoming"
    assert public_state(workshop(), 2, last_minute) == "full"
    assert public_state(workshop(), 0, last_minute + dt.timedelta(minutes=1)) == "completed"
    assert public_state(workshop(status="full"), 2, last_minute + dt.timedelta(minutes=1)) == "completed"


@pytest.mark.parametrize("value", ["9876543210", "+91 98765 43210", "098765-43210", "919876543210", " 9876543210 "])
def test_phone_ok(value):
    assert clean_phone(value) == "9876543210"


@pytest.mark.parametrize("value", ["", "12345", "5876543210", "98765432101", "98765abcde", "+1 9876543210", None, 9876543210])
def test_phone_bad(value):
    with pytest.raises(ValueError):
        clean_phone(value)


@pytest.mark.parametrize("value", ["AI-1042", "ai-1042", "AI 1042", "AI1042", "1042", " AI \u2013 1042. "])
def test_code_ok(value):
    assert clean_code(value) == "AI-1042"


@pytest.mark.parametrize("value", ["", "AI-", "AI-10", "BI-1042", "10421042104210", "AI-१०४२", "1042 1043", None, 1042])
def test_code_bad(value):
    with pytest.raises(ValueError):
        clean_code(value)


@pytest.mark.parametrize("value", ["12345678901", "1234567890123", "12345678901a", "१२३४५६७८९०१२", ""])
def test_utr_bad(value):
    with pytest.raises(ValidationError):
        UtrIn(utr=value)


def test_upi_link_encodes_every_value():
    assert upi_link("a.b@okbank", "AI & Health=1", 299, "AI-1042") == (
        "upi://pay?pa=a.b%40okbank&pn=AI%20%26%20Health%3D1&am=299&cu=INR&tn=AI-1042")


def test_upi_id_format():
    with pytest.raises(ValidationError):
        SettingsIn(upi_id="not a upi id")


@pytest.mark.parametrize("args,expected", [
    (("registered", "upcoming", True), "pay"),
    (("registered", "upcoming", False), "not_ready"),
    (("registered", "full", True), "waiting_list"),
    (("registered", "completed", True), "closed"),
    (("registered", None, True), "closed"),
    (("payment_submitted", "full", True), "submitted"),
    (("paid", "completed", True), "paid"),
])
def test_payment_screen(args, expected):
    assert payment_screen(*args) == expected


def test_csv_safe():
    assert csv_safe("=1+1") == "'=1+1"
    assert csv_safe("Asha") == "Asha"
    assert csv_safe(None) == ""


def test_rate_limit_forgets_addresses(monkeypatch):
    clock = iter([0, 1, 2, 59, 60, 61.5, 200])
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: next(clock))
    ratelimit.reset()
    for _ in range(3):
        ratelimit.hit("form", "1.1.1.1", 3, 60)  # tries at 0, 1 and 2 seconds
    with pytest.raises(HTTPException) as e:
        ratelimit.hit("form", "1.1.1.1", 3, 60)
    assert (e.value.status_code, e.value.headers) == (429, {"Retry-After": "1"})
    assert e.value.detail == "Too many tries. Please try again in 1 min."
    ratelimit.hit("form", "1.1.1.1", 3, 60)  # the first try is 60 seconds old now
    ratelimit.hit("form", "1.1.1.1", 3, 60)
    ratelimit.hit("form", "2.2.2.2", 3, 60)
    assert list(ratelimit._tries) == [("form", "2.2.2.2")]


def test_fake_forwarded_ip_is_ignored(monkeypatch):
    request = Request({"type": "http", "client": ("10.0.0.1", 1),
                       "headers": [(b"x-forwarded-for", b"6.6.6.6, 1.2.3.4")]})
    assert ratelimit.client_ip(request) == "10.0.0.1"
    monkeypatch.setattr(settings, "trusted_proxy_hops", 1)
    assert ratelimit.client_ip(request) == "1.2.3.4"

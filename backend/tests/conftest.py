"""Integration tests use a real PostgreSQL database, because the rules depend on it.
Every test empties the database, so it must have "test" in its name."""
import os
from pathlib import Path

import pytest

url = os.environ.get("TEST_DATABASE_URL", "")
if "test" not in url.rsplit("/", 1)[-1]:
    pytest.exit('Set TEST_DATABASE_URL to a PostgreSQL database with "test" in its name.', 1)
os.environ["DATABASE_URL"] = url
os.environ["APP_ENV"] = "development"
os.environ["TRUSTED_PROXY_HOPS"] = "0"

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import ratelimit  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import set_admin  # noqa: E402

ADMIN = {"email": "admin@example.com", "password": "correct horse battery"}


@pytest.fixture(scope="session", autouse=True)
def migrated():
    config = Config(Path(__file__).parent.parent / "alembic.ini")
    config.set_main_option("script_location", str(Path(__file__).parent.parent / "migrations"))
    command.upgrade(config, "head")
    command.downgrade(config, "base")  # proves that the downgrade works too
    command.upgrade(config, "head")
    command.check(config)  # fails if models and migrations are different


@pytest.fixture(autouse=True)
def clean(migrated):
    names = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as c:
        c.execute(text(f"TRUNCATE {names} RESTART IDENTITY"))
        c.execute(text("ALTER SEQUENCE registration_number_seq RESTART"))
    ratelimit.reset()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def admin(db):
    set_admin(db, **ADMIN)
    c = TestClient(app)
    assert c.post("/api/admin/login", json=ADMIN).status_code == 200
    return c


@pytest.fixture
def make(admin):
    """Create a workshop through the admin API."""
    def _make(**changes):
        data = {
            "slug": "demo", "status": "upcoming", "hook": "Hook?", "title": "Title", "summary": "Summary",
            "date": "2099-01-17", "startTime": "", "timezone": "Asia/Kolkata", "durationMinutes": 120,
            "mode": "Live online", "level": "Easy", "audience": ["Nurses"], "outcomes": ["Learn"],
            "agenda": [{"time": "0-20 min", "topic": "Intro"}],
            "fees": [{"label": "Student", "amount": 299}, {"label": "Professional", "amount": 499}],
            "seatsTotal": 20, "instructor": {"name": "Teacher", "bio": "Bio"},
            "faqs": [{"question": "Q", "answer": "A"}], **changes}
        r = admin.post("/api/admin/workshops", json=data)
        assert r.status_code == 201, r.text
        return r.json()
    return _make


@pytest.fixture
def upi(admin):
    r = admin.put("/api/admin/settings", json={
        "upiId": "teacher.ai@okbank", "upiName": "AI & Health Class", "contactEmail": "", "refundPolicy": ""})
    assert r.status_code == 200, r.text


def editable(w, **changes):
    """What the admin form sends: a workshop without the values that the API adds."""
    added = ("id", "isHidden", "publicState", "seatsTaken", "toCheck", "notPaid", "waiting")
    return {**{k: v for k, v in w.items() if k not in added}, **changes}


def person(n=0, **changes):
    return {"fullName": f"Secret Person{n}", "email": f"secret{n}@example.com", "phone": f"98765{n:05d}",
            "feeLabel": "Student", "consent": True, **changes}

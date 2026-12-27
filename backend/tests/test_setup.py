import pytest
from sqlalchemy import select

from app.cli import setup
from app.config import Settings, load, settings
from app.models import Workshop
from app.security import password_ok


@pytest.mark.parametrize("given", [
    "postgres://u:p@db.example.com/x", "postgresql://u:p@db.example.com/x", "postgresql+psycopg://u:p@db.example.com/x"])
def test_database_address_of_any_hosting(given):
    assert Settings(database_url=given).database_url == "postgresql+psycopg://u:p@db.example.com/x"


@pytest.mark.parametrize("given", ["", "${{Postgres.DATABASE_URL}}"])
def test_wrong_database_address_says_what_to_do(given, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", given)
    with pytest.raises(SystemExit, match='must be "Postgres"'):
        load()


def test_first_start_and_next_starts(db, monkeypatch, capsys):
    setup(db)
    assert "There is no admin yet" in capsys.readouterr().out
    w = db.scalar(select(Workshop))
    w.slug = "my-own-address"
    db.commit()

    monkeypatch.setattr(settings, "admin_email", "Me@example.com")
    monkeypatch.setattr(settings, "admin_password", "correct horse battery")
    setup(db)
    assert password_ok(db, "me@example.com", "correct horse battery")
    # The first workshop does not come back after an edit.
    assert db.scalars(select(Workshop.slug)).all() == ["my-own-address"]


def test_restart_keeps_the_admin_logged_in(db, admin, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "admin@example.com")
    monkeypatch.setattr(settings, "admin_password", "correct horse battery")
    setup(db)
    assert admin.get("/api/admin/me").status_code == 200

    monkeypatch.setattr(settings, "admin_password", "a new and long password")
    setup(db)
    assert admin.get("/api/admin/me").status_code == 401
    assert password_ok(db, "admin@example.com", "a new and long password")


def test_short_admin_password_is_refused(db, monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "admin@example.com")
    monkeypatch.setattr(settings, "admin_password", "short")
    with pytest.raises(SystemExit, match="ADMIN_PASSWORD.*12 characters"):
        setup(db)

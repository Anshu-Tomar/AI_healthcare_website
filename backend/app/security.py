import asyncio
import datetime as dt
import hashlib
import secrets
from collections.abc import AsyncIterator

from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete
from sqlalchemy.orm import Session

from .db import Database
from .models import Admin, AdminSession
from .services import now

COOKIE = "admin_session"
SESSION_HOURS = 12
_hasher = PasswordHasher()
# Checked when the email is wrong, so the reply time does not reveal the admin email.
_dummy_hash = _hasher.hash(secrets.token_hex(16))
_login = asyncio.Semaphore(1)


async def one_login_at_a_time() -> AsyncIterator[None]:
    """A password check needs 64 MB of memory. Many in the same moment would stop a small server.
    The others wait here, before they take a database connection, so the visitors do not wait."""
    async with _login:
        yield


def set_admin(db: Session, email: str, password: str) -> None:
    """Create the one admin account, or replace its email and password."""
    if len(password) < 12:
        raise ValueError("The password must have at least 12 characters.")
    admin = db.get(Admin, 1) or Admin(id=1)
    admin.email, admin.password_hash = email.strip().lower(), _hasher.hash(password)
    db.add(admin)
    db.execute(delete(AdminSession))
    db.commit()


def password_ok(db: Session, email: str, password: str) -> bool:
    admin = db.get(Admin, 1)
    known = admin is not None and admin.email == email.strip().lower()
    try:
        _hasher.verify(admin.password_hash if known else _dummy_hash, password)
    except (Argon2Error, InvalidHashError):
        return False
    return known


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(db: Session) -> str:
    token = secrets.token_urlsafe(32)
    db.execute(delete(AdminSession).where(AdminSession.expires_at < now()))
    db.add(AdminSession(token_hash=_digest(token), expires_at=now() + dt.timedelta(hours=SESSION_HOURS)))
    db.commit()
    return token


def end_session(db: Session, token: str) -> None:
    db.execute(delete(AdminSession).where(AdminSession.token_hash == _digest(token)))
    db.commit()


def require_admin(request: Request, db: Database) -> None:
    session = db.get(AdminSession, _digest(request.cookies.get(COOKIE, "")))
    if session is None or session.expires_at < now():
        raise HTTPException(401, "Please log in.")

"""python -m app.cli start         prepare the server, and start the API (see start.sh)
python -m app.cli setup         only prepare the server: tables, first workshop, admin
python -m app.cli seed          add the first workshop and the refund rule
python -m app.cli create-admin  create the admin, or change email and password
python -m app.cli backup        save a copy of the database now
python -m app.cli restore       go back to a saved copy"""
import getpass
import json
import sys
from pathlib import Path

import uvicorn
from alembic import command as alembic
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import backup
from .config import settings
from .db import SessionLocal, engine, tables
from .models import Admin, SiteSettings, Workshop
from .schemas import SettingsIn, WorkshopIn
from .security import password_ok, set_admin

SEED = Path(__file__).parent.parent / "seed" / "seed.json"


def seed(db: Session) -> int:
    """Safe to run many times. It never overwrites your edits."""
    data, added = json.loads(SEED.read_text("utf-8")), 0
    for item in data["workshops"]:
        w = WorkshopIn.model_validate(item)
        if not db.scalar(select(Workshop.id).where(Workshop.slug == w.slug)):
            db.add(Workshop(**w.model_dump(), is_hidden=False))
            added += 1
    if not db.get(SiteSettings, 1):
        db.add(SiteSettings(id=1, **SettingsIn.model_validate(data["settings"]).model_dump()))
    db.commit()
    return added


def setup(db: Session) -> None:
    """The first workshop goes only into an empty database. ADMIN_EMAIL and ADMIN_PASSWORD create
    the admin, or change the login when they are different from the saved one."""
    if not db.scalar(select(Workshop.id).limit(1)):
        seed(db)
        print("The first workshop is ready.")
    email, password = settings.admin_email, settings.admin_password
    if email and password and not password_ok(db, email, password):
        try:
            set_admin(db, email, password)
        except ValueError as e:
            sys.exit(f"ADMIN_PASSWORD: {e}")
        print("The admin login is saved.")
    if not db.get(Admin, 1):
        print("There is no admin yet. Set ADMIN_EMAIL and ADMIN_PASSWORD, and start again.")


def create_admin(db: Session) -> None:
    email = input("Admin email: ")
    password = getpass.getpass("Password (12 or more characters): ")
    if password != getpass.getpass("Same password again: "):
        sys.exit("The passwords are different. Nothing was saved.")
    try:
        set_admin(db, email, password)
    except ValueError as e:
        sys.exit(str(e))
    print("Admin saved.")


def restore() -> None:
    copies = backup.saved()
    if not copies:
        sys.exit("There is no saved copy yet.")
    for number, at in enumerate(copies, 1):
        print(f"{number:3}  {at:%d %B %Y, %H:%M} (UTC)")
    print("The copy replaces everything in the database. The data of now is saved as a new copy first.")
    choice = input("Number of the copy, or Enter to stop: ")
    if not choice.isdigit() or not 1 <= int(choice) <= len(copies):
        sys.exit("Nothing was changed.")
    data = backup.load(copies[int(choice) - 1])
    backup.save()
    with engine.begin() as c:
        backup.replace_all(c, data)
    people = len(data["tables"]["registrations"])
    print(f"Done. Registered people in this copy: {people}. If it is the wrong copy, start again.")


def main() -> None:
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    if command in ("start", "setup"):
        alembic.upgrade(tables, "head")
    with SessionLocal() as db:
        if command in ("start", "setup"):
            setup(db)
        elif command == "seed":
            print(f"Workshops added: {seed(db)}")
        elif command == "create-admin":
            create_admin(db)
        elif command == "backup":
            print(f"Saved: {backup.save():%d %B %Y, %H:%M} (UTC)")
        elif command == "restore":
            restore()
        else:
            sys.exit(__doc__)
    # In the same program, because every start of Python takes a second or more.
    if command == "start":
        backup.every_day()
        # No access log: the addresses of payment screens are secret.
        # keep_alive: the website uses each connection again and again. If the API closes a quiet one
        # after 5 seconds (the default), a busy website notices it too late, and people see an error.
        uvicorn.run("app.main:app", access_log=False, timeout_keep_alive=60)


if __name__ == "__main__":
    main()

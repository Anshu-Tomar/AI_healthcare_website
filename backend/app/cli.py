"""python -m app.cli setup         prepare the server (runs at every start, see Dockerfile)
python -m app.cli seed          add the first workshop and the refund rule
python -m app.cli create-admin  create the admin, or change email and password"""
import getpass
import json
import sys
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import SessionLocal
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
        set_admin(db, email, password)
        print("The admin login is saved.")
    if not db.get(Admin, 1):
        print("There is no admin yet. Set ADMIN_EMAIL and ADMIN_PASSWORD, and start again.")


def main() -> None:
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    with SessionLocal() as db:
        if command == "setup":
            try:
                setup(db)
            except ValueError as e:
                sys.exit(f"ADMIN_PASSWORD: {e}")
        elif command == "seed":
            print(f"Workshops added: {seed(db)}")
        elif command == "create-admin":
            email = input("Admin email: ")
            password = getpass.getpass("Password (12 or more characters): ")
            if password != getpass.getpass("Same password again: "):
                sys.exit("The passwords are different. Nothing was saved.")
            try:
                set_admin(db, email, password)
            except ValueError as e:
                sys.exit(str(e))
            print("Admin saved.")
        else:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()

"""python -m app.cli seed          add the first workshop and site settings
python -m app.cli settings      set the contact email, UPI ID and UPI name
python -m app.cli create-admin  create the admin, or change email and password"""
import getpass
import json
import sys
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import services
from .db import SessionLocal
from .models import SiteSettings, Workshop
from .schemas import SettingsIn, WorkshopIn
from .security import set_admin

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


def ask_settings(db: Session) -> None:
    """An empty answer keeps the value that is saved now."""
    site = services.get_site(db)

    def ask(question: str, name: str) -> str:
        now = getattr(site, name)
        return input(f"{question} [{now}]: ").strip() or now

    data = SettingsIn(
        contact_email=ask("Contact email for visitors", "contact_email"),
        upi_id=ask("UPI ID (only on the payment screen)", "upi_id"),
        upi_name=ask("UPI name (the name in your UPI app)", "upi_name"),
        refund_policy=site.refund_policy)
    db.merge(SiteSettings(id=1, **data.model_dump()))
    db.commit()


def main() -> None:
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    with SessionLocal() as db:
        if command == "seed":
            print(f"Workshops added: {seed(db)}")
        elif command == "settings":
            try:
                ask_settings(db)
            except ValidationError:
                sys.exit("Nothing was saved. Check the email and the UPI ID (it looks like name@bank).")
            print("Settings saved.")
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

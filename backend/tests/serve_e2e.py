"""Starts the API for the browser tests, with an empty database and a test admin.
Run by frontend/playwright.config.ts. It deletes all data in the database it gets."""
import os
import sys

url = os.environ.get("DATABASE_URL", "")
if not any(word in url.rsplit("/", 1)[-1] for word in ("test", "e2e")):
    sys.exit('The database for browser tests must have "test" or "e2e" in its name.')

import uvicorn  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402

from app import ratelimit  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.security import set_admin  # noqa: E402

command.downgrade(Config("alembic.ini"), "base")
command.upgrade(Config("alembic.ini"), "head")
with SessionLocal() as db:
    set_admin(db, os.environ["E2E_ADMIN_EMAIL"], os.environ["E2E_ADMIN_PASSWORD"])
# All tests come from one address. Each test starts like a new visitor.
app.add_api_route("/api/test/new-visitor", ratelimit.reset, methods=["POST"])
uvicorn.run(app, port=int(os.environ["PORT"]), log_level="warning")

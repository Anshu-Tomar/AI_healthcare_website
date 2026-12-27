from alembic import context

from app import models  # noqa: F401  (registers the tables)
from app.db import Base, engine


def run(connection):
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


# "restore" in app/backup.py gives its own connection, because it does everything in one transaction.
shared = context.config.attributes.get("connection")
if shared is not None:
    run(shared)
else:
    with engine.connect() as connection:
        run(connection)

import asyncio
import logging
import time
from collections.abc import AsyncIterator, Iterator
from pathlib import Path
from typing import Annotated

from alembic.config import Config
from fastapi import Depends
from psycopg import OperationalError
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

log = logging.getLogger("uvicorn.error")  # the normal log of the server
CONNECTIONS = 10
PATIENCE = 30  # seconds
engine = create_engine(settings.database_url, pool_pre_ping=True, pool_size=CONNECTIONS, max_overflow=0,
                       # Notice after 5 seconds that the other side is gone. Without this it takes minutes.
                       connect_args={"connect_timeout": 5, "tcp_user_timeout": 5000})
SessionLocal = sessionmaker(engine, expire_on_commit=False)
# Creates and changes the tables: command.upgrade(tables, "head")
tables = Config(Path(__file__).parent.parent / "alembic.ini")


@event.listens_for(engine, "do_connect")
def wait_for_database(dialect, _record, args, options):
    """The database can start after the API. And in free hosting plans it sleeps when nobody visits
    the website: the first visitor waits until it is awake, and does not see an error."""
    give_up = time.monotonic() + PATIENCE
    told = False
    while True:
        try:
            return dialect.connect(*args, **options)
        except OperationalError as e:
            if time.monotonic() > give_up:
                raise
            if not told:
                log.warning("Waiting for the database: %s", e)
                told = True
            time.sleep(0.5)


class Base(DeclarativeBase):
    pass


# When many visitors come in the same moment, some requests must wait for a database connection.
# They wait here, without a thread. If they waited in the threads of FastAPI, they would take them
# all, and the requests that have a connection could not finish: nobody would get an answer.
slots = asyncio.Semaphore(CONNECTIONS)


async def wait_for_slot() -> AsyncIterator[None]:
    async with slots:
        yield


def get_db(_: Annotated[None, Depends(wait_for_slot, scope="function")]) -> Iterator[Session]:
    with SessionLocal() as db:
        yield db


# "function": the connection is free again before the answer travels to the visitor.
Database = Annotated[Session, Depends(get_db, scope="function")]

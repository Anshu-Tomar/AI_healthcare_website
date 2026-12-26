import asyncio
from collections.abc import AsyncIterator, Iterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

CONNECTIONS = 10
engine = create_engine(settings.database_url, pool_pre_ping=True, pool_size=CONNECTIONS, max_overflow=0)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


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

"""A copy of the database, every day, in a private storage on the internet.

It works with every storage that understands the requests of Amazon S3, for example a "bucket" of
Railway. Amazon's own package for this needs much memory, so our four small requests are written here."""
import datetime as dt
import gzip
import hashlib
import hmac
import json
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

from alembic import command
from sqlalchemy import Connection, text

from .config import settings
from .db import Base, engine, log, tables
from .services import now

NAME = "backup-%Y-%m-%d-%H%M%S.json.gz"  # the time is UTC
KEEP = 30  # copies
last: dt.datetime | None = None  # the newest copy, for the admin page
problem = ""


def is_on() -> bool:
    return bool(settings.aws_s3_bucket_name)


def every_day() -> None:
    """Runs in the background as long as the server runs."""
    def work() -> None:
        while True:
            time.sleep(60)  # after a start, the visitors come first
            save_if_old()
            time.sleep(3540)

    if is_on():
        threading.Thread(target=work, daemon=True).start()


def save_if_old() -> None:
    global last, problem
    try:
        last = last or max(saved(), default=None)
        if not last or now() - last >= dt.timedelta(days=1):
            last = save()
            log.info("Backup saved")
        problem = ""
    except Exception as e:  # whatever happens here, the website goes on
        problem = str(e)
        log.error("The backup did not work: %s", e)


def save() -> dt.datetime:
    at = now().replace(microsecond=0)
    # All tables like they are in the same moment, also when somebody registers now
    with engine.connect().execution_options(isolation_level="REPEATABLE READ") as c:
        data = read_all(c)
    storage("PUT", f"{at:{NAME}}", gzip.compress(json.dumps(data, ensure_ascii=False).encode()))
    for old in saved()[KEEP:]:
        storage("DELETE", f"{old:{NAME}}")
    return at


def saved() -> list[dt.datetime]:
    """The times of all copies. The newest is first."""
    files = storage("GET", **{"list-type": "2", "prefix": "backup-"}).decode()
    names = re.findall(r"<Key>(backup-\d{4}-\d\d-\d\d-\d{6}\.json\.gz)</Key>", files)
    return sorted((dt.datetime.strptime(n, NAME).replace(tzinfo=dt.UTC) for n in names), reverse=True)


def load(at: dt.datetime) -> dict:
    return json.loads(gzip.decompress(storage("GET", f"{at:{NAME}}")))


def read_all(c: Connection) -> dict:
    """PostgreSQL writes and reads the JSON, so every date and number comes back as it was."""
    names = [t.name for t in Base.metadata.sorted_tables if t.name != "admin_sessions"]
    counters = "SELECT sequencename, last_value FROM pg_sequences WHERE last_value IS NOT NULL"
    return {
        "version": c.scalar(text("SELECT version_num FROM alembic_version")),
        "tables": {t: c.scalar(text(f"SELECT coalesce(json_agg(t), '[]') FROM {t} t")) for t in names},
        "counters": {name: value for name, value in c.execute(text(counters))},
    }


def replace_all(c: Connection, data: dict) -> None:
    """Call this in one transaction: if a step fails, the database stays as it is."""
    tables.attributes["connection"] = c
    try:
        # The copy can be older than the last change of the tables.
        command.downgrade(tables, "base")
        command.upgrade(tables, data["version"])
        for table, rows in data["tables"].items():
            insert = f"INSERT INTO {table} SELECT * FROM json_populate_recordset(NULL::{table}, :rows)"
            c.execute(text(insert), {"rows": json.dumps(rows)})
        for name, value in data["counters"].items():
            c.execute(text("SELECT setval(:name, :value)"), {"name": name, "value": value})
        command.upgrade(tables, "head")
    finally:
        del tables.attributes["connection"]


def storage(method: str, name: str = "", body: bytes = b"", **query: str) -> bytes:
    """GET, PUT or DELETE one file. GET without a name gives the list of files."""
    address, bucket = urlsplit(settings.aws_endpoint_url), settings.aws_s3_bucket_name
    if settings.aws_s3_url_style == "path":
        host, path = address.netloc, f"/{bucket}/{name}"
    else:
        host, path = f"{bucket}.{address.netloc}", f"/{name}"
    question = urlencode(sorted(query.items()), quote_via=quote)
    request = Request(urlunsplit((address.scheme, host, path, question, "")), body or None, method=method,
                      headers=sign(method, host, path, question, body, now()))
    try:
        with urlopen(request, timeout=15) as answer:
            return answer.read()
    except HTTPError as e:
        code = re.search(r"<Code>(\w+)</Code>", e.read().decode(errors="replace"))
        raise OSError(f"The storage answers {e.code} {code[1] if code else e.reason}") from None
    except URLError as e:
        raise OSError(f"The storage does not answer: {e.reason}") from None


def sign(method: str, host: str, path: str, question: str, body: bytes, at: dt.datetime) -> dict[str, str]:
    """The headers that prove who we are. Amazon calls this "Signature Version 4"."""
    region, content = settings.aws_default_region, hashlib.sha256(body).hexdigest()
    headers = {"host": host, "x-amz-content-sha256": content, "x-amz-date": f"{at:%Y%m%dT%H%M%SZ}"}
    names = ";".join(headers)
    request = "\n".join([method, path, question, *(f"{k}:{v}" for k, v in headers.items()), "", names, content])
    scope = f"{at:%Y%m%d}/{region}/s3/aws4_request"
    message = "\n".join(["AWS4-HMAC-SHA256", headers["x-amz-date"], scope,
                         hashlib.sha256(request.encode()).hexdigest()])
    key = f"AWS4{settings.aws_secret_access_key}".encode()
    for part in (*scope.split("/"), message):
        key = hmac.digest(key, part.encode(), "sha256")
    who = f"AWS4-HMAC-SHA256 Credential={settings.aws_access_key_id}/{scope}"
    return {**headers, "authorization": f"{who},SignedHeaders={names},Signature={key.hex()}"}

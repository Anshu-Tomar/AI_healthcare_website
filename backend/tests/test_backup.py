"""The daily copy goes to a small storage server that only exists in these tests."""
import datetime as dt
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from conftest import person
from sqlalchemy import select, text

from app import backup, cli
from app.config import settings
from app.db import engine
from app.models import Registration, Workshop

DAY = dt.timedelta(days=1)


@pytest.fixture
def storage(monkeypatch):
    """The files in the storage. An address of Amazon S3 looks like /bucket/file."""
    files: dict[str, bytes] = {}

    class Server(BaseHTTPRequestHandler):
        def answer(self, status=200, body=b""):
            self.send_response(status)
            self.end_headers()
            self.wfile.write(body)

        def do_PUT(self):
            files[self.path.removeprefix("/copies/")] = self.rfile.read(int(self.headers["Content-Length"]))
            self.answer()

        def do_GET(self):
            if self.path == "/copies/?list-type=2&prefix=backup-":
                names = "".join(f"<Contents><Key>{name}</Key></Contents>" for name in files)
                self.answer(body=f"<ListBucketResult>{names}</ListBucketResult>".encode())
            elif body := files.get(self.path.removeprefix("/copies/")):
                self.answer(body=body)
            else:
                self.answer(404, b"<Error><Code>NoSuchKey</Code></Error>")

        def do_DELETE(self):
            del files[self.path.removeprefix("/copies/")]
            self.answer(204)

        def log_message(self, *_):
            pass

    server = HTTPServer(("127.0.0.1", 0), Server)
    threading.Thread(target=server.serve_forever, args=(0.01,), daemon=True).start()
    monkeypatch.setattr(settings, "aws_endpoint_url", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setattr(settings, "aws_s3_bucket_name", "copies")
    monkeypatch.setattr(settings, "aws_s3_url_style", "path")
    monkeypatch.setattr(backup, "last", None)
    monkeypatch.setattr(backup, "problem", "")
    yield files
    server.shutdown()
    server.server_close()


@pytest.fixture
def at(monkeypatch):
    """The clock. It starts on 1 January 2027."""
    clock = {"now": dt.datetime(2027, 1, 1, 3, 5, tzinfo=dt.UTC)}
    monkeypatch.setattr(backup, "now", lambda: clock["now"])
    return clock


def test_the_signature_is_like_in_the_example_of_amazon(monkeypatch):
    """docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html, "Get Bucket (List Objects)" """
    monkeypatch.setattr(settings, "aws_access_key_id", "AKIAIOSFODNN7EXAMPLE")
    monkeypatch.setattr(settings, "aws_secret_access_key", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY")
    monkeypatch.setattr(settings, "aws_default_region", "us-east-1")
    headers = backup.sign("GET", "examplebucket.s3.amazonaws.com", "/", "max-keys=2&prefix=J", b"",
                          dt.datetime(2013, 5, 24, tzinfo=dt.UTC))
    assert headers["authorization"].endswith(
        "Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7")


def test_go_back_to_a_copy(client, admin, make, upi, db, storage, at, monkeypatch, capsys):
    w = make(title="Before – ₹795", summary='Two lines\nand "quotes"')
    make(slug="other", status="full")
    first = client.post("/api/workshops/demo/registrations", json=person(1)).json()
    client.post(f"/api/payments/{first['paymentToken']}/utr", json={"utr": "123456789012"})
    client.post("/api/workshops/other/waitlist", json=person(2))
    client.post("/api/notify", json={"fullName": "Later", "phone": "9876500003", "consent": True})

    def everything():
        db.rollback()
        with engine.connect() as c:
            return backup.read_all(c)

    before = everything()
    assert all(before["tables"].values())  # something in every table
    backup.save()
    client.post("/api/workshops/demo/registrations", json=person(4))
    admin.put(f"/api/admin/workshops/{w['id']}/hidden", json={"hidden": True})
    admin.put("/api/admin/settings", json={
        "upiId": "", "upiName": "", "contactEmail": "", "refundPolicy": "Changed"})
    assert everything() != before

    at["now"] += DAY
    monkeypatch.setattr("sys.argv", ["cli", "restore"])
    monkeypatch.setattr("builtins.input", lambda _: "1")
    cli.main()
    assert "Registered people in this copy: 1" in capsys.readouterr().out
    assert everything() == before
    assert len(backup.saved()) == 2  # also the data from before the restore
    # The website goes on without a new start, and the next registration gets the next number.
    assert client.get("/api/workshops/demo").json()["title"] == "Before – ₹795"
    second = client.post("/api/workshops/demo/registrations", json=person(5)).json()
    assert (first["registrationCode"], second["registrationCode"]) == ("AI-1001", "AI-1002")
    assert admin.get("/api/admin/me").status_code == 401  # a login is not part of the copy


def test_restore_without_a_correct_number_changes_nothing(make, db, storage, monkeypatch):
    monkeypatch.setattr("sys.argv", ["cli", "restore"])
    with pytest.raises(SystemExit, match="no saved copy"):
        cli.main()
    make()
    backup.save()
    for typed in ("", "2", "0", "yes"):
        monkeypatch.setattr("builtins.input", lambda _, typed=typed: typed)
        with pytest.raises(SystemExit, match="Nothing was changed"):
            cli.main()
    assert db.scalars(select(Workshop.slug)).all() == ["demo"]


def test_a_broken_copy_does_not_destroy_the_data(client, make, db, storage):
    make()
    client.post("/api/workshops/demo/registrations", json=person(1))
    backup.save()
    data = backup.load(backup.saved()[0])
    data["tables"]["registrations"][0]["workshop_id"] = 999
    with pytest.raises(Exception, match="workshop_id"), engine.begin() as c:
        backup.replace_all(c, data)
    assert db.scalar(select(Registration.full_name)) == "Secret Person1"
    assert db.scalar(text("SELECT version_num FROM alembic_version")) == data["version"]


def test_one_copy_a_day_and_the_newest_30_stay(db, storage, at):
    storage["notes.txt"] = b"not ours"
    for hours in range(0, 40 * 24, 6):
        at["now"] = dt.datetime(2027, 1, 1, 3, 5, tzinfo=dt.UTC) + dt.timedelta(hours=hours)
        backup.save_if_old()
    copies = backup.saved()
    assert (len(copies), copies[0], copies[0] - copies[-1]) == (30, backup.last, 29 * DAY)
    assert "notes.txt" in storage

    # After a new start, the server first looks into the storage.
    backup.last = None
    backup.save_if_old()
    assert backup.saved() == copies


def test_a_problem_with_the_storage_does_not_stop_the_website(admin, storage, at, monkeypatch):
    def seen():
        return admin.get("/api/admin/backup").json()

    # The admin does not have to wait for the first copy.
    assert seen() == {"on": True, "lastAt": "2027-01-01T03:05:00Z", "problem": ""}

    at["now"] += DAY
    good, settings.aws_s3_bucket_name = settings.aws_s3_bucket_name, "wrong"
    backup.save_if_old()
    assert seen()["problem"] == "The storage answers 404 NoSuchKey"
    assert seen()["lastAt"] == "2027-01-01T03:05:00Z"
    backup.last = None  # a new start
    assert seen() == {"on": True, "lastAt": None, "problem": "The storage answers 404 NoSuchKey"}

    settings.aws_s3_bucket_name = good
    with monkeypatch.context() as m:
        m.setattr(settings, "aws_endpoint_url", "http://127.0.0.1:1")
        assert seen()["problem"].startswith("The storage does not answer: ")

    backup.save_if_old()
    assert seen() == {"on": True, "lastAt": "2027-01-02T03:05:00Z", "problem": ""}


def test_backup_is_only_for_the_admin_and_can_be_off(client, admin):
    assert client.get("/api/admin/backup").status_code == 401
    assert admin.get("/api/admin/backup").json() == {"on": False, "lastAt": None, "problem": ""}

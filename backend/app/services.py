"""Business rules. No HTTP code here, so the rules are easy to test."""
import datetime as dt
from urllib.parse import quote
from zoneinfo import ZoneInfo

from sqlalchemy import func, literal, select
from sqlalchemy.orm import Session

from .models import Registration, SiteSettings, WaitlistEntry, Workshop

SEAT_STATUSES = ("payment_submitted", "paid")


def now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def public_state(w: Workshop, seats_taken: int, at: dt.datetime | None = None) -> str | None:
    """What visitors see: upcoming, full, completed, or None (not public)."""
    if w.is_hidden or w.status == "draft":
        return None
    today = (at or now()).astimezone(ZoneInfo(w.timezone)).date()
    if w.status == "completed" or w.date < today:
        return "completed"
    if w.status == "full" or seats_taken >= w.seats_total:
        return "full"
    return "upcoming"


def seats_taken(db: Session, workshop_id: int | None = None) -> dict[int, int]:
    q = (select(Registration.workshop_id, func.count())
         .where(Registration.status.in_(SEAT_STATUSES)).group_by(Registration.workshop_id))
    if workshop_id is not None:
        q = q.where(Registration.workshop_id == workshop_id)
    return {row[0]: row[1] for row in db.execute(q)}


def people_counts(db: Session) -> dict[int, dict[str, int]]:
    """For the admin: how many people each workshop has in each status, and on the waiting list."""
    counts: dict[int, dict[str, int]] = {}
    statuses = select(Registration.workshop_id, Registration.status, func.count()).group_by(
        Registration.workshop_id, Registration.status)
    waiting = select(WaitlistEntry.workshop_id, literal("waiting"), func.count()).group_by(
        WaitlistEntry.workshop_id)
    for workshop_id, name, n in db.execute(statuses.union_all(waiting)):
        counts.setdefault(workshop_id, {})[name] = n
    return counts


def state_of(db: Session, w: Workshop) -> str | None:
    return public_state(w, seats_taken(db, w.id).get(w.id, 0))


def seats_left(w: Workshop, seats_taken: int) -> int | None:
    """The number for "7 seats left". None while more than half of the seats are free,
    so a new workshop does not look empty."""
    left = w.seats_total - seats_taken
    return left if 0 < left <= max(1, w.seats_total / 2) else None


def upi_link(upi_id: str, upi_name: str, amount: int, code: str) -> str:
    def e(value) -> str:
        return quote(str(value), safe="")
    return f"upi://pay?pa={e(upi_id)}&pn={e(upi_name)}&am={e(amount)}&cu=INR&tn={e(code)}"


def get_site(db: Session) -> SiteSettings:
    return db.get(SiteSettings, 1) or SiteSettings(
        id=1, upi_id="", upi_name="", contact_email="", refund_policy="")


def payment_screen(status: str, state: str | None, has_upi: bool) -> str:
    if status == "paid":
        return "paid"
    if status == "payment_submitted":
        return "submitted"
    if state == "full":
        return "waiting_list"
    if state != "upcoming":
        return "closed"
    return "pay" if has_upi else "not_ready"


def csv_safe(value) -> str:
    """Stop Excel from running text like '=HYPERLINK(...)' as a formula."""
    s = "" if value is None else str(value)
    return "'" + s if s.startswith(("=", "+", "-", "@", "\t", "\r")) else s

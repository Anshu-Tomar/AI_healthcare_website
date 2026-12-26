import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import link_picture, services
from . import schemas as s
from .db import Database
from .models import NotifyRequest, Registration, WaitlistEntry, Workshop, registration_number
from .ratelimit import hit, limit

router = APIRouter(prefix="/api")

# Many Indian phones share one IP address (mobile networks), so form limits are not too small.
form_limit = Depends(limit("form", 20, 600))
payment_limit = Depends(limit("payment", 120, 600))


def fail(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status, {"code": code, "message": message})


def shown(cls, w: Workshop, state: str, **calculated):
    calculated["status"] = state
    data = {name: getattr(w, name) for name in cls.model_fields if name not in calculated}
    return cls(**data, **calculated)


def details(db: Session, w: Workshop, state: str) -> s.WorkshopPublic:
    left = services.seats_left(w, services.seats_taken(db, w.id).get(w.id, 0))
    return shown(s.WorkshopPublic, w, state, seats_left=left if state == "upcoming" else None,
                 link_picture=link_picture.address(w, state))


def public_workshop(db: Session, slug: str) -> tuple[Workshop, str]:
    w = db.scalar(select(Workshop).where(Workshop.slug == slug))
    state = services.state_of(db, w) if w else None
    if not state:
        raise fail(404, "not_found", "We could not find this workshop.")
    return w, state


def reject_spam(data: s.ContactIn) -> None:
    if data.website:
        raise fail(400, "rejected", "We could not send this form. Please try again.")


def contact_fields(data: s.ContactIn) -> dict:
    return data.model_dump(exclude={"consent", "website", "payment_token"})


def check_fee(w: Workshop, label: str) -> dict:
    fee = next((f for f in w.fees if f["label"] == label), None)
    if not fee:
        raise fail(422, "unknown_fee", "The fees have changed. Please load this page again.")
    return fee


@router.get("/health")
def health(db: Database):
    db.execute(select(1))
    return {"ok": True}


@router.get("/site", response_model=s.SiteOut)
def site(db: Database):
    return services.get_site(db)


@router.get("/home", response_model=s.HomeOut)
def home(db: Database):
    taken = services.seats_taken(db)
    rows = db.scalars(select(Workshop).order_by(Workshop.date, Workshop.start_time, Workshop.id)).all()
    states = [(w, services.public_state(w, taken.get(w.id, 0))) for w in rows]
    active = [x for x in states if x[1] in ("upcoming", "full")]
    past = [x for x in reversed(states) if x[1] == "completed"]
    return s.HomeOut(
        hero=details(db, *active[0]) if active else None,
        upcoming=[shown(s.WorkshopCard, *x) for x in active[1:]],
        past=[shown(s.WorkshopCard, *x) for x in past],
    )


@router.get("/workshops/{slug}", response_model=s.WorkshopPublic)
def workshop(slug: str, db: Database):
    return details(db, *public_workshop(db, slug))


def picture(texts: link_picture.Texts) -> Response:
    return Response(link_picture.draw(texts), media_type="image/png",
                    headers={"Cache-Control": "public, max-age=86400"})


@router.get("/link-picture.png", response_class=Response)
def website_picture():
    """For links to pages that are not about one workshop."""
    return picture(link_picture.WEBSITE)


@router.get("/workshops/{slug}/link-picture.png", response_class=Response)
def workshop_picture(slug: str, db: Database):
    return picture(link_picture.texts(*public_workshop(db, slug)))


@router.post("/workshops/{slug}/registrations", response_model=s.RegistrationOut,
             status_code=201, dependencies=[form_limit])
def register(slug: str, data: s.RegistrationIn, db: Database):
    reject_spam(data)
    w, state = public_workshop(db, slug)
    if state == "full":
        raise fail(409, "full", "This workshop is full. You can join the waiting list.")
    if state != "upcoming":
        raise fail(409, "closed", "Registration for this workshop is closed.")
    fee = check_fee(w, data.fee_label)
    token = data.payment_token or secrets.token_urlsafe(24)
    reg = Registration(
        **contact_fields(data), workshop_id=w.id, amount=fee["amount"], status="registered",
        code=f"AI-{db.scalar(select(registration_number.next_value()))}", payment_token=token)
    db.add(reg)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        # A bad connection can lose our answer. The next try has the same secret token, so it is
        # the same person: open the first registration, or they would never see their code.
        reg = db.scalar(select(Registration).where(
            Registration.workshop_id == w.id, Registration.phone == data.phone,
            Registration.payment_token == token))
        if not reg:
            raise fail(409, "duplicate", "This number is already registered for this workshop.")
    return s.RegistrationOut(registration_code=reg.code, payment_token=reg.payment_token)


@router.post("/workshops/{slug}/waitlist", response_model=s.Message,
             status_code=201, dependencies=[form_limit])
def join_waitlist(slug: str, data: s.RegistrationIn, db: Database):
    reject_spam(data)
    w, state = public_workshop(db, slug)
    if state == "upcoming":
        raise fail(409, "not_full", "A seat is free again. You can register now.")
    if state != "full":
        raise fail(409, "closed", "Registration for this workshop is closed.")
    check_fee(w, data.fee_label)
    has_seat = db.scalar(select(Registration.id).where(
        Registration.workshop_id == w.id, Registration.phone == data.phone,
        Registration.status.in_(services.SEAT_STATUSES)))
    if has_seat:
        raise fail(409, "duplicate", "This number is already registered for this workshop.")
    db.add(WaitlistEntry(**contact_fields(data), workshop_id=w.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise fail(409, "duplicate", "This number is already on the waiting list.")
    return s.Message(message="You are on the waiting list. We will message you on WhatsApp if a seat opens.")


@router.post("/notify", response_model=s.Message, status_code=201, dependencies=[form_limit])
def notify_me(data: s.ContactIn, db: Database):
    reject_spam(data)
    db.add(NotifyRequest(**contact_fields(data)))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # Already on the list: the result for the person is the same.
    return s.Message(message="Thank you. We will message you on WhatsApp when the next workshop is ready.")


def find_payment(db: Session, token: str, lock: bool = False) -> Registration:
    q = select(Registration).where(Registration.payment_token == token)
    reg = db.scalar(q.with_for_update() if lock else q)
    if not reg:
        raise fail(404, "not_found", "We could not find this registration.")
    return reg


def payment_out(db: Session, reg: Registration) -> s.PaymentOut:
    site, w = services.get_site(db), reg.workshop
    screen = services.payment_screen(
        reg.status, services.state_of(db, w), bool(site.upi_id and site.upi_name))
    paying = screen == "pay"
    fee = next((f for f in w.fees if f["label"] == reg.fee_label), {})
    return s.PaymentOut(
        registration_code=reg.code, workshop_slug=w.slug, workshop_title=w.title,
        fee_label=reg.fee_label, amount=reg.amount, status=reg.status, screen=screen,
        # "registered" with a UTR means: the admin did not find this payment.
        utr=None if reg.status == "registered" else reg.utr,
        upi=s.UpiOut(id=site.upi_id, name=site.upi_name, link=services.upi_link(
            site.upi_id, site.upi_name, reg.amount, reg.code)) if paying else None,
        payment_url=fee.get("payment_url") if paying else None)


@router.post("/payments/find", response_model=s.RegistrationOut, dependencies=[form_limit])
def continue_payment(data: s.FindPaymentIn, db: Database):
    """'Continue my payment', for people who closed the payment page."""
    # The codes are numbers in a row. This stops someone from trying them all with one phone number.
    hit("find", data.phone, 10, 3600)
    reg = db.scalar(select(Registration).where(
        Registration.phone == data.phone, Registration.code == data.registration_code))
    if not reg:
        raise fail(404, "not_found", "We could not find this number and code. Please check both.")
    return s.RegistrationOut(registration_code=reg.code, payment_token=reg.payment_token)


@router.get("/payments/{token}", response_model=s.PaymentOut, dependencies=[payment_limit])
def get_payment(token: str, db: Database):
    return payment_out(db, find_payment(db, token))


@router.post("/payments/{token}/utr", response_model=s.PaymentOut, dependencies=[form_limit])
def submit_utr(token: str, data: s.UtrIn, db: Database):
    """Save the UTR, even if the last seat was taken a moment ago.

    At this point the person says they already sent money. Refusing would lose
    the record of it. The admin sees seatsTaken > seatsTotal and can refund.
    """
    reg = find_payment(db, token, lock=True)
    if reg.status == "paid":
        raise fail(409, "already_paid", "Your payment is already confirmed.")
    reg.utr, reg.status, reg.utr_submitted_at = data.utr, "payment_submitted", services.now()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise fail(409, "utr_used", "This transaction number was already used. Please check it.")
    return payment_out(db, reg)

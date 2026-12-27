import csv
import io
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import backup, services
from . import schemas as s
from .config import settings
from .db import Database, log
from .models import NotifyRequest, Registration, SiteSettings, WaitlistEntry, Workshop
from .ratelimit import client_ip, limit
from .security import (COOKIE, SESSION_HOURS, end_session, one_login_at_a_time, password_ok,
                       require_admin, start_session)

public = APIRouter(prefix="/api/admin")
router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


@public.post("/login", response_model=s.Message, dependencies=[
    Depends(limit("login", 10, 900)), Depends(one_login_at_a_time, scope="function")])
def login(data: s.LoginIn, request: Request, response: Response, db: Database):
    ok = password_ok(db, data.email, data.password)
    # Your own internet address here means that REAL_IP_HEADER is correct.
    log.info("Admin login from %s: %s", client_ip(request), "ok" if ok else "wrong email or password")
    if not ok:
        raise HTTPException(401, "Wrong email or password.")
    # SameSite=strict: other websites cannot send requests as the admin (CSRF).
    response.set_cookie(COOKIE, start_session(db), max_age=SESSION_HOURS * 3600, httponly=True,
                        secure=settings.is_production, samesite="strict", path="/api/admin")
    return s.Message(message="Logged in.")


@public.post("/logout", response_model=s.Message)
def logout(request: Request, response: Response, db: Database):
    end_session(db, request.cookies.get(COOKIE, ""))
    response.delete_cookie(COOKIE, path="/api/admin")
    return s.Message(message="Logged out.")


@router.get("/me", response_model=s.Message)
def me():
    return s.Message(message="Logged in.")


# ---------- Settings ----------

@router.get("/settings", response_model=s.SettingsOut)
def read_settings(db: Database):
    return services.get_site(db)


@router.put("/settings", response_model=s.SettingsOut)
def save_settings(data: s.SettingsIn, db: Database):
    row = db.merge(SiteSettings(id=1, **data.model_dump()))
    db.commit()
    return row


@router.get("/backup", response_model=s.BackupOut)
def read_backup():
    if backup.is_on() and not backup.last:  # right after a start, nothing is known yet
        backup.save_if_old()
    return s.BackupOut(on=backup.is_on(), last_at=backup.last, problem=backup.problem)


# ---------- Workshops ----------

def find(db: Session, model, item_id: int):
    row = db.get(model, item_id)
    if not row:
        raise HTTPException(404, "Not found.")
    return row


def admin_view(w: Workshop, people: dict[str, int]) -> s.WorkshopAdmin:
    to_check, paid = people.get("payment_submitted", 0), people.get("paid", 0)
    calculated = {
        "public_state": services.public_state(w, to_check + paid) or "not public",
        "seats_taken": to_check + paid, "to_check": to_check,
        "not_paid": people.get("registered", 0), "waiting": people.get("waiting", 0)}
    data = {n: getattr(w, n) for n in s.WorkshopAdmin.model_fields if n not in calculated}
    return s.WorkshopAdmin(**data, **calculated)


def show(db: Session, w: Workshop) -> s.WorkshopAdmin:
    return admin_view(w, services.people_counts(db).get(w.id, {}))


def save(db: Session, w: Workshop) -> s.WorkshopAdmin:
    db.add(w)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        message = "Another workshop already has this web address."
        raise HTTPException(409, {"code": "slug_used", "message": message,
                                  "errors": [{"field": "slug", "message": message}]})
    return show(db, w)


@router.get("/workshops", response_model=list[s.WorkshopAdmin])
def list_workshops(db: Database):
    people = services.people_counts(db)
    return [admin_view(w, people.get(w.id, {}))
            for w in db.scalars(select(Workshop).order_by(Workshop.date.desc(), Workshop.id.desc()))]


@router.post("/workshops", response_model=s.WorkshopAdmin, status_code=201)
def add_workshop(data: s.WorkshopIn, db: Database):
    return save(db, Workshop(**data.model_dump(), is_hidden=False))


@router.get("/workshops/{workshop_id}", response_model=s.WorkshopAdmin)
def read_workshop(workshop_id: int, db: Database):
    return show(db, find(db, Workshop, workshop_id))


@router.put("/workshops/{workshop_id}", response_model=s.WorkshopAdmin)
def edit_workshop(workshop_id: int, data: s.WorkshopIn, db: Database):
    w = find(db, Workshop, workshop_id)
    for name, value in data.model_dump().items():
        setattr(w, name, value)
    return save(db, w)


@router.post("/workshops/{workshop_id}/duplicate", response_model=s.WorkshopAdmin, status_code=201)
def duplicate_workshop(workshop_id: int, db: Database):
    """The copy is a draft, so it is not public until the admin checks it."""
    w = find(db, Workshop, workshop_id)
    used = set(db.scalars(select(Workshop.slug)))
    n = 1
    while (slug := f"{w.slug[:90]}-copy{'' if n == 1 else f'-{n}'}") in used:
        n += 1
    data = {name: getattr(w, name) for name in s.WorkshopFields.model_fields}
    return save(db, Workshop(**{**data, "slug": slug, "status": "draft"}, is_hidden=False))


@router.put("/workshops/{workshop_id}/hidden", response_model=s.WorkshopAdmin)
def hide_workshop(workshop_id: int, data: s.HideIn, db: Database):
    w = find(db, Workshop, workshop_id)
    w.is_hidden = data.hidden
    return save(db, w)


# ---------- People ----------

def registrations_of(db: Session, workshop_id: int):
    find(db, Workshop, workshop_id)
    return db.scalars(select(Registration).where(Registration.workshop_id == workshop_id)
                      .order_by(Registration.id)).all()


@router.get("/workshops/{workshop_id}/registrations", response_model=list[s.RegistrationAdmin])
def list_registrations(workshop_id: int, db: Database):
    return registrations_of(db, workshop_id)


@router.get("/workshops/{workshop_id}/registrations.csv")
def export_csv(workshop_id: int, db: Database):
    columns = ["code", "full_name", "phone", "email", "fee_label", "amount", "status", "utr",
               "utm_source", "utm_medium", "utm_campaign", "created_at", "paid_at"]
    w = find(db, Workshop, workshop_id)

    def cell(value, column: str) -> str:
        if isinstance(value, datetime):
            return f"{value.astimezone(ZoneInfo(w.timezone)):%Y-%m-%d %H:%M}"
        if column == "utr" and value:
            return f"{value[:4]} {value[4:8]} {value[8:]}"  # Excel shows long numbers as 4.27E+11
        return services.csv_safe(value)

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(columns)
    for r in registrations_of(db, workshop_id):
        writer.writerow([cell(getattr(r, c), c) for c in columns])
    # The BOM makes Excel show Hindi and other non-English names correctly.
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="registrations-{w.slug}.csv"'})


@router.get("/workshops/{workshop_id}/waitlist", response_model=list[s.WaitlistOut])
def list_waitlist(workshop_id: int, db: Database):
    find(db, Workshop, workshop_id)
    return db.scalars(select(WaitlistEntry).where(WaitlistEntry.workshop_id == workshop_id)
                      .order_by(WaitlistEntry.id)).all()


@router.get("/notify", response_model=list[s.ContactOut])
def list_notify(db: Database):
    return db.scalars(select(NotifyRequest).order_by(NotifyRequest.id)).all()


@router.put("/registrations/{item_id}/status", response_model=s.RegistrationAdmin)
def set_status(item_id: int, data: s.StatusIn, db: Database):
    reg = find(db, Registration, item_id)
    if data.status != reg.status:
        reg.status = data.status
        reg.paid_at = services.now() if data.status == "paid" else None
        db.commit()
    return reg


def remove(db: Session, model, item_id: int) -> Response:
    db.delete(find(db, model, item_id))
    db.commit()
    return Response(status_code=204)


# For people who ask us to delete their data (see the privacy page).
@router.delete("/registrations/{item_id}", status_code=204)
def delete_registration(item_id: int, db: Database):
    return remove(db, Registration, item_id)


@router.delete("/waitlist/{item_id}", status_code=204)
def delete_waitlist(item_id: int, db: Database):
    return remove(db, WaitlistEntry, item_id)


@router.delete("/notify/{item_id}", status_code=204)
def delete_notify(item_id: int, db: Database):
    return remove(db, NotifyRequest, item_id)

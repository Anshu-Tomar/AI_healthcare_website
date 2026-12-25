import datetime as dt

from sqlalchemy import (Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, Sequence,
                        String, Text, UniqueConstraint, func)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

registration_number = Sequence("registration_number_seq", start=1001, metadata=Base.metadata)


class Workshop(Base):
    __tablename__ = "workshops"
    __table_args__ = (
        CheckConstraint("status IN ('draft','upcoming','full','completed')", name="workshop_status"),
        CheckConstraint("seats_total > 0", name="workshop_seats"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    status: Mapped[str] = mapped_column(String(20))
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    hook: Mapped[str] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(Text)
    date: Mapped[dt.date] = mapped_column(Date, index=True)
    start_time: Mapped[str] = mapped_column(String(5), default="")  # "HH:MM", or "" = not decided
    timezone: Mapped[str] = mapped_column(String(64))
    duration_minutes: Mapped[int] = mapped_column(Integer)
    mode: Mapped[str] = mapped_column(String(100))
    level: Mapped[str] = mapped_column(String(100))
    audience: Mapped[list] = mapped_column(JSONB, default=list)
    outcomes: Mapped[list] = mapped_column(JSONB, default=list)
    agenda: Mapped[list] = mapped_column(JSONB, default=list)
    fees: Mapped[list] = mapped_column(JSONB, default=list)
    seats_total: Mapped[int] = mapped_column(Integer)
    instructor: Mapped[dict] = mapped_column(JSONB)
    faqs: Mapped[list] = mapped_column(JSONB, default=list)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ContactMixin:
    """Fields shared by every form: who, consent, and which ad they came from."""
    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(10))
    consent_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    utm_source: Mapped[str] = mapped_column(String(200), default="")
    utm_medium: Mapped[str] = mapped_column(String(200), default="")
    utm_campaign: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Registration(ContactMixin, Base):
    __tablename__ = "registrations"
    __table_args__ = (
        UniqueConstraint("workshop_id", "phone", name="one_registration_per_phone"),
        CheckConstraint("status IN ('registered','payment_submitted','paid')", name="registration_status"),
    )

    workshop_id: Mapped[int] = mapped_column(ForeignKey("workshops.id"), index=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)
    # Secret part of the payment link. The code is easy to guess, this is not.
    payment_token: Mapped[str] = mapped_column(String(64), unique=True)
    email: Mapped[str] = mapped_column(String(254))
    fee_label: Mapped[str] = mapped_column(String(100))
    amount: Mapped[int] = mapped_column(Integer)  # copied, so later fee edits do not change it
    status: Mapped[str] = mapped_column(String(20), default="registered")
    utr: Mapped[str | None] = mapped_column(String(12), unique=True)
    utr_submitted_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    paid_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    workshop: Mapped[Workshop] = relationship()


class WaitlistEntry(ContactMixin, Base):
    __tablename__ = "waitlist"
    __table_args__ = (UniqueConstraint("workshop_id", "phone", name="one_waitlist_per_phone"),)

    workshop_id: Mapped[int] = mapped_column(ForeignKey("workshops.id"), index=True)
    email: Mapped[str] = mapped_column(String(254))
    fee_label: Mapped[str] = mapped_column(String(100))


class NotifyRequest(ContactMixin, Base):
    """'Notify me' form, shown when there is no upcoming workshop."""
    __tablename__ = "notify_requests"
    __table_args__ = (UniqueConstraint("phone", name="one_notify_per_phone"),)


class SiteSettings(Base):
    """One row (id=1), edited by the admin."""
    __tablename__ = "site_settings"
    __table_args__ = (CheckConstraint("id = 1", name="single_settings_row"),)

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    upi_id: Mapped[str] = mapped_column(String(100), default="")
    upi_name: Mapped[str] = mapped_column(String(100), default="")
    contact_email: Mapped[str] = mapped_column(String(254), default="")
    refund_policy: Mapped[str] = mapped_column(Text, default="")


class Admin(Base):
    __tablename__ = "admin"
    __table_args__ = (CheckConstraint("id = 1", name="single_admin"),)

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    email: Mapped[str] = mapped_column(String(254))
    password_hash: Mapped[str] = mapped_column(String(255))


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True))

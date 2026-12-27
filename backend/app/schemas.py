import datetime as dt
import re
from typing import Annotated, Literal
from zoneinfo import available_timezones

from pydantic import (AfterValidator, BaseModel, BeforeValidator, ConfigDict, EmailStr, Field,
                      StringConstraints, TypeAdapter, ValidationInfo, WrapValidator, field_validator)
from pydantic.alias_generators import to_camel


def text(max_length: int, min_length: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


def clean_phone(value):
    """Accept '+91 98765 43210', '098765-43210' and so on. Store 10 digits."""
    if not isinstance(value, str):
        raise ValueError("Enter a 10-digit Indian mobile number.")
    digits = re.sub(r"[\s\-()]", "", value)
    digits = re.sub(r"^(\+91|91(?=\d{10}$)|0(?=\d{10}$))", "", digits)
    if not re.fullmatch(r"[6-9][0-9]{9}", digits):
        raise ValueError("Enter a 10-digit Indian mobile number.")
    return digits


def clean_email(value, check):
    """pydantic checks the email, but its own error text is too technical for visitors."""
    try:
        return check(value)
    except ValueError:
        raise ValueError("Enter a full email address, like name@example.com.")


def clean_code(value):
    """Accept 'AI-1042', 'ai 1042' and '1042'. Return 'AI-1042'."""
    match = re.fullmatch(r"\W*(?:ai)?\W*([0-9]{4,9})\W*", value, re.I) if isinstance(value, str) else None
    if not match:
        raise ValueError("Enter your registration code, like AI-1042.")
    return f"AI-{match[1]}"


def https_url(value: str | None) -> str | None:
    if not value:
        return None
    if not re.fullmatch(r"https://\S+", value):
        raise ValueError("The link must start with https://")
    return value


Phone = Annotated[str, BeforeValidator(clean_phone)]
Email = Annotated[EmailStr, WrapValidator(clean_email)]
EMAIL = TypeAdapter(Email)
RegistrationCode = Annotated[str, BeforeValidator(clean_code)]
OptionalUrl = Annotated[str | None, Field(max_length=500), AfterValidator(https_url)]
WorkshopStatus = Literal["draft", "upcoming", "full", "completed"]
RegistrationStatus = Literal["registered", "payment_submitted", "paid"]


class Api(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class ApiIn(Api):
    model_config = ConfigDict(extra="forbid")


# ---------- Workshops ----------

class AgendaItem(Api):
    time: text(50, 0) = ""  # not needed
    topic: text(300)


class Fee(Api):
    label: text(100, 0) = ""  # not needed when there is only one fee
    amount: int = Field(ge=1, le=100_000)
    payment_url: OptionalUrl = None


class Instructor(Api):
    name: text(100)
    bio: text(2000)
    photo_url: OptionalUrl = None


class Faq(Api):
    question: text(300)
    answer: text(2000)


class WorkshopFields(Api):
    slug: Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=100)]
    status: WorkshopStatus
    hook: text(200)
    title: text(200)
    summary: text(2000)
    date: dt.date
    start_time: str = ""
    timezone: str = "Asia/Kolkata"
    duration_minutes: int = Field(ge=1, le=1440)
    mode: text(100)
    level: text(100)
    audience: list[text(300)] = []
    outcomes: list[text(300)] = []
    agenda: list[AgendaItem] = []
    fees: list[Fee] = Field([], validate_default=True)  # so check_fees also sees a missing list
    seats_total: int = Field(ge=1, le=10_000)
    instructor: Instructor
    faqs: list[Faq] = []


class WorkshopIn(ApiIn, WorkshopFields):
    @field_validator("start_time")
    @classmethod
    def check_time(cls, v: str) -> str:
        if v and not re.fullmatch(r"([01][0-9]|2[0-3]):[0-5][0-9]", v):
            raise ValueError('Use 24-hour time like "18:30", or leave it empty.')
        return v

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, v: str) -> str:
        if v not in available_timezones():
            raise ValueError("Unknown timezone.")
        return v

    @field_validator("fees")
    @classmethod
    def check_fees(cls, v: list[Fee], info: ValidationInfo) -> list[Fee]:
        labels = [f.label.lower() for f in v]
        if len(labels) > 1 and (len(labels) != len(set(labels)) or "" in labels):
            raise ValueError("With two or more fees, each fee needs its own name.")
        if not v and info.data.get("status") != "draft":
            raise ValueError("Add at least one fee before you publish.")
        return v


class WorkshopPublic(WorkshopFields):
    # Calculated from date and seats. Never "draft". See services.public_state.
    status: Literal["upcoming", "full", "completed"]
    seats_left: int | None  # see services.seats_left
    link_picture: str  # see link_picture.py


class WorkshopCard(Api):
    slug: str
    status: Literal["upcoming", "full", "completed"]
    hook: str
    title: str
    summary: str
    date: dt.date
    start_time: str
    timezone: str
    duration_minutes: int
    mode: str
    level: str


class HomeOut(Api):
    hero: WorkshopPublic | None
    upcoming: list[WorkshopCard]
    past: list[WorkshopCard]


class SiteOut(Api):
    contact_email: str
    refund_policy: str


# ---------- Public forms ----------

class ContactIn(ApiIn):
    full_name: text(100, 2)
    phone: Phone
    consent: Literal[True]
    utm_source: text(200, 0) = ""
    utm_medium: text(200, 0) = ""
    utm_campaign: text(200, 0) = ""
    website: str = Field("", max_length=500)  # hidden spam field, people never see it


class RegistrationIn(ContactIn):
    email: Email
    fee_label: text(100, 0) = ""
    # Made by the browser, so it can safely try again: see register() in routes_public.py.
    payment_token: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{32,64}$")] | None = None


class RegistrationOut(Api):
    registration_code: str
    payment_token: str


class FindPaymentIn(ApiIn):
    phone: Phone
    registration_code: RegistrationCode


class UtrIn(ApiIn):
    utr: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{12}$")]


class UpiOut(Api):
    id: str
    name: str
    link: str


class PaymentOut(Api):
    """What the payment screen shows. No name, phone or email here."""
    registration_code: str
    workshop_slug: str
    workshop_title: str
    fee_label: str
    amount: int
    status: RegistrationStatus
    utr: str | None  # so people can check what they typed
    screen: Literal["pay", "submitted", "paid", "waiting_list", "closed", "not_ready"]
    upi: UpiOut | None = None
    payment_url: str | None = None


class Message(Api):
    message: str


# ---------- Admin ----------

class LoginIn(ApiIn):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class SettingsIn(ApiIn):
    upi_id: text(100, 0) = ""
    upi_name: text(100, 0) = ""
    contact_email: text(254, 0) = ""
    refund_policy: text(2000, 0) = ""

    @field_validator("upi_id")
    @classmethod
    def check_upi_id(cls, v: str) -> str:
        if v and not re.fullmatch(r"[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,30}", v):
            raise ValueError("A UPI ID looks like name@bank.")
        return v

    @field_validator("contact_email")
    @classmethod
    def check_contact_email(cls, v: str) -> str:
        return EMAIL.validate_python(v) if v else ""


class SettingsOut(Api):
    upi_id: str
    upi_name: str
    contact_email: str
    refund_policy: str


class BackupOut(Api):
    on: bool
    last_at: dt.datetime | None
    problem: str  # why the last try did not work


class WorkshopAdmin(WorkshopFields):
    id: int
    is_hidden: bool
    public_state: Literal["upcoming", "full", "completed", "not public"]
    seats_taken: int  # to_check + paid
    to_check: int  # the person sent a transaction number
    not_paid: int
    waiting: int


class HideIn(ApiIn):
    hidden: bool


class StatusIn(ApiIn):
    status: RegistrationStatus


class ContactOut(Api):
    id: int
    full_name: str
    phone: str
    utm_source: str
    utm_medium: str
    utm_campaign: str
    created_at: dt.datetime


class WaitlistOut(ContactOut):
    email: str
    fee_label: str


class RegistrationAdmin(WaitlistOut):
    code: str
    payment_token: str
    amount: int
    status: RegistrationStatus
    utr: str | None
    utr_submitted_at: dt.datetime | None
    paid_at: dt.datetime | None

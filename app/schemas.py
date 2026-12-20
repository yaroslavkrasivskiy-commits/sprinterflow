"""Pydantic-схеми: перевірка вхідних даних і формат відповідей API."""
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- довідники ----------
class CityOut(ORM):
    id: int
    name: str
    state: str
    lat: float
    lon: float
    label: str


# ---------- користувачі ----------
class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(ORM):
    id: int
    email: str
    full_name: str
    role: str
    driver_id: int | None
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


EMAIL_RE = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class UserIn(BaseModel):
    email: str = Field(pattern=EMAIL_RE, max_length=120)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8)
    role: Literal["admin", "dispatcher", "driver"]
    driver_id: int | None = None


# ---------- брокери ----------
class BrokerIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    mc_number: str = Field(pattern=r"^MC-?\d{5,8}$")
    contact_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    payment_terms_days: int = Field(30, ge=0, le=120)
    notes: str | None = None


class BrokerOut(ORM, BrokerIn):
    id: int
    email: str | None = None


# ---------- фургони ----------
class VehicleIn(BaseModel):
    unit_number: str = Field(min_length=1, max_length=20)
    model: str = "Mercedes-Benz Sprinter 170"
    cargo_length_in: int = Field(gt=0, le=300)
    cargo_width_in: int = Field(gt=0, le=120)
    cargo_height_in: int = Field(gt=0, le=120)
    max_payload_lb: int = Field(gt=0, le=10000)
    is_active: bool = True


class VehicleOut(ORM, VehicleIn):
    id: int


# ---------- водії ----------
class DriverIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=30)
    email: EmailStr | None = None
    home_city_id: int
    current_city_id: int
    rate_per_mile: Decimal = Field(gt=0, le=10)
    status: Literal["available", "on_trip", "off_duty"] = "available"
    vehicle_id: int | None = None


class DriverOut(ORM):
    id: int
    full_name: str
    phone: str
    email: str | None
    home_city: CityOut
    current_city: CityOut
    rate_per_mile: Decimal
    status: str
    vehicle: VehicleOut | None


# ---------- вантажі ----------
class LoadIn(BaseModel):
    reference: str = Field(min_length=1, max_length=40)
    broker_id: int
    source: Literal["DAT", "Truckstop", "email", "phone"] = "DAT"
    pickup_city_id: int
    delivery_city_id: int
    pickup_at: datetime
    delivery_at: datetime
    loaded_miles: int | None = Field(None, gt=0, le=5000)
    weight_lb: int = Field(gt=0, le=10000)
    pieces: int = Field(1, ge=1, le=100)
    length_in: int = Field(48, gt=0, le=300)
    width_in: int = Field(40, gt=0, le=120)
    height_in: int = Field(48, gt=0, le=120)
    broker_rate: Decimal = Field(gt=0, le=100000)
    notes: str | None = None

    @model_validator(mode="after")
    def check(self):
        if self.pickup_city_id == self.delivery_city_id:
            raise ValueError("Місто завантаження і доставки не можуть збігатися")
        if self.delivery_at <= self.pickup_at:
            raise ValueError("Доставка має бути пізніше за завантаження")
        return self


class LoadOut(ORM):
    id: int
    reference: str
    broker: BrokerOut
    source: str
    pickup_city: CityOut
    delivery_city: CityOut
    pickup_at: datetime
    delivery_at: datetime
    loaded_miles: int
    weight_lb: int
    pieces: int
    length_in: int
    width_in: int
    height_in: int
    broker_rate: Decimal
    status: str
    notes: str | None
    created_at: datetime
    trip_id: int | None = None


class EconomicsOut(BaseModel):
    loaded_miles: int
    deadhead_miles: int
    total_miles: int
    broker_rate: Decimal
    driver_pay: Decimal
    margin_amount: Decimal
    margin_percent: Decimal
    broker_rpm: Decimal
    max_driver_pay: Decimal
    meets_min_margin: bool


class CandidateOut(BaseModel):
    driver: DriverOut
    deadhead_miles: int
    hours_to_pickup: float
    economics: EconomicsOut
    score: float
    eligible: bool
    reasons: list[str]


# ---------- рейси ----------
class BookIn(BaseModel):
    driver_id: int


class StatusIn(BaseModel):
    status: str
    comment: str | None = Field(None, max_length=255)


class HistoryOut(ORM):
    from_status: str | None
    to_status: str
    changed_at: datetime
    comment: str | None
    changed_by: UserOut


class DocumentOut(ORM):
    id: int
    doc_type: str
    filename: str
    size_bytes: int
    uploaded_at: datetime


class TripOut(ORM):
    id: int
    load: LoadOut
    driver: DriverOut
    vehicle: VehicleOut
    dispatcher: UserOut
    deadhead_miles: int
    broker_rate: Decimal
    driver_pay: Decimal
    margin_amount: Decimal
    margin_percent: Decimal
    status: str
    booked_at: datetime
    delivered_at: datetime | None
    closed_at: datetime | None
    history: list[HistoryOut] = []
    documents: list[DocumentOut] = []
    next_statuses: list[str] = []

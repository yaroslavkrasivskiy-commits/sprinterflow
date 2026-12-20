"""ORM-моделі (таблиці бази даних)."""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean, DateTime, Enum, Float, ForeignKey, Integer, Numeric, String, Text, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

ROLES = ("admin", "dispatcher", "driver")
DRIVER_STATUSES = ("available", "on_trip", "off_duty")
LOAD_STATUSES = ("new", "booked", "cancelled", "expired")
LOAD_SOURCES = ("DAT", "Truckstop", "email", "phone")
TRIP_STATUSES = (
    "booked", "dispatched", "at_pickup", "loaded", "in_transit",
    "delivered", "pod_received", "closed", "cancelled",
)
DOC_TYPES = ("rate_con", "bol", "pod", "photo", "invoice")


class City(Base):
    __tablename__ = "cities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    state: Mapped[str] = mapped_column(String(2), index=True)
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)

    @property
    def label(self) -> str:
        return f"{self.name}, {self.state}"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(Enum(*ROLES, name="user_role"))
    driver_id: Mapped[int | None] = mapped_column(ForeignKey("drivers.id"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    driver: Mapped["Driver | None"] = relationship(foreign_keys=[driver_id])


class Broker(Base):
    __tablename__ = "brokers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    mc_number: Mapped[str] = mapped_column(String(20), unique=True)
    contact_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    email: Mapped[str | None] = mapped_column(String(120), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    payment_terms_days: Mapped[int] = mapped_column(Integer, default=30)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    loads: Mapped[list["Load"]] = relationship(back_populates="broker")


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    unit_number: Mapped[str] = mapped_column(String(20), unique=True)
    model: Mapped[str] = mapped_column(String(80), default="Mercedes-Benz Sprinter 170")
    cargo_length_in: Mapped[int] = mapped_column(Integer)   # внутрішні розміри кузова, дюйми
    cargo_width_in: Mapped[int] = mapped_column(Integer)
    cargo_height_in: Mapped[int] = mapped_column(Integer)
    max_payload_lb: Mapped[int] = mapped_column(Integer)     # вантажопідйомність, фунти
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Driver(Base):
    __tablename__ = "drivers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(30))
    email: Mapped[str | None] = mapped_column(String(120), nullable=True)
    home_city_id: Mapped[int] = mapped_column(ForeignKey("cities.id"))
    current_city_id: Mapped[int] = mapped_column(ForeignKey("cities.id"))
    rate_per_mile: Mapped[Decimal] = mapped_column(Numeric(6, 2))   # ставка водія, $/миля
    status: Mapped[str] = mapped_column(Enum(*DRIVER_STATUSES, name="driver_status"), default="available")
    vehicle_id: Mapped[int | None] = mapped_column(ForeignKey("vehicles.id"), nullable=True)

    home_city: Mapped[City] = relationship(foreign_keys=[home_city_id])
    current_city: Mapped[City] = relationship(foreign_keys=[current_city_id])
    vehicle: Mapped[Vehicle | None] = relationship()


class Load(Base):
    __tablename__ = "loads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    reference: Mapped[str] = mapped_column(String(40))              # номер вантажу у брокера
    broker_id: Mapped[int] = mapped_column(ForeignKey("brokers.id"))
    source: Mapped[str] = mapped_column(Enum(*LOAD_SOURCES, name="load_source"), default="DAT")
    pickup_city_id: Mapped[int] = mapped_column(ForeignKey("cities.id"))
    delivery_city_id: Mapped[int] = mapped_column(ForeignKey("cities.id"))
    pickup_at: Mapped[datetime] = mapped_column(DateTime)
    delivery_at: Mapped[datetime] = mapped_column(DateTime)
    loaded_miles: Mapped[int] = mapped_column(Integer)
    weight_lb: Mapped[int] = mapped_column(Integer)
    pieces: Mapped[int] = mapped_column(Integer, default=1)
    length_in: Mapped[int] = mapped_column(Integer, default=48)
    width_in: Mapped[int] = mapped_column(Integer, default=40)
    height_in: Mapped[int] = mapped_column(Integer, default=48)
    broker_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))   # ставка брокера, $
    status: Mapped[str] = mapped_column(Enum(*LOAD_STATUSES, name="load_status"), default="new")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    broker: Mapped[Broker] = relationship(back_populates="loads")
    pickup_city: Mapped[City] = relationship(foreign_keys=[pickup_city_id])
    delivery_city: Mapped[City] = relationship(foreign_keys=[delivery_city_id])
    trip: Mapped["Trip | None"] = relationship(back_populates="load", uselist=False)

    @property
    def trip_id(self) -> int | None:
        return self.trip.id if self.trip else None


class Trip(Base):
    __tablename__ = "trips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    load_id: Mapped[int] = mapped_column(ForeignKey("loads.id"), unique=True)
    driver_id: Mapped[int] = mapped_column(ForeignKey("drivers.id"))
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id"))
    dispatcher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    deadhead_miles: Mapped[int] = mapped_column(Integer)
    broker_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    driver_pay: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    margin_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    margin_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    status: Mapped[str] = mapped_column(Enum(*TRIP_STATUSES, name="trip_status"), default="booked")
    booked_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    load: Mapped[Load] = relationship(back_populates="trip")
    driver: Mapped[Driver] = relationship()
    vehicle: Mapped[Vehicle] = relationship()
    dispatcher: Mapped[User] = relationship()
    history: Mapped[list["TripStatusHistory"]] = relationship(
        back_populates="trip", order_by="TripStatusHistory.id", cascade="all, delete-orphan"
    )
    documents: Mapped[list["Document"]] = relationship(
        back_populates="trip", order_by="Document.id", cascade="all, delete-orphan"
    )


class TripStatusHistory(Base):
    __tablename__ = "trip_status_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id"))
    from_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    to_status: Mapped[str] = mapped_column(String(20))
    changed_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    changed_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    comment: Mapped[str | None] = mapped_column(String(255), nullable=True)

    trip: Mapped[Trip] = relationship(back_populates="history")
    changed_by: Mapped[User] = relationship()


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id"))
    doc_type: Mapped[str] = mapped_column(Enum(*DOC_TYPES, name="doc_type"))
    filename: Mapped[str] = mapped_column(String(255))
    stored_path: Mapped[str] = mapped_column(String(255))
    size_bytes: Mapped[int] = mapped_column(Integer)
    uploaded_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    trip: Mapped[Trip] = relationship(back_populates="documents")
    uploaded_by: Mapped[User] = relationship()

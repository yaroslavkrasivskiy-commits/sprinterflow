"""Довідники: користувачі, брокери, фургони, водії."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Broker, City, Driver, Trip, User, Vehicle
from app.schemas import (
    BrokerIn, BrokerOut, DriverIn, DriverOut, UserIn, UserOut, VehicleIn, VehicleOut,
)
from app.security import admin_only, get_current_user, hash_password, staff_only

router = APIRouter(prefix="/api")


def _commit(db: Session, obj, conflict_msg: str):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, conflict_msg)
    db.refresh(obj)
    return obj


def _get(db: Session, model, obj_id: int, name: str):
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(404, f"{name} не знайдено")
    return obj


# ---------------- користувачі (лише адміністратор) ----------------
@router.get("/users", response_model=list[UserOut], tags=["Користувачі"])
def list_users(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.scalars(select(User).order_by(User.role, User.full_name)).all()


@router.post("/users", response_model=UserOut, status_code=201, tags=["Користувачі"])
def create_user(data: UserIn, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    if data.role == "driver":
        if data.driver_id is None:
            raise HTTPException(422, "Для ролі «водій» вкажіть картку водія")
        _get(db, Driver, data.driver_id, "Водія")
    user = User(email=data.email.lower(), full_name=data.full_name, role=data.role,
                password_hash=hash_password(data.password),
                driver_id=data.driver_id if data.role == "driver" else None)
    db.add(user)
    return _commit(db, user, "Користувач з таким email уже існує")


@router.patch("/users/{user_id}/active", response_model=UserOut, tags=["Користувачі"])
def toggle_user(user_id: int, active: bool, db: Session = Depends(get_db),
                admin: User = Depends(admin_only)):
    user = _get(db, User, user_id, "Користувача")
    if user.id == admin.id and not active:
        raise HTTPException(409, "Не можна заблокувати власний обліковий запис")
    user.is_active = active
    db.commit()
    return user


# ---------------- брокери ----------------
@router.get("/brokers", response_model=list[BrokerOut], tags=["Брокери"])
def list_brokers(q: str = "", db: Session = Depends(get_db), _: User = Depends(staff_only)):
    stmt = select(Broker).order_by(Broker.name)
    if q:
        stmt = stmt.where(Broker.name.ilike(f"%{q}%") | Broker.mc_number.ilike(f"%{q}%"))
    return db.scalars(stmt).all()


@router.post("/brokers", response_model=BrokerOut, status_code=201, tags=["Брокери"])
def create_broker(data: BrokerIn, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    broker = Broker(**data.model_dump())
    db.add(broker)
    return _commit(db, broker, "Брокер з таким MC-номером уже існує")


@router.put("/brokers/{broker_id}", response_model=BrokerOut, tags=["Брокери"])
def update_broker(broker_id: int, data: BrokerIn, db: Session = Depends(get_db),
                  _: User = Depends(staff_only)):
    broker = _get(db, Broker, broker_id, "Брокера")
    for k, v in data.model_dump().items():
        setattr(broker, k, v)
    return _commit(db, broker, "Брокер з таким MC-номером уже існує")


# ---------------- фургони ----------------
@router.get("/vehicles", response_model=list[VehicleOut], tags=["Фургони"])
def list_vehicles(db: Session = Depends(get_db), _: User = Depends(staff_only)):
    return db.scalars(select(Vehicle).order_by(Vehicle.unit_number)).all()


@router.post("/vehicles", response_model=VehicleOut, status_code=201, tags=["Фургони"])
def create_vehicle(data: VehicleIn, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    return _commit(db, vehicle, "Фургон з таким номером уже існує")


@router.put("/vehicles/{vehicle_id}", response_model=VehicleOut, tags=["Фургони"])
def update_vehicle(vehicle_id: int, data: VehicleIn, db: Session = Depends(get_db),
                   _: User = Depends(staff_only)):
    vehicle = _get(db, Vehicle, vehicle_id, "Фургон")
    for k, v in data.model_dump().items():
        setattr(vehicle, k, v)
    return _commit(db, vehicle, "Фургон з таким номером уже існує")


# ---------------- водії ----------------
def _check_driver_refs(db: Session, data: DriverIn, driver_id: int | None = None):
    _get(db, City, data.home_city_id, "Місто проживання")
    _get(db, City, data.current_city_id, "Поточне місто")
    if data.vehicle_id is not None:
        _get(db, Vehicle, data.vehicle_id, "Фургон")
        taken = db.scalar(select(Driver).where(Driver.vehicle_id == data.vehicle_id,
                                               Driver.id != (driver_id or 0)))
        if taken:
            raise HTTPException(409, f"Фургон уже закріплено за водієм {taken.full_name}")


@router.get("/drivers", response_model=list[DriverOut], tags=["Водії"])
def list_drivers(status: str | None = None, db: Session = Depends(get_db),
                 _: User = Depends(staff_only)):
    stmt = select(Driver).order_by(Driver.full_name)
    if status:
        stmt = stmt.where(Driver.status == status)
    return db.scalars(stmt).all()


@router.get("/drivers/{driver_id}", response_model=DriverOut, tags=["Водії"])
def get_driver(driver_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role == "driver" and user.driver_id != driver_id:
        raise HTTPException(403, "Недостатньо прав доступу")
    return _get(db, Driver, driver_id, "Водія")


@router.post("/drivers", response_model=DriverOut, status_code=201, tags=["Водії"])
def create_driver(data: DriverIn, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    _check_driver_refs(db, data)
    driver = Driver(**data.model_dump())
    db.add(driver)
    return _commit(db, driver, "Не вдалося зберегти водія")


@router.put("/drivers/{driver_id}", response_model=DriverOut, tags=["Водії"])
def update_driver(driver_id: int, data: DriverIn, db: Session = Depends(get_db),
                  _: User = Depends(staff_only)):
    driver = _get(db, Driver, driver_id, "Водія")
    _check_driver_refs(db, data, driver_id)
    active_trip = db.scalar(select(Trip).where(
        Trip.driver_id == driver_id, Trip.status.in_(("booked", "dispatched", "at_pickup", "loaded", "in_transit"))))
    if active_trip and data.status != "on_trip":
        raise HTTPException(409, f"Водій виконує рейс №{active_trip.id}, статус змінити не можна")
    for k, v in data.model_dump().items():
        setattr(driver, k, v)
    return _commit(db, driver, "Не вдалося зберегти водія")

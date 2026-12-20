"""Вантажі: облік, розрахунок економіки, підбір водія і бронювання рейсу."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Broker, City, Driver, Load, Trip, TripStatusHistory, User
from app.schemas import BookIn, CandidateOut, EconomicsOut, LoadIn, LoadOut, TripOut
from app.security import staff_only
from app.services import matching
from app.services.geo import road_miles
from app.routers.trips import trip_out

router = APIRouter(prefix="/api/loads", tags=["Вантажі"])


def _load(db: Session, load_id: int) -> Load:
    load = db.get(Load, load_id)
    if load is None:
        raise HTTPException(404, "Вантаж не знайдено")
    return load


def _apply(db: Session, load: Load, data: LoadIn):
    if db.get(Broker, data.broker_id) is None:
        raise HTTPException(404, "Брокера не знайдено")
    pickup, delivery = db.get(City, data.pickup_city_id), db.get(City, data.delivery_city_id)
    if pickup is None or delivery is None:
        raise HTTPException(404, "Місто не знайдено")
    values = data.model_dump()
    if not values["loaded_miles"]:
        values["loaded_miles"] = road_miles(pickup.lat, pickup.lon, delivery.lat, delivery.lon)
    for k, v in values.items():
        setattr(load, k, v)


@router.get("", response_model=list[LoadOut])
def list_loads(status: str | None = None, broker_id: int | None = None, q: str = "",
               db: Session = Depends(get_db), _: User = Depends(staff_only)):
    stmt = select(Load).order_by(Load.pickup_at.desc())
    if status:
        stmt = stmt.where(Load.status == status)
    if broker_id:
        stmt = stmt.where(Load.broker_id == broker_id)
    if q:
        stmt = stmt.join(Broker).where(or_(Load.reference.ilike(f"%{q}%"), Broker.name.ilike(f"%{q}%")))
    return db.scalars(stmt).all()


@router.post("", response_model=LoadOut, status_code=201)
def create_load(data: LoadIn, db: Session = Depends(get_db), user: User = Depends(staff_only)):
    load = Load(created_by_id=user.id)
    _apply(db, load, data)
    db.add(load)
    db.commit()
    db.refresh(load)
    return load


@router.get("/{load_id}", response_model=LoadOut)
def get_load(load_id: int, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    return _load(db, load_id)


@router.put("/{load_id}", response_model=LoadOut)
def update_load(load_id: int, data: LoadIn, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    load = _load(db, load_id)
    if load.status != "new":
        raise HTTPException(409, "Редагувати можна лише нерозподілений вантаж")
    _apply(db, load, data)
    db.commit()
    db.refresh(load)
    return load


@router.post("/{load_id}/cancel", response_model=LoadOut)
def cancel_load(load_id: int, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    load = _load(db, load_id)
    if load.status != "new":
        raise HTTPException(409, "Скасувати можна лише нерозподілений вантаж; для рейсу змініть його статус")
    load.status = "cancelled"
    db.commit()
    return load


@router.get("/{load_id}/candidates", response_model=list[CandidateOut], summary="Підбір водія")
def candidates(load_id: int, db: Session = Depends(get_db), _: User = Depends(staff_only)):
    load = _load(db, load_id)
    return [
        CandidateOut(driver=c.driver, deadhead_miles=c.deadhead_miles, hours_to_pickup=c.hours_to_pickup,
                     economics=EconomicsOut(**c.economics.__dict__), score=c.score,
                     eligible=c.eligible, reasons=c.reasons)
        for c in matching.rank_drivers(db, load)
    ]


@router.post("/{load_id}/book", response_model=TripOut, status_code=201, summary="Забронювати рейс")
def book(load_id: int, data: BookIn, db: Session = Depends(get_db), user: User = Depends(staff_only)):
    load = _load(db, load_id)
    if load.status != "new":
        raise HTTPException(409, "Вантаж уже розподілено або скасовано")
    driver = db.get(Driver, data.driver_id)
    if driver is None:
        raise HTTPException(404, "Водія не знайдено")
    if driver.status != "available":
        raise HTTPException(409, "Водій зараз недоступний")
    cand = matching.evaluate(load, driver)
    if not cand.eligible:
        raise HTTPException(409, "Водій не підходить: " + "; ".join(cand.reasons))

    eco = cand.economics
    trip = Trip(load_id=load.id, driver_id=driver.id, vehicle_id=driver.vehicle_id, dispatcher_id=user.id,
                deadhead_miles=eco.deadhead_miles, broker_rate=eco.broker_rate, driver_pay=eco.driver_pay,
                margin_amount=eco.margin_amount, margin_percent=eco.margin_percent, status="booked",
                booked_at=datetime.now())
    trip.history.append(TripStatusHistory(from_status=None, to_status="booked", changed_by_id=user.id,
                                          changed_at=datetime.now(), comment="Рейс заброньовано"))
    load.status = "booked"
    driver.status = "on_trip"
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip_out(trip)

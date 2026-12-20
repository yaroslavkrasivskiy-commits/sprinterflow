from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Driver, Load, Trip, User
from app.security import staff_only
from app.services import reports

router = APIRouter(prefix="/api/reports", tags=["Звіти"])


def _range(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    date_to = date_to or date.today()
    date_from = date_from or date_to - timedelta(days=30)
    if date_from > date_to:
        raise HTTPException(422, "Початок періоду пізніше за кінець")
    return date_from, date_to


@router.get("/dashboard", summary="Показники для головної сторінки")
def dashboard(db: Session = Depends(get_db), _: User = Depends(staff_only)):
    today = date.today()
    drivers = dict(db.execute(select(Driver.status, func.count()).group_by(Driver.status)).all())
    return {
        "open_loads": db.scalar(select(func.count(Load.id)).where(Load.status == "new")),
        "active_trips": db.scalar(select(func.count(Trip.id)).where(
            Trip.status.in_(("booked", "dispatched", "at_pickup", "loaded", "in_transit")))),
        "awaiting_pod": db.scalar(select(func.count(Trip.id)).where(Trip.status == "delivered")),
        "drivers": {s: drivers.get(s, 0) for s in ("available", "on_trip", "off_duty")},
        "week": reports.summary(db, today - timedelta(days=6), today),
    }


@router.get("/summary")
def summary(date_from: date | None = None, date_to: date | None = None,
            db: Session = Depends(get_db), _: User = Depends(staff_only)):
    return reports.summary(db, *_range(date_from, date_to))


@router.get("/brokers")
def brokers(date_from: date | None = None, date_to: date | None = None,
            db: Session = Depends(get_db), _: User = Depends(staff_only)):
    return reports.by_broker(db, *_range(date_from, date_to))


@router.get("/dispatchers")
def dispatchers(date_from: date | None = None, date_to: date | None = None,
                db: Session = Depends(get_db), _: User = Depends(staff_only)):
    return reports.by_dispatcher(db, *_range(date_from, date_to))


@router.get("/trips.csv", summary="Експорт рейсів у CSV")
def trips_csv(date_from: date | None = None, date_to: date | None = None,
              db: Session = Depends(get_db), _: User = Depends(staff_only)):
    df, dt = _range(date_from, date_to)
    return Response(reports.trips_csv(db, df, dt), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="trips_{df}_{dt}.csv"'})

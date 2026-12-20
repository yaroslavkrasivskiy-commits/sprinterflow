"""Звіти: підсумки за період і прибутковість брокерів."""
import csv
import io
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Broker, Load, Trip, User

COUNTED = ("booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered",
           "pod_received", "closed")


def _period(date_from: date, date_to: date):
    return datetime.combine(date_from, time.min), datetime.combine(date_to, time.max)


def summary(db: Session, date_from: date, date_to: date) -> dict:
    start, end = _period(date_from, date_to)
    row = db.execute(
        select(
            func.count(Trip.id),
            func.coalesce(func.sum(Trip.broker_rate), 0),
            func.coalesce(func.sum(Trip.driver_pay), 0),
            func.coalesce(func.sum(Trip.margin_amount), 0),
            func.coalesce(func.sum(Load.loaded_miles), 0),
            func.coalesce(func.sum(Trip.deadhead_miles), 0),
        )
        .join(Load, Load.id == Trip.load_id)
        .where(Trip.booked_at.between(start, end), Trip.status.in_(COUNTED))
    ).one()
    trips, revenue, pay, margin, loaded, deadhead = row
    revenue, margin = Decimal(revenue), Decimal(margin)
    cancelled = db.scalar(
        select(func.count(Trip.id)).where(Trip.booked_at.between(start, end), Trip.status == "cancelled")
    )
    return {
        "date_from": date_from.isoformat(),
        "date_to": date_to.isoformat(),
        "trips": trips,
        "cancelled": cancelled,
        "revenue": float(revenue),
        "driver_pay": float(pay),
        "margin": float(margin),
        "margin_percent": round(float(margin / revenue * 100), 2) if revenue else 0.0,
        "loaded_miles": int(loaded),
        "deadhead_miles": int(deadhead),
        "deadhead_share": round(int(deadhead) / (int(loaded) + int(deadhead)) * 100, 1)
        if (loaded or deadhead) else 0.0,
    }


def by_broker(db: Session, date_from: date, date_to: date) -> list[dict]:
    start, end = _period(date_from, date_to)
    rows = db.execute(
        select(
            Broker.name, Broker.mc_number,
            func.count(Trip.id),
            func.sum(Trip.broker_rate),
            func.sum(Trip.margin_amount),
            func.sum(Load.loaded_miles),
        )
        .join(Load, Load.broker_id == Broker.id)
        .join(Trip, Trip.load_id == Load.id)
        .where(Trip.booked_at.between(start, end), Trip.status.in_(COUNTED))
        .group_by(Broker.id, Broker.name, Broker.mc_number)
        .order_by(func.sum(Trip.margin_amount).desc())
    ).all()
    result = []
    for name, mc, trips, revenue, margin, miles in rows:
        revenue, margin = Decimal(revenue), Decimal(margin)
        result.append({
            "broker": name,
            "mc_number": mc,
            "trips": trips,
            "revenue": float(revenue),
            "margin": float(margin),
            "margin_percent": round(float(margin / revenue * 100), 2) if revenue else 0.0,
            "avg_rpm": round(float(revenue) / int(miles), 2) if miles else 0.0,
        })
    return result


def by_dispatcher(db: Session, date_from: date, date_to: date) -> list[dict]:
    start, end = _period(date_from, date_to)
    rows = db.execute(
        select(User.full_name, func.count(Trip.id), func.sum(Trip.broker_rate), func.sum(Trip.margin_amount))
        .join(Trip, Trip.dispatcher_id == User.id)
        .where(Trip.booked_at.between(start, end), Trip.status.in_(COUNTED))
        .group_by(User.id, User.full_name)
        .order_by(func.sum(Trip.margin_amount).desc())
    ).all()
    return [
        {"dispatcher": n, "trips": t, "revenue": float(r), "margin": float(m)} for n, t, r, m in rows
    ]


def trips_csv(db: Session, date_from: date, date_to: date) -> str:
    start, end = _period(date_from, date_to)
    trips = db.scalars(
        select(Trip).where(Trip.booked_at.between(start, end)).order_by(Trip.booked_at)
    ).all()
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(["Рейс", "Вантаж", "Брокер", "Звідки", "Куди", "Водій", "Пробіг", "Порожній",
                     "Ставка брокера", "Оплата водію", "Маржа", "Маржа %", "Статус", "Заброньовано"])
    for t in trips:
        writer.writerow([
            t.id, t.load.reference, t.load.broker.name, t.load.pickup_city.label,
            t.load.delivery_city.label, t.driver.full_name, t.load.loaded_miles, t.deadhead_miles,
            t.broker_rate, t.driver_pay, t.margin_amount, t.margin_percent, t.status,
            t.booked_at.strftime("%Y-%m-%d %H:%M"),
        ])
    return "\ufeff" + buf.getvalue()  # BOM, щоб Excel правильно відкрив кирилицю

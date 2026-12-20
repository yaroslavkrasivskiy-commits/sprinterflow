"""Скінченний автомат статусів рейсу.

booked → dispatched → at_pickup → loaded → in_transit → delivered → pod_received → closed
Скасування (cancelled) можливе до моменту завантаження вантажу.
"""
from datetime import datetime

from fastapi import HTTPException

from app.models import Trip, TripStatusHistory, User

TRANSITIONS: dict[str, set[str]] = {
    "booked": {"dispatched", "cancelled"},
    "dispatched": {"at_pickup", "cancelled"},
    "at_pickup": {"loaded", "cancelled"},
    "loaded": {"in_transit"},
    "in_transit": {"delivered"},
    "delivered": {"pod_received"},
    "pod_received": {"closed"},
    "closed": set(),
    "cancelled": set(),
}

# статуси, які може виставити сам водій
DRIVER_ALLOWED = {"at_pickup", "loaded", "in_transit", "delivered"}

LABELS = {
    "booked": "Заброньовано",
    "dispatched": "Відправлено водію",
    "at_pickup": "На завантаженні",
    "loaded": "Завантажено",
    "in_transit": "В дорозі",
    "delivered": "Доставлено",
    "pod_received": "POD отримано",
    "closed": "Закрито",
    "cancelled": "Скасовано",
}


def change_status(trip: Trip, new_status: str, user: User, comment: str | None = None) -> None:
    if new_status not in TRANSITIONS:
        raise HTTPException(422, f"Невідомий статус: {new_status}")
    if new_status not in TRANSITIONS[trip.status]:
        raise HTTPException(
            409, f"Перехід «{LABELS[trip.status]}» → «{LABELS[new_status]}» неможливий"
        )
    if user.role == "driver":
        if user.driver_id != trip.driver_id or new_status not in DRIVER_ALLOWED:
            raise HTTPException(403, "Водій не може встановити цей статус")
    if new_status == "pod_received" and not any(d.doc_type == "pod" for d in trip.documents):
        raise HTTPException(409, "Спершу завантажте документ POD")

    old = trip.status
    trip.status = new_status
    now = datetime.now()
    driver = trip.driver

    if new_status == "delivered":
        trip.delivered_at = now
        driver.status = "available"
        driver.current_city_id = trip.load.delivery_city_id
    elif new_status == "closed":
        trip.closed_at = now
    elif new_status == "cancelled":
        driver.status = "available"
        trip.load.status = "new"

    trip.history.append(
        TripStatusHistory(from_status=old, to_status=new_status, changed_by_id=user.id,
                          changed_at=now, comment=comment)
    )

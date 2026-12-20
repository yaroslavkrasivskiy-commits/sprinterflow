"""Алгоритм підбору водія для вантажу.

Крок 1. Відбір кандидатів: водій вільний (available), має активний фургон.
Крок 2. Перевірка обмежень для кожного кандидата:
        - вага вантажу ≤ вантажопідйомність фургона;
        - габарити вантажу вміщуються в кузов (з поворотом на 90° у плані);
        - порожній пробіг D_dh ≤ D_max;
        - водій встигає на завантаження: D_dh / v_avg ≤ час до pickup;
        - маржа M% ≥ M_min.
Крок 3. Інтегральна оцінка придатних кандидатів:
        S = w_m × (M% / 100) + w_d × (1 − D_dh / D_max)
Крок 4. Сортування за спаданням S. Невідповідні кандидати повертаються
        з переліком причин, щоб диспетчер бачив, чому водій не підходить.
"""
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import (
    AVG_SPEED_MPH, MAX_DEADHEAD_MILES, MIN_MARGIN_PERCENT, WEIGHT_DEADHEAD, WEIGHT_MARGIN,
)
from app.models import Driver, Load
from app.services import pricing
from app.services.geo import road_miles


@dataclass
class Candidate:
    driver: Driver
    deadhead_miles: int
    hours_to_pickup: float
    economics: pricing.TripEconomics
    score: float = 0.0
    reasons: list[str] = field(default_factory=list)

    @property
    def eligible(self) -> bool:
        return not self.reasons


def fits_dimensions(load: Load, vehicle) -> bool:
    """Чи вміщується вантаж у кузов: довжину й ширину можна поміняти місцями."""
    if load.height_in > vehicle.cargo_height_in:
        return False
    straight = load.length_in <= vehicle.cargo_length_in and load.width_in <= vehicle.cargo_width_in
    rotated = load.width_in <= vehicle.cargo_length_in and load.length_in <= vehicle.cargo_width_in
    return straight or rotated


def evaluate(load: Load, driver: Driver, now: datetime | None = None) -> Candidate:
    now = now or datetime.now()
    city, pickup = driver.current_city, load.pickup_city
    deadhead = road_miles(city.lat, city.lon, pickup.lat, pickup.lon)
    eco = pricing.calculate(load.broker_rate, driver.rate_per_mile, load.loaded_miles, deadhead)
    hours_needed = deadhead / AVG_SPEED_MPH
    hours_left = (load.pickup_at - now).total_seconds() / 3600

    cand = Candidate(driver=driver, deadhead_miles=deadhead, hours_to_pickup=round(hours_needed, 1),
                     economics=eco)
    vehicle = driver.vehicle
    if vehicle is None or not vehicle.is_active:
        cand.reasons.append("немає активного фургона")
    else:
        if load.weight_lb > vehicle.max_payload_lb:
            cand.reasons.append(f"вага {load.weight_lb} lb > {vehicle.max_payload_lb} lb")
        if not fits_dimensions(load, vehicle):
            cand.reasons.append("габарити не вміщуються в кузов")
    if deadhead > MAX_DEADHEAD_MILES:
        cand.reasons.append(f"порожній пробіг {deadhead} mi > {int(MAX_DEADHEAD_MILES)} mi")
    if hours_needed > hours_left:
        cand.reasons.append(f"не встигає на завантаження ({hours_needed:.1f} год > {max(hours_left, 0):.1f} год)")
    if not eco.meets_min_margin:
        cand.reasons.append(f"маржа {eco.margin_percent}% < {MIN_MARGIN_PERCENT:g}%")

    cand.score = round(
        WEIGHT_MARGIN * float(eco.margin_percent) / 100
        + WEIGHT_DEADHEAD * (1 - min(deadhead, MAX_DEADHEAD_MILES) / MAX_DEADHEAD_MILES),
        4,
    )
    return cand


def rank_drivers(db: Session, load: Load, now: datetime | None = None) -> list[Candidate]:
    drivers = db.scalars(select(Driver).where(Driver.status == "available")).all()
    candidates = [evaluate(load, d, now) for d in drivers]
    # спочатку придатні (за спаданням оцінки), потім непридатні (за порожнім пробігом)
    candidates.sort(key=lambda c: (not c.eligible, -c.score if c.eligible else c.deadhead_miles))
    return candidates

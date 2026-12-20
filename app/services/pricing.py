"""Розрахунок економіки рейсу (математична модель).

    D_total  = D_loaded + D_deadhead                    загальний пробіг, милі
    P_driver = r_driver × D_total                       оплата водію, $
    M        = R_broker − P_driver                      маржа компанії, $
    M%       = M / R_broker × 100                       маржа, %
    RPM      = R_broker / D_loaded                      ставка брокера за милю, $/миля
    P_max    = R_broker × (1 − M_min / 100)             макс. допустима оплата водію, $
"""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.config import MIN_MARGIN_PERCENT

CENT = Decimal("0.01")


def _money(value: Decimal | float) -> Decimal:
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class TripEconomics:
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


def calculate(broker_rate, driver_rate_per_mile, loaded_miles: int, deadhead_miles: int,
              min_margin_percent: float = MIN_MARGIN_PERCENT) -> TripEconomics:
    if loaded_miles <= 0:
        raise ValueError("Завантажений пробіг має бути більшим за нуль")
    rate = _money(broker_rate)
    if rate <= 0:
        raise ValueError("Ставка брокера має бути більшою за нуль")

    total = loaded_miles + deadhead_miles
    pay = _money(Decimal(str(driver_rate_per_mile)) * total)
    margin = rate - pay
    margin_pct = (margin / rate * 100).quantize(CENT, rounding=ROUND_HALF_UP)
    rpm = (rate / loaded_miles).quantize(CENT, rounding=ROUND_HALF_UP)
    max_pay = _money(rate * (1 - Decimal(str(min_margin_percent)) / 100))

    return TripEconomics(
        loaded_miles=loaded_miles,
        deadhead_miles=deadhead_miles,
        total_miles=total,
        broker_rate=rate,
        driver_pay=pay,
        margin_amount=margin,
        margin_percent=margin_pct,
        broker_rpm=rpm,
        max_driver_pay=max_pay,
        meets_min_margin=margin_pct >= Decimal(str(min_margin_percent)),
    )

"""Модульні тести математичної моделі та алгоритмів."""
from datetime import datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace as NS

import pytest

from app.services import matching, pricing
from app.services.geo import haversine_miles, road_miles


def test_haversine_chicago_atlanta():
    # пряма відстань Чикаго — Атланта ≈ 588 миль
    d = haversine_miles(41.8781, -87.6298, 33.7490, -84.3880)
    assert 580 < d < 595


def test_road_miles_applies_factor():
    assert road_miles(41.8781, -87.6298, 33.7490, -84.3880) == round(
        haversine_miles(41.8781, -87.6298, 33.7490, -84.3880) * 1.17)


def test_pricing_example():
    # приклад з розділу 2.2: ставка $1500, 600 миль з вантажем, 50 порожніх, $1.60/миля
    e = pricing.calculate(Decimal("1500"), Decimal("1.60"), 600, 50)
    assert e.total_miles == 650
    assert e.driver_pay == Decimal("1040.00")
    assert e.margin_amount == Decimal("460.00")
    assert e.margin_percent == Decimal("30.67")
    assert e.broker_rpm == Decimal("2.50")
    assert e.max_driver_pay == Decimal("1350.00")
    assert e.meets_min_margin


def test_pricing_below_minimum():
    e = pricing.calculate(Decimal("1000"), Decimal("1.60"), 600, 0)
    assert e.margin_percent == Decimal("4.00")
    assert not e.meets_min_margin


def test_pricing_rejects_bad_input():
    with pytest.raises(ValueError):
        pricing.calculate(Decimal("1000"), Decimal("1.6"), 0, 0)
    with pytest.raises(ValueError):
        pricing.calculate(Decimal("0"), Decimal("1.6"), 100, 0)


VAN = NS(cargo_length_in=170, cargo_width_in=70, cargo_height_in=79, max_payload_lb=3500, is_active=True)


@pytest.mark.parametrize("l,w,h,ok", [
    (48, 40, 48, True),     # стандартний палет
    (96, 48, 60, True),
    (60, 160, 40, True),    # вміщується лише з поворотом
    (180, 40, 40, False),   # задовгий
    (48, 40, 85, False),    # зависокий
])
def test_fits_dimensions(l, w, h, ok):
    assert matching.fits_dimensions(NS(length_in=l, width_in=w, height_in=h), VAN) is ok


def _load(**kw):
    base = dict(pickup_city=NS(lat=41.8781, lon=-87.6298), broker_rate=Decimal("1500"), loaded_miles=690,
                weight_lb=900, length_in=48, width_in=40, height_in=48,
                pickup_at=datetime(2026, 12, 21, 12, 0))
    base.update(kw)
    return NS(**base)


def _driver(lat=41.8781, lon=-87.6298, rate="1.55", vehicle=VAN):
    return NS(current_city=NS(lat=lat, lon=lon), rate_per_mile=Decimal(rate), vehicle=vehicle)


NOW = datetime(2026, 12, 21, 6, 0)


def test_evaluate_driver_in_same_city_is_eligible():
    c = matching.evaluate(_load(), _driver(), NOW)
    assert c.eligible and c.deadhead_miles == 0
    assert c.score > 0.5


def test_evaluate_collects_all_reasons():
    c = matching.evaluate(_load(weight_lb=4000, height_in=90), _driver(lat=29.76, lon=-95.37), NOW)
    text = " ".join(c.reasons)
    assert "вага" in text and "габарити" in text and "порожній пробіг" in text and "не встигає" in text


def test_evaluate_low_margin_rejected():
    c = matching.evaluate(_load(broker_rate=Decimal("1100")), _driver(), NOW)
    assert not c.eligible and any("маржа" in r for r in c.reasons)


def test_closer_driver_scores_higher():
    near = matching.evaluate(_load(), _driver(lat=41.5, lon=-87.6), NOW)
    far = matching.evaluate(_load(), _driver(lat=39.77, lon=-86.16), NOW)
    assert near.score > far.score

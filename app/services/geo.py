"""Розрахунок відстаней між містами."""
from math import asin, cos, radians, sin, sqrt

from app.config import ROAD_FACTOR

EARTH_RADIUS_MILES = 3958.8


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Відстань по великому колу (формула гаверсинусів), милі."""
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlmb = radians(lon2 - lon1)
    a = sin(dphi / 2) ** 2 + cos(phi1) * cos(phi2) * sin(dlmb / 2) ** 2
    return 2 * EARTH_RADIUS_MILES * asin(sqrt(a))


def road_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    """Оцінка дорожньої відстані: пряма відстань × коефіцієнт звивистості доріг."""
    return round(haversine_miles(lat1, lon1, lat2, lon2) * ROAD_FACTOR)

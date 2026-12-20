"""Налаштування системи SprinterFlow.

Усі параметри можна перевизначити змінними середовища (файл .env або export).
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


# Рядок підключення до БД.
# MySQL (основний варіант):  mysql+pymysql://sprinter:sprinter@localhost:3306/sprinterflow
# SQLite (для тестів і демо): sqlite:///./sprinterflow.db
DATABASE_URL = _env("DATABASE_URL", f"sqlite:///{BASE_DIR / 'sprinterflow.db'}")

SECRET_KEY = _env("SECRET_KEY", "change-me-in-production")
TOKEN_TTL_HOURS = int(_env("TOKEN_TTL_HOURS", "12"))

# Бізнес-параметри (математична модель, розділ 2.2 записки)
MIN_MARGIN_PERCENT = float(_env("MIN_MARGIN_PERCENT", "10"))   # мінімальна маржа рейсу, %
ROAD_FACTOR = float(_env("ROAD_FACTOR", "1.17"))               # коефіцієнт звивистості доріг
AVG_SPEED_MPH = float(_env("AVG_SPEED_MPH", "50"))             # середня швидкість фургона
MAX_DEADHEAD_MILES = float(_env("MAX_DEADHEAD_MILES", "300"))  # макс. порожній пробіг до завантаження
WEIGHT_MARGIN = float(_env("WEIGHT_MARGIN", "0.7"))            # вага маржі в інтегральній оцінці
WEIGHT_DEADHEAD = float(_env("WEIGHT_DEADHEAD", "0.3"))        # вага порожнього пробігу

UPLOAD_DIR = Path(_env("UPLOAD_DIR", str(BASE_DIR / "uploads")))
MAX_UPLOAD_MB = int(_env("MAX_UPLOAD_MB", "10"))
ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

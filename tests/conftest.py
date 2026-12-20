import os
import tempfile

import pytest

# окрема тимчасова БД і папка для файлів на кожен запуск тестів
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"

from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app import seed  # noqa: E402


@pytest.fixture()
def client():
    seed.reset()
    with SessionLocal() as db:
        seed.run(db)
    with TestClient(app) as c:
        yield c


def login(client, email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}


@pytest.fixture()
def disp(client):
    return login(client, "dispatcher@sprinterflow.local", "disp12345")


@pytest.fixture()
def admin(client):
    return login(client, "admin@sprinterflow.local", "admin12345")


@pytest.fixture()
def driver(client):
    return login(client, "driver@sprinterflow.local", "driver12345")

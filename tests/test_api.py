"""Інтеграційні тести REST API: ролі, вантажі, бронювання, статуси, документи, звіти."""
from datetime import datetime, timedelta


def _new_load(client, h, **kw):
    cities = {c["name"]: c["id"] for c in client.get("/api/cities", headers=h).json()}
    broker = client.get("/api/brokers", headers=h).json()[0]["id"]
    pickup = datetime.now() + timedelta(hours=8)
    body = dict(reference="T-1001", broker_id=broker, source="DAT", pickup_city_id=cities["Chicago"],
                delivery_city_id=cities["Atlanta"], pickup_at=pickup.isoformat(),
                delivery_at=(pickup + timedelta(hours=15)).isoformat(), weight_lb=900, broker_rate="1500")
    body.update(kw)
    return client.post("/api/loads", json=body, headers=h)


# ---------- автентифікація і ролі ----------
def test_login_wrong_password(client):
    assert client.post("/api/auth/login", json={"email": "admin@sprinterflow.local", "password": "x"}).status_code == 401


def test_protected_without_token(client):
    assert client.get("/api/loads").status_code == 401


def test_tampered_token_rejected(client, disp):
    bad = {"Authorization": disp["Authorization"][:-3] + "abc"}
    assert client.get("/api/loads", headers=bad).status_code == 401


def test_driver_cannot_see_loads_or_reports(client, driver):
    assert client.get("/api/loads", headers=driver).status_code == 403
    assert client.get("/api/reports/summary", headers=driver).status_code == 403


def test_only_admin_manages_users(client, disp, admin):
    assert client.get("/api/users", headers=disp).status_code == 403
    r = client.post("/api/users", headers=admin, json={"email": "new@sprinterflow.local", "full_name": "Новий",
                                                        "password": "password1", "role": "dispatcher"})
    assert r.status_code == 201
    dup = client.post("/api/users", headers=admin, json={"email": "new@sprinterflow.local", "full_name": "Новий",
                                                          "password": "password1", "role": "dispatcher"})
    assert dup.status_code == 409


# ---------- вантажі ----------
def test_create_load_computes_miles(client, disp):
    r = _new_load(client, disp)
    assert r.status_code == 201, r.text
    assert 650 < r.json()["loaded_miles"] < 720


def test_load_validation(client, disp):
    cities = client.get("/api/cities", headers=disp).json()
    r = _new_load(client, disp, delivery_city_id=cities[0]["id"], pickup_city_id=cities[0]["id"])
    assert r.status_code == 422
    r = _new_load(client, disp, weight_lb=-5)
    assert r.status_code == 422


def test_broker_mc_validation(client, disp):
    r = client.post("/api/brokers", headers=disp, json={"name": "Test", "mc_number": "12AB"})
    assert r.status_code == 422


# ---------- повний цикл рейсу ----------
def test_full_trip_lifecycle(client, disp, driver):
    load = _new_load(client, disp).json()
    cands = client.get(f"/api/loads/{load['id']}/candidates", headers=disp).json()
    best = cands[0]
    assert best["eligible"] and best["driver"]["full_name"] == "John Miller"   # водій уже в Чикаго
    scores = [c["score"] for c in cands if c["eligible"]]
    assert scores == sorted(scores, reverse=True)

    r = client.post(f"/api/loads/{load['id']}/book", headers=disp, json={"driver_id": best["driver"]["id"]})
    assert r.status_code == 201, r.text
    trip = r.json()
    assert trip["status"] == "booked" and trip["driver"]["status"] == "on_trip"
    assert client.get(f"/api/loads/{load['id']}", headers=disp).json()["status"] == "booked"

    # повторне бронювання заборонене
    assert client.post(f"/api/loads/{load['id']}/book", headers=disp,
                       json={"driver_id": best["driver"]["id"]}).status_code == 409

    tid = trip["id"]
    # стрибок через статус заборонений
    assert client.post(f"/api/trips/{tid}/status", headers=disp, json={"status": "delivered"}).status_code == 409
    assert client.post(f"/api/trips/{tid}/status", headers=disp, json={"status": "dispatched"}).status_code == 200
    # водій сам проходить етапи рейсу
    for s in ("at_pickup", "loaded", "in_transit", "delivered"):
        r = client.post(f"/api/trips/{tid}/status", headers=driver, json={"status": s})
        assert r.status_code == 200, r.text
    assert r.json()["driver"]["status"] == "available"
    assert r.json()["driver"]["current_city"]["name"] == "Atlanta"

    # водій не може закрити рейс; без POD не можна перейти далі
    assert client.post(f"/api/trips/{tid}/status", headers=driver, json={"status": "pod_received"}).status_code in (403, 409)
    assert client.post(f"/api/trips/{tid}/status", headers=disp, json={"status": "pod_received"}).status_code == 409

    files = {"file": ("pod.pdf", b"%PDF-1.4 test", "application/pdf")}
    r = client.post(f"/api/trips/{tid}/documents", headers=driver, data={"doc_type": "pod"}, files=files)
    assert r.status_code == 201, r.text
    doc_id = r.json()["id"]
    assert client.get(f"/api/trips/documents/{doc_id}", headers=disp).content == b"%PDF-1.4 test"

    assert client.post(f"/api/trips/{tid}/status", headers=disp, json={"status": "pod_received"}).status_code == 200
    r = client.post(f"/api/trips/{tid}/status", headers=disp, json={"status": "closed"})
    assert r.status_code == 200 and r.json()["closed_at"]
    assert len(r.json()["history"]) == 8


def test_book_rejects_unprofitable_load(client, disp):
    load = _new_load(client, disp, broker_rate="900").json()
    cands = client.get(f"/api/loads/{load['id']}/candidates", headers=disp).json()
    assert not any(c["eligible"] for c in cands)
    r = client.post(f"/api/loads/{load['id']}/book", headers=disp, json={"driver_id": cands[0]["driver"]["id"]})
    assert r.status_code == 409 and "маржа" in r.json()["detail"]


def test_cancel_trip_frees_driver_and_load(client, disp):
    load = _new_load(client, disp).json()
    best = client.get(f"/api/loads/{load['id']}/candidates", headers=disp).json()[0]
    trip = client.post(f"/api/loads/{load['id']}/book", headers=disp, json={"driver_id": best["driver"]["id"]}).json()
    r = client.post(f"/api/trips/{trip['id']}/status", headers=disp, json={"status": "cancelled", "comment": "брокер скасував"})
    assert r.status_code == 200
    assert r.json()["driver"]["status"] == "available"
    assert client.get(f"/api/loads/{load['id']}", headers=disp).json()["status"] == "new"


def test_driver_sees_only_own_trips(client, driver, disp):
    mine = client.get("/api/trips?status=closed", headers=driver).json()
    allt = client.get("/api/trips?status=closed", headers=disp).json()
    assert len(mine) < len(allt)
    own_id = client.get("/api/auth/me", headers=driver).json()["driver_id"]
    assert all(t["driver"]["id"] == own_id for t in mine)
    other = next(t for t in allt if t["driver"]["id"] != own_id)
    assert client.get(f"/api/trips/{other['id']}", headers=driver).status_code == 403


def test_upload_rejects_bad_type(client, disp):
    tid = client.get("/api/trips?active=true", headers=disp).json()[0]["id"]
    r = client.post(f"/api/trips/{tid}/documents", headers=disp, data={"doc_type": "pod"},
                    files={"file": ("virus.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 422


# ---------- звіти ----------
def test_reports_are_consistent(client, disp):
    s = client.get("/api/reports/summary", headers=disp).json()
    assert s["trips"] > 20
    assert abs(s["revenue"] - s["driver_pay"] - s["margin"]) < 0.01
    brokers = client.get("/api/reports/brokers", headers=disp).json()
    assert sum(b["trips"] for b in brokers) == s["trips"]
    assert abs(sum(b["margin"] for b in brokers) - s["margin"]) < 0.01


def test_csv_export(client, disp):
    r = client.get("/api/reports/trips.csv", headers=disp)
    assert r.status_code == 200 and "text/csv" in r.headers["content-type"]
    assert r.text.splitlines()[0].lstrip("\ufeff").startswith("Рейс;Вантаж;Брокер")

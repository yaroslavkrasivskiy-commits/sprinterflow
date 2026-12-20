"""Заповнення БД демонстраційними даними.

Запуск:  python -m app.seed          (додає дані, якщо БД порожня)
         python -m app.seed --reset  (видаляє всі таблиці і створює заново)
"""
import random
import sys
from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.database import Base, SessionLocal, engine
from app.models import Broker, City, Driver, Load, Trip, TripStatusHistory, User, Vehicle
from app.security import hash_password
from app.services import pricing
from app.services.geo import road_miles

CITIES = [
    ("Chicago", "IL", 41.8781, -87.6298), ("Indianapolis", "IN", 39.7684, -86.1581),
    ("Columbus", "OH", 39.9612, -82.9988), ("Detroit", "MI", 42.3314, -83.0458),
    ("Grand Rapids", "MI", 42.9634, -85.6681), ("Milwaukee", "WI", 43.0389, -87.9065),
    ("Minneapolis", "MN", 44.9778, -93.2650), ("St. Louis", "MO", 38.6270, -90.1994),
    ("Kansas City", "MO", 39.0997, -94.5786), ("Louisville", "KY", 38.2527, -85.7585),
    ("Nashville", "TN", 36.1627, -86.7816), ("Memphis", "TN", 35.1495, -90.0490),
    ("Atlanta", "GA", 33.7490, -84.3880), ("Charlotte", "NC", 35.2271, -80.8431),
    ("Raleigh", "NC", 35.7796, -78.6382), ("Richmond", "VA", 37.5407, -77.4360),
    ("Pittsburgh", "PA", 40.4406, -79.9959), ("Philadelphia", "PA", 39.9526, -75.1652),
    ("Newark", "NJ", 40.7357, -74.1724), ("Baltimore", "MD", 39.2904, -76.6122),
    ("Cleveland", "OH", 41.4993, -81.6944), ("Cincinnati", "OH", 39.1031, -84.5120),
    ("Dallas", "TX", 32.7767, -96.7970), ("Houston", "TX", 29.7604, -95.3698),
    ("San Antonio", "TX", 29.4241, -98.4936), ("Oklahoma City", "OK", 35.4676, -97.5164),
    ("Denver", "CO", 39.7392, -104.9903), ("Phoenix", "AZ", 33.4484, -112.0740),
    ("Jacksonville", "FL", 30.3322, -81.6557), ("Orlando", "FL", 28.5383, -81.3792),
    ("Birmingham", "AL", 33.5186, -86.8104), ("Laredo", "TX", 27.5036, -99.5075),
    ("Omaha", "NE", 41.2565, -95.9345), ("Des Moines", "IA", 41.5868, -93.6250),
    ("Toledo", "OH", 41.6528, -83.5379), ("Knoxville", "TN", 35.9606, -83.9207),
]

BROKERS = [
    ("Great Lakes Freight Partners", "MC-612345", "Mike Turner", "mike@glfp.example", 30),
    ("Southern Expedite Logistics", "MC-734512", "Laura Hayes", "laura@sel.example", 21),
    ("Midwest Rapid Brokerage", "MC-845623", "Kevin Brooks", "kevin@mrb.example", 30),
    ("Atlantic Hotshot Group", "MC-956734", "Sarah Collins", "sarah@ahg.example", 15),
    ("Prime Lane Logistics", "MC-567845", "David Moore", "david@pll.example", 45),
    ("Blue Ridge Freight", "MC-478956", "Emily Clark", "emily@brf.example", 30),
]

DRIVERS = [
    ("John Miller", "Chicago"), ("Carlos Ramirez", "Dallas"), ("Andriy Kovalenko", "Columbus"),
    ("Mark Johnson", "Atlanta"), ("Dmytro Shevchuk", "Indianapolis"), ("James Wilson", "Nashville"),
    ("Ivan Petrenko", "Detroit"), ("Robert Davis", "Charlotte"), ("Oleh Bondar", "St. Louis"),
    ("Michael Brown", "Houston"), ("Taras Melnyk", "Pittsburgh"), ("William Taylor", "Kansas City"),
]

# статуси історичних рейсів (від найстаріших до найсвіжіших)
HISTORY_FLOW = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received", "closed"]


def reset():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def run(db):
    rnd = random.Random(42)
    if db.scalar(select(User)):
        print("БД уже містить дані — пропускаю (використайте --reset)")
        return

    cities = [City(name=n, state=s, lat=la, lon=lo) for n, s, la, lo in CITIES]
    db.add_all(cities)
    db.flush()
    by_name = {c.name: c for c in cities}

    admin = User(email="admin@sprinterflow.local", full_name="Адміністратор системи",
                 role="admin", password_hash=hash_password("admin12345"))
    disp1 = User(email="dispatcher@sprinterflow.local", full_name="Ярослав Красівський",
                 role="dispatcher", password_hash=hash_password("disp12345"))
    disp2 = User(email="olena@sprinterflow.local", full_name="Олена Гнатюк",
                 role="dispatcher", password_hash=hash_password("disp12345"))
    db.add_all([admin, disp1, disp2])

    brokers = [Broker(name=n, mc_number=mc, contact_name=c, email=e, phone=f"+1 (312) 555-0{i:03d}",
                      payment_terms_days=t) for i, (n, mc, c, e, t) in enumerate(BROKERS, 101)]
    db.add_all(brokers)

    vehicles = []
    for i in range(len(DRIVERS)):
        high_roof = i % 3 != 2
        vehicles.append(Vehicle(
            unit_number=f"SV-{101 + i}",
            model="Mercedes-Benz Sprinter 170 High Roof" if high_roof else "Ford Transit 148 EL",
            cargo_length_in=170 if high_roof else 160,
            cargo_width_in=70 if high_roof else 68,
            cargo_height_in=79 if high_roof else 72,
            max_payload_lb=3500 if high_roof else 3200,
        ))
    db.add_all(vehicles)
    db.flush()

    drivers = []
    for i, (name, city) in enumerate(DRIVERS):
        d = Driver(full_name=name, phone=f"+1 (614) 555-{1200 + i:04d}",
                   email=f"{name.split()[0].lower()}@drivers.example",
                   home_city_id=by_name[city].id, current_city_id=by_name[city].id,
                   rate_per_mile=Decimal(rnd.choice(["1.45", "1.50", "1.55", "1.60", "1.65"])),
                   status="off_duty" if i == len(DRIVERS) - 1 else "available", vehicle_id=vehicles[i].id)
        drivers.append(d)
    db.add_all(drivers)
    db.flush()

    db.add(User(email="driver@sprinterflow.local", full_name=drivers[0].full_name, role="driver",
                driver_id=drivers[0].id, password_hash=hash_password("driver12345")))
    db.flush()

    now = datetime.now().replace(second=0, microsecond=0)

    def make_load(pickup, delivery, pickup_at, rate_per_mile, status="new"):
        miles = road_miles(pickup.lat, pickup.lon, delivery.lat, delivery.lon)
        hours = miles / 50 + 2
        load = Load(
            reference=f"{rnd.choice(['L', 'TQ', 'GL', 'EX'])}{rnd.randint(100000, 999999)}",
            broker_id=rnd.choice(brokers).id, source=rnd.choice(["DAT", "DAT", "DAT", "email", "phone"]),
            pickup_city_id=pickup.id, delivery_city_id=delivery.id, pickup_at=pickup_at,
            delivery_at=pickup_at + timedelta(hours=hours), loaded_miles=miles,
            weight_lb=rnd.choice([350, 600, 900, 1200, 1500, 2100, 2600]),
            pieces=rnd.randint(1, 6), length_in=rnd.choice([40, 48, 96]), width_in=40,
            height_in=rnd.choice([36, 48, 60]), broker_rate=Decimal(round(miles * rate_per_mile / 5) * 5),
            status=status, created_by_id=rnd.choice([disp1, disp2]).id,
            created_at=pickup_at - timedelta(hours=rnd.randint(2, 20)),
        )
        db.add(load)
        db.flush()
        return load

    # --- історичні рейси за останні 30 днів (для звітів) ---
    for day in range(30, 0, -1):
        for _ in range(rnd.randint(1, 3)):
            pickup, delivery = rnd.sample(cities, 2)
            if road_miles(pickup.lat, pickup.lon, delivery.lat, delivery.lon) < 150:
                continue
            pickup_at = now - timedelta(days=day, hours=rnd.randint(0, 10))
            load = make_load(pickup, delivery, pickup_at, rnd.uniform(1.95, 2.5), status="booked")
            driver = rnd.choice(drivers[:-1])
            deadhead = rnd.randint(0, 120)
            eco = pricing.calculate(load.broker_rate, driver.rate_per_mile, load.loaded_miles, deadhead)
            dispatcher = rnd.choice([disp1, disp2])
            cancelled = rnd.random() < 0.06
            final = "cancelled" if cancelled else ("closed" if day > 3 else rnd.choice(["delivered", "pod_received", "closed"]))
            booked_at = pickup_at - timedelta(hours=rnd.randint(1, 6))
            trip = Trip(load_id=load.id, driver_id=driver.id, vehicle_id=driver.vehicle_id,
                        dispatcher_id=dispatcher.id, deadhead_miles=deadhead, broker_rate=eco.broker_rate,
                        driver_pay=eco.driver_pay, margin_amount=eco.margin_amount,
                        margin_percent=eco.margin_percent, status=final, booked_at=booked_at)
            steps = ["booked", "dispatched", "cancelled"] if cancelled else HISTORY_FLOW[: HISTORY_FLOW.index(final) + 1]
            t = booked_at
            prev = None
            for s in steps:
                trip.history.append(TripStatusHistory(from_status=prev, to_status=s, changed_by_id=dispatcher.id,
                                                      changed_at=t))
                if s == "delivered":
                    trip.delivered_at = t
                if s == "closed":
                    trip.closed_at = t
                prev = s
                t += timedelta(hours=rnd.uniform(0.5, 6))
            if cancelled:
                load.status = "cancelled"
            db.add(trip)

    # --- активні рейси ---
    active_plan = [(drivers[1], "Dallas", "Memphis", "in_transit"), (drivers[3], "Atlanta", "Charlotte", "dispatched"),
                   (drivers[6], "Detroit", "Pittsburgh", "loaded")]
    for driver, a, b, status in active_plan:
        load = make_load(by_name[a], by_name[b], now - timedelta(hours=3), 2.3, status="booked")
        eco = pricing.calculate(load.broker_rate, driver.rate_per_mile, load.loaded_miles, 15)
        trip = Trip(load_id=load.id, driver_id=driver.id, vehicle_id=driver.vehicle_id, dispatcher_id=disp1.id,
                    deadhead_miles=15, broker_rate=eco.broker_rate, driver_pay=eco.driver_pay,
                    margin_amount=eco.margin_amount, margin_percent=eco.margin_percent, status=status,
                    booked_at=now - timedelta(hours=5))
        t, prev = now - timedelta(hours=5), None
        for s in HISTORY_FLOW[: HISTORY_FLOW.index(status) + 1]:
            trip.history.append(TripStatusHistory(from_status=prev, to_status=s, changed_by_id=disp1.id, changed_at=t))
            prev, t = s, t + timedelta(minutes=45)
        driver.status = "on_trip"
        db.add(trip)

    # --- нові вантажі з дошки DAT (ще не розподілені) ---
    open_routes = [("Chicago", "Atlanta", 2.15), ("Indianapolis", "Philadelphia", 2.3), ("Columbus", "Dallas", 2.05),
                   ("Nashville", "Newark", 2.4), ("St. Louis", "Denver", 1.85), ("Charlotte", "Chicago", 2.2),
                   ("Kansas City", "Columbus", 1.6), ("Houston", "Laredo", 2.6)]
    for i, (a, b, rpm) in enumerate(open_routes):
        make_load(by_name[a], by_name[b], now + timedelta(hours=6 + i * 3), rpm)

    db.commit()
    print("Демо-дані створено. Облікові записи:")
    print("  admin@sprinterflow.local / admin12345")
    print("  dispatcher@sprinterflow.local / disp12345")
    print("  driver@sprinterflow.local / driver12345")


if __name__ == "__main__":
    if "--reset" in sys.argv:
        reset()
    else:
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        run(session)

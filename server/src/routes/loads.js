// Вантажі: облік, підбір водія і бронювання рейсу.
const express = require("express");
const db = require("../db");
const S = require("../schemas");
const repo = require("../repo");
const matching = require("../services/matching");
const { roadMiles } = require("../services/geo");
const { authenticate, staffOnly } = require("../security");
const { HttpError, wrap, toDb } = require("../util");

const router = express.Router();
router.use(authenticate, staffOnly);

async function getLoad(id) {
  const load = await db("loads").where({ id }).first();
  if (!load) throw new HttpError(404, "Вантаж не знайдено");
  return load;
}

async function toRow(d) {
  if (!(await db("brokers").where({ id: d.broker_id }).first())) throw new HttpError(404, "Брокера не знайдено");
  const pickup = await db("cities").where({ id: d.pickup_city_id }).first();
  const delivery = await db("cities").where({ id: d.delivery_city_id }).first();
  if (!pickup || !delivery) throw new HttpError(404, "Місто не знайдено");
  return {
    ...d,
    pickup_at: toDb(d.pickup_at),
    delivery_at: toDb(d.delivery_at),
    loaded_miles: d.loaded_miles || roadMiles(pickup.lat, pickup.lon, delivery.lat, delivery.lon),
  };
}

/** Повний список водіїв зі статусом available у вигляді для алгоритму підбору. */
async function availableDrivers(trx = db) {
  return repo.drivers(trx, await trx("drivers").where({ status: "available" }));
}

router.get("/", wrap(async (req, res) => {
  const q = db("loads").select("loads.*").orderBy("loads.pickup_at", "desc");
  if (req.query.status) q.where("loads.status", req.query.status);
  if (req.query.broker_id) q.where("loads.broker_id", req.query.broker_id);
  if (req.query.q) {
    q.join("brokers", "brokers.id", "loads.broker_id")
      .where((w) => w.where("loads.reference", "like", `%${req.query.q}%`).orWhere("brokers.name", "like", `%${req.query.q}%`));
  }
  res.json(await repo.loads(db, await q));
}));

router.post("/", wrap(async (req, res) => {
  const row = await toRow(S.parse(S.load, req.body));
  const [id] = await db("loads").insert({ ...row, status: "new", created_by_id: req.user.id, created_at: toDb(new Date()) });
  res.status(201).json((await repo.loads(db, [await getLoad(id)]))[0]);
}));

router.get("/:id", wrap(async (req, res) => {
  res.json((await repo.loads(db, [await getLoad(req.params.id)]))[0]);
}));

router.put("/:id", wrap(async (req, res) => {
  const load = await getLoad(req.params.id);
  if (load.status !== "new") throw new HttpError(409, "Редагувати можна лише нерозподілений вантаж");
  await db("loads").where({ id: load.id }).update(await toRow(S.parse(S.load, req.body)));
  res.json((await repo.loads(db, [await getLoad(load.id)]))[0]);
}));

router.post("/:id/cancel", wrap(async (req, res) => {
  const load = await getLoad(req.params.id);
  if (load.status !== "new") throw new HttpError(409, "Скасувати можна лише нерозподілений вантаж; для рейсу змініть його статус");
  await db("loads").where({ id: load.id }).update({ status: "cancelled" });
  res.json((await repo.loads(db, [await getLoad(load.id)]))[0]);
}));

// GET /api/loads/:id/candidates — ранжований список водіїв з економікою і причинами відмови
router.get("/:id/candidates", wrap(async (req, res) => {
  const load = await repo.loadForMatching(db, await getLoad(req.params.id));
  res.json(matching.rank(load, await availableDrivers()));
}));

// POST /api/loads/:id/book — бронювання рейсу (одна транзакція)
router.post("/:id/book", wrap(async (req, res) => {
  const { driver_id } = S.parse(S.book, req.body);
  const tripId = await db.transaction(async (trx) => {
    const loadRow = await trx("loads").where({ id: req.params.id }).first();
    if (!loadRow) throw new HttpError(404, "Вантаж не знайдено");
    if (loadRow.status !== "new") throw new HttpError(409, "Вантаж уже розподілено або скасовано");
    const driverRow = await trx("drivers").where({ id: driver_id }).first();
    if (!driverRow) throw new HttpError(404, "Водія не знайдено");
    if (driverRow.status !== "available") throw new HttpError(409, "Водій зараз недоступний");

    // повторна перевірка на поточний момент: водія міг щойно забронювати інший диспетчер
    const [driver] = await repo.drivers(trx, [driverRow]);
    const cand = matching.evaluate(await repo.loadForMatching(trx, loadRow), driver);
    if (!cand.eligible) throw new HttpError(409, "Водій не підходить: " + cand.reasons.join("; "));

    const now = toDb(new Date());
    const e = cand.economics;
    const [id] = await trx("trips").insert({
      load_id: loadRow.id, driver_id: driverRow.id, vehicle_id: driverRow.vehicle_id, dispatcher_id: req.user.id,
      deadhead_miles: e.deadhead_miles, broker_rate: e.broker_rate, driver_pay: e.driver_pay,
      margin_amount: e.margin_amount, margin_percent: e.margin_percent, status: "booked", booked_at: now,
    });
    await trx("trip_status_history").insert({ trip_id: id, from_status: null, to_status: "booked",
      changed_by_id: req.user.id, changed_at: now, comment: "Рейс заброньовано" });
    await trx("loads").where({ id: loadRow.id }).update({ status: "booked" });
    await trx("drivers").where({ id: driverRow.id }).update({ status: "on_trip" });
    return id;
  });
  const trip = await db("trips").where({ id: tripId }).first();
  res.status(201).json((await repo.trips(db, [trip], { details: true }))[0]);
}));

module.exports = router;

// Довідники: користувачі, брокери, фургони, водії.
const express = require("express");
const db = require("../db");
const S = require("../schemas");
const repo = require("../repo");
const { authenticate, staffOnly, adminOnly, hashPassword } = require("../security");
const { HttpError, wrap } = require("../util");

const router = express.Router();
router.use(authenticate);

const isDuplicate = (e) => e && (e.code === "ER_DUP_ENTRY" || String(e.code).startsWith("SQLITE_CONSTRAINT_UNIQUE"));

async function getOr404(table, id, name) {
  const row = await db(table).where({ id }).first();
  if (!row) throw new HttpError(404, `${name} не знайдено`);
  return row;
}

async function saveUnique(fn, msg) {
  try { return await fn(); } catch (e) { if (isDuplicate(e)) throw new HttpError(409, msg); throw e; }
}

// ---------- користувачі (лише адміністратор) ----------
router.get("/users", adminOnly, wrap(async (_req, res) => {
  res.json((await db("users").orderBy(["role", "full_name"])).map(repo.userOut));
}));

router.post("/users", adminOnly, wrap(async (req, res) => {
  const d = S.parse(S.user, req.body);
  if (d.role === "driver") {
    if (!d.driver_id) throw new HttpError(422, "Для ролі «водій» вкажіть картку водія");
    await getOr404("drivers", d.driver_id, "Водія");
  }
  const [id] = await saveUnique(() => db("users").insert({
    email: d.email, full_name: d.full_name, role: d.role, password_hash: hashPassword(d.password),
    driver_id: d.role === "driver" ? d.driver_id : null, is_active: true,
  }), "Користувач з таким email уже існує");
  res.status(201).json(repo.userOut(await db("users").where({ id }).first()));
}));

router.patch("/users/:id/active", adminOnly, wrap(async (req, res) => {
  const user = await getOr404("users", req.params.id, "Користувача");
  const active = String(req.query.active) === "true";
  if (user.id === req.user.id && !active) throw new HttpError(409, "Не можна заблокувати власний обліковий запис");
  await db("users").where({ id: user.id }).update({ is_active: active });
  res.json(repo.userOut(await db("users").where({ id: user.id }).first()));
}));

// ---------- брокери ----------
router.get("/brokers", staffOnly, wrap(async (req, res) => {
  const q = db("brokers").orderBy("name");
  if (req.query.q) q.where((w) => w.where("name", "like", `%${req.query.q}%`).orWhere("mc_number", "like", `%${req.query.q}%`));
  res.json(await q);
}));

router.post("/brokers", staffOnly, wrap(async (req, res) => {
  const d = S.parse(S.broker, req.body);
  const [id] = await saveUnique(() => db("brokers").insert(d), "Брокер з таким MC-номером уже існує");
  res.status(201).json(await db("brokers").where({ id }).first());
}));

router.put("/brokers/:id", staffOnly, wrap(async (req, res) => {
  await getOr404("brokers", req.params.id, "Брокера");
  const d = S.parse(S.broker, req.body);
  await saveUnique(() => db("brokers").where({ id: req.params.id }).update(d), "Брокер з таким MC-номером уже існує");
  res.json(await db("brokers").where({ id: req.params.id }).first());
}));

// ---------- фургони ----------
router.get("/vehicles", staffOnly, wrap(async (_req, res) => {
  res.json((await db("vehicles").orderBy("unit_number")).map(repo.vehicleOut));
}));

router.post("/vehicles", staffOnly, wrap(async (req, res) => {
  const d = S.parse(S.vehicle, req.body);
  const [id] = await saveUnique(() => db("vehicles").insert(d), "Фургон з таким номером уже існує");
  res.status(201).json(repo.vehicleOut(await db("vehicles").where({ id }).first()));
}));

router.put("/vehicles/:id", staffOnly, wrap(async (req, res) => {
  await getOr404("vehicles", req.params.id, "Фургон");
  const d = S.parse(S.vehicle, req.body);
  await saveUnique(() => db("vehicles").where({ id: req.params.id }).update(d), "Фургон з таким номером уже існує");
  res.json(repo.vehicleOut(await db("vehicles").where({ id: req.params.id }).first()));
}));

// ---------- водії ----------
async function checkDriverRefs(d, driverId = 0) {
  await getOr404("cities", d.home_city_id, "Місто проживання");
  await getOr404("cities", d.current_city_id, "Поточне місто");
  if (d.vehicle_id) {
    await getOr404("vehicles", d.vehicle_id, "Фургон");
    const taken = await db("drivers").where({ vehicle_id: d.vehicle_id }).whereNot({ id: driverId }).first();
    if (taken) throw new HttpError(409, `Фургон уже закріплено за водієм ${taken.full_name}`);
  }
}

router.get("/drivers", staffOnly, wrap(async (req, res) => {
  const q = db("drivers").orderBy("full_name");
  if (req.query.status) q.where({ status: req.query.status });
  res.json(await repo.drivers(db, await q));
}));

router.get("/drivers/:id", wrap(async (req, res) => {
  if (req.user.role === "driver" && req.user.driver_id !== Number(req.params.id)) throw new HttpError(403, "Недостатньо прав доступу");
  const d = await getOr404("drivers", req.params.id, "Водія");
  res.json((await repo.drivers(db, [d]))[0]);
}));

router.post("/drivers", staffOnly, wrap(async (req, res) => {
  const d = S.parse(S.driver, req.body);
  await checkDriverRefs(d);
  const [id] = await db("drivers").insert(d);
  res.status(201).json((await repo.drivers(db, [await db("drivers").where({ id }).first()]))[0]);
}));

router.put("/drivers/:id", staffOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  await getOr404("drivers", id, "Водія");
  const d = S.parse(S.driver, req.body);
  await checkDriverRefs(d, id);
  const active = await db("trips").where({ driver_id: id })
    .whereIn("status", ["booked", "dispatched", "at_pickup", "loaded", "in_transit"]).first();
  if (active && d.status !== "on_trip") throw new HttpError(409, `Водій виконує рейс №${active.id}, статус змінити не можна`);
  await db("drivers").where({ id }).update(d);
  res.json((await repo.drivers(db, [await db("drivers").where({ id }).first()]))[0]);
}));

module.exports = router;

// Читання записів разом зі зв'язаними даними (місто, брокер, водій, фургон…) пакетними запитами.
const { TRANSITIONS } = require("./services/tripStatus");

const bool = (v) => v === true || v === 1 || v === "1";
const num = (v) => (v == null ? v : Number(v));
const iso = (s) => (s == null ? null : String(s).replace(" ", "T"));

async function byIds(db, table, ids) {
  const uniq = [...new Set(ids.filter((x) => x != null))];
  if (!uniq.length) return new Map();
  const rows = await db(table).whereIn("id", uniq);
  return new Map(rows.map((r) => [r.id, r]));
}

const cityOut = (c) => c && { id: c.id, name: c.name, state: c.state, lat: num(c.lat), lon: num(c.lon), label: `${c.name}, ${c.state}` };
const vehicleOut = (v) => v && { ...v, is_active: bool(v.is_active) };
const brokerOut = (b) => b && { ...b };
const userOut = (u) => u && { id: u.id, email: u.email, full_name: u.full_name, role: u.role, driver_id: u.driver_id, is_active: bool(u.is_active) };

async function drivers(db, rows) {
  const cities = await byIds(db, "cities", rows.flatMap((d) => [d.home_city_id, d.current_city_id]));
  const vehicles = await byIds(db, "vehicles", rows.map((d) => d.vehicle_id));
  return rows.map((d) => ({
    id: d.id, full_name: d.full_name, phone: d.phone, email: d.email,
    home_city: cityOut(cities.get(d.home_city_id)), current_city: cityOut(cities.get(d.current_city_id)),
    rate_per_mile: num(d.rate_per_mile), status: d.status, vehicle: vehicleOut(vehicles.get(d.vehicle_id)) || null,
  }));
}

async function loads(db, rows) {
  const brokers = await byIds(db, "brokers", rows.map((l) => l.broker_id));
  const cities = await byIds(db, "cities", rows.flatMap((l) => [l.pickup_city_id, l.delivery_city_id]));
  const trips = rows.length ? await db("trips").whereIn("load_id", rows.map((l) => l.id)).select("id", "load_id") : [];
  const tripByLoad = new Map(trips.map((t) => [t.load_id, t.id]));
  return rows.map((l) => ({
    id: l.id, reference: l.reference, broker: brokerOut(brokers.get(l.broker_id)), source: l.source,
    pickup_city: cityOut(cities.get(l.pickup_city_id)), delivery_city: cityOut(cities.get(l.delivery_city_id)),
    pickup_at: iso(l.pickup_at), delivery_at: iso(l.delivery_at), loaded_miles: l.loaded_miles,
    weight_lb: l.weight_lb, pieces: l.pieces, length_in: l.length_in, width_in: l.width_in, height_in: l.height_in,
    broker_rate: num(l.broker_rate), status: l.status, notes: l.notes, created_at: iso(l.created_at),
    trip_id: tripByLoad.get(l.id) ?? null,
  }));
}

async function trips(db, rows, { details = false } = {}) {
  if (!rows.length) return [];
  const loadRows = await db("loads").whereIn("id", rows.map((t) => t.load_id));
  const loadMap = new Map((await loads(db, loadRows)).map((l) => [l.id, l]));
  const driverRows = await db("drivers").whereIn("id", [...new Set(rows.map((t) => t.driver_id))]);
  const driverMap = new Map((await drivers(db, driverRows)).map((d) => [d.id, d]));
  const vehicles = await byIds(db, "vehicles", rows.map((t) => t.vehicle_id));
  const users = await byIds(db, "users", rows.map((t) => t.dispatcher_id));

  let history = new Map();
  let docs = new Map();
  if (details) {
    const ids = rows.map((t) => t.id);
    const h = await db("trip_status_history").whereIn("trip_id", ids).orderBy("id");
    const hu = await byIds(db, "users", h.map((x) => x.changed_by_id));
    for (const x of h) {
      if (!history.has(x.trip_id)) history.set(x.trip_id, []);
      history.get(x.trip_id).push({ from_status: x.from_status, to_status: x.to_status, changed_at: iso(x.changed_at),
        comment: x.comment, changed_by: userOut(hu.get(x.changed_by_id)) });
    }
    const d = await db("documents").whereIn("trip_id", ids).orderBy("id");
    for (const x of d) {
      if (!docs.has(x.trip_id)) docs.set(x.trip_id, []);
      docs.get(x.trip_id).push({ id: x.id, doc_type: x.doc_type, filename: x.filename, size_bytes: x.size_bytes, uploaded_at: iso(x.uploaded_at) });
    }
  }
  return rows.map((t) => ({
    id: t.id, load: loadMap.get(t.load_id), driver: driverMap.get(t.driver_id),
    vehicle: vehicleOut(vehicles.get(t.vehicle_id)), dispatcher: userOut(users.get(t.dispatcher_id)),
    deadhead_miles: t.deadhead_miles, broker_rate: num(t.broker_rate), driver_pay: num(t.driver_pay),
    margin_amount: num(t.margin_amount), margin_percent: num(t.margin_percent), status: t.status,
    booked_at: iso(t.booked_at), delivered_at: iso(t.delivered_at), closed_at: iso(t.closed_at),
    history: history.get(t.id) || [], documents: docs.get(t.id) || [], next_statuses: TRANSITIONS[t.status],
  }));
}

/** Вантаж у вигляді, потрібному для алгоритму підбору (з координатами міста завантаження). */
async function loadForMatching(db, loadRow) {
  const city = await db("cities").where({ id: loadRow.pickup_city_id }).first();
  return { ...loadRow, broker_rate: num(loadRow.broker_rate), pickup_city: cityOut(city) };
}

module.exports = { drivers, loads, trips, cityOut, vehicleOut, userOut, loadForMatching, bool };

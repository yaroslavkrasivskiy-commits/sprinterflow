// Звіти: підсумки за період, прибутковість брокерів, результати диспетчерів, CSV.
const COUNTED = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received", "closed"];

const period = (from, to) => [`${from} 00:00:00`, `${to} 23:59:59`];
const n = (v) => Number(v || 0);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 10000) / 100 : 0);

async function summary(db, from, to) {
  const [start, end] = period(from, to);
  const row = await db("trips").join("loads", "loads.id", "trips.load_id")
    .whereBetween("trips.booked_at", [start, end]).whereIn("trips.status", COUNTED)
    .first(
      db.raw("COUNT(trips.id) AS trips"), db.raw("SUM(trips.broker_rate) AS revenue"),
      db.raw("SUM(trips.driver_pay) AS pay"), db.raw("SUM(trips.margin_amount) AS margin"),
      db.raw("SUM(loads.loaded_miles) AS loaded"), db.raw("SUM(trips.deadhead_miles) AS deadhead"),
    );
  const cancelled = await db("trips").whereBetween("booked_at", [start, end]).where("status", "cancelled")
    .count({ c: "id" }).first();
  const revenue = Math.round(n(row.revenue) * 100) / 100;
  const margin = Math.round(n(row.margin) * 100) / 100;
  const loaded = n(row.loaded);
  const deadhead = n(row.deadhead);
  return {
    date_from: from, date_to: to,
    trips: n(row.trips), cancelled: n(cancelled.c),
    revenue, driver_pay: Math.round(n(row.pay) * 100) / 100, margin,
    margin_percent: pct(margin, revenue),
    loaded_miles: loaded, deadhead_miles: deadhead,
    deadhead_share: loaded + deadhead ? Math.round((deadhead / (loaded + deadhead)) * 1000) / 10 : 0,
  };
}

async function byBroker(db, from, to) {
  const [start, end] = period(from, to);
  const rows = await db("brokers")
    .join("loads", "loads.broker_id", "brokers.id").join("trips", "trips.load_id", "loads.id")
    .whereBetween("trips.booked_at", [start, end]).whereIn("trips.status", COUNTED)
    .groupBy("brokers.id", "brokers.name", "brokers.mc_number")
    .select("brokers.name", "brokers.mc_number",
      db.raw("COUNT(trips.id) AS trips"), db.raw("SUM(trips.broker_rate) AS revenue"),
      db.raw("SUM(trips.margin_amount) AS margin"), db.raw("SUM(loads.loaded_miles) AS miles"))
    .orderBy("margin", "desc");
  return rows.map((r) => ({
    broker: r.name, mc_number: r.mc_number, trips: n(r.trips),
    revenue: Math.round(n(r.revenue) * 100) / 100, margin: Math.round(n(r.margin) * 100) / 100,
    margin_percent: pct(n(r.margin), n(r.revenue)),
    avg_rpm: n(r.miles) ? Math.round((n(r.revenue) / n(r.miles)) * 100) / 100 : 0,
  }));
}

async function byDispatcher(db, from, to) {
  const [start, end] = period(from, to);
  const rows = await db("users").join("trips", "trips.dispatcher_id", "users.id")
    .whereBetween("trips.booked_at", [start, end]).whereIn("trips.status", COUNTED)
    .groupBy("users.id", "users.full_name")
    .select("users.full_name", db.raw("COUNT(trips.id) AS trips"),
      db.raw("SUM(trips.broker_rate) AS revenue"), db.raw("SUM(trips.margin_amount) AS margin"))
    .orderBy("margin", "desc");
  return rows.map((r) => ({
    dispatcher: r.full_name, trips: n(r.trips),
    revenue: Math.round(n(r.revenue) * 100) / 100, margin: Math.round(n(r.margin) * 100) / 100,
  }));
}

async function tripsCsv(db, from, to) {
  const [start, end] = period(from, to);
  const rows = await db("trips")
    .join("loads", "loads.id", "trips.load_id")
    .join("brokers", "brokers.id", "loads.broker_id")
    .join("cities as pc", "pc.id", "loads.pickup_city_id")
    .join("cities as dc", "dc.id", "loads.delivery_city_id")
    .join("drivers", "drivers.id", "trips.driver_id")
    .whereBetween("trips.booked_at", [start, end]).orderBy("trips.booked_at")
    .select("trips.id", "loads.reference", "brokers.name as broker", "pc.name as pn", "pc.state as ps",
      "dc.name as dn", "dc.state as ds", "drivers.full_name as driver", "loads.loaded_miles",
      "trips.deadhead_miles", "trips.broker_rate", "trips.driver_pay", "trips.margin_amount",
      "trips.margin_percent", "trips.status", "trips.booked_at");
  const esc = (v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const fixed = (v) => Number(v).toFixed(2);
  const lines = [["Рейс", "Вантаж", "Брокер", "Звідки", "Куди", "Водій", "Пробіг", "Порожній", "Ставка брокера",
    "Оплата водію", "Маржа", "Маржа %", "Статус", "Заброньовано"].join(";")];
  for (const r of rows) {
    lines.push([r.id, r.reference, r.broker, `${r.pn}, ${r.ps}`, `${r.dn}, ${r.ds}`, r.driver, r.loaded_miles,
      r.deadhead_miles, fixed(r.broker_rate), fixed(r.driver_pay), fixed(r.margin_amount), fixed(r.margin_percent),
      r.status, String(r.booked_at).slice(0, 16)].map(esc).join(";"));
  }
  return "\ufeff" + lines.join("\r\n") + "\r\n";  // BOM, щоб Excel правильно відкрив кирилицю
}

module.exports = { summary, byBroker, byDispatcher, tripsCsv, COUNTED };

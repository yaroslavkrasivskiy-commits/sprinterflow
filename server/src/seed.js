// Заповнення БД демонстраційними даними.
//   npm run seed           — додає дані, якщо БД порожня
//   npm run seed -- --reset — видаляє всі таблиці і створює заново
const db = require("./db");
const { createSchema, dropSchema } = require("./schema");
const { hashPassword } = require("./security");
const pricing = require("./services/pricing");
const { roadMiles } = require("./services/geo");
const { toDb } = require("./util");

const CITIES = [
  ["Chicago", "IL", 41.8781, -87.6298], ["Indianapolis", "IN", 39.7684, -86.1581],
  ["Columbus", "OH", 39.9612, -82.9988], ["Detroit", "MI", 42.3314, -83.0458],
  ["Grand Rapids", "MI", 42.9634, -85.6681], ["Milwaukee", "WI", 43.0389, -87.9065],
  ["Minneapolis", "MN", 44.9778, -93.265], ["St. Louis", "MO", 38.627, -90.1994],
  ["Kansas City", "MO", 39.0997, -94.5786], ["Louisville", "KY", 38.2527, -85.7585],
  ["Nashville", "TN", 36.1627, -86.7816], ["Memphis", "TN", 35.1495, -90.049],
  ["Atlanta", "GA", 33.749, -84.388], ["Charlotte", "NC", 35.2271, -80.8431],
  ["Raleigh", "NC", 35.7796, -78.6382], ["Richmond", "VA", 37.5407, -77.436],
  ["Pittsburgh", "PA", 40.4406, -79.9959], ["Philadelphia", "PA", 39.9526, -75.1652],
  ["Newark", "NJ", 40.7357, -74.1724], ["Baltimore", "MD", 39.2904, -76.6122],
  ["Cleveland", "OH", 41.4993, -81.6944], ["Cincinnati", "OH", 39.1031, -84.512],
  ["Dallas", "TX", 32.7767, -96.797], ["Houston", "TX", 29.7604, -95.3698],
  ["San Antonio", "TX", 29.4241, -98.4936], ["Oklahoma City", "OK", 35.4676, -97.5164],
  ["Denver", "CO", 39.7392, -104.9903], ["Phoenix", "AZ", 33.4484, -112.074],
  ["Jacksonville", "FL", 30.3322, -81.6557], ["Orlando", "FL", 28.5383, -81.3792],
  ["Birmingham", "AL", 33.5186, -86.8104], ["Laredo", "TX", 27.5036, -99.5075],
  ["Omaha", "NE", 41.2565, -95.9345], ["Des Moines", "IA", 41.5868, -93.625],
  ["Toledo", "OH", 41.6528, -83.5379], ["Knoxville", "TN", 35.9606, -83.9207],
];

const BROKERS = [
  ["Great Lakes Freight Partners", "MC-612345", "Mike Turner", "mike@glfp.example", 30],
  ["Southern Expedite Logistics", "MC-734512", "Laura Hayes", "laura@sel.example", 21],
  ["Midwest Rapid Brokerage", "MC-845623", "Kevin Brooks", "kevin@mrb.example", 30],
  ["Atlantic Hotshot Group", "MC-956734", "Sarah Collins", "sarah@ahg.example", 15],
  ["Prime Lane Logistics", "MC-567845", "David Moore", "david@pll.example", 45],
  ["Blue Ridge Freight", "MC-478956", "Emily Clark", "emily@brf.example", 30],
];

// ПІБ, місто, ставка $/миля
const DRIVERS = [
  ["John Miller", "Chicago", 1.45], ["Carlos Ramirez", "Dallas", 1.6], ["Andriy Kovalenko", "Columbus", 1.55],
  ["Mark Johnson", "Atlanta", 1.5], ["Dmytro Shevchuk", "Indianapolis", 1.5], ["James Wilson", "Nashville", 1.65],
  ["Ivan Petrenko", "Detroit", 1.55], ["Robert Davis", "Charlotte", 1.6], ["Oleh Bondar", "St. Louis", 1.45],
  ["Michael Brown", "Houston", 1.5], ["Taras Melnyk", "Pittsburgh", 1.6], ["William Taylor", "Kansas City", 1.55],
];

const FLOW = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received", "closed"];

// детермінований генератор випадкових чисел (mulberry32), щоб демо-дані були однаковими
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    uniform: (lo, hi) => lo + next() * (hi - lo),
    sample2: (arr) => { const i = Math.floor(next() * arr.length); let j = Math.floor(next() * (arr.length - 1)); if (j >= i) j += 1; return [arr[i], arr[j]]; },
  };
}

async function run({ reset = false, quiet = false } = {}) {
  if (reset) await dropSchema(db);
  await createSchema(db);
  if (await db("users").first()) { if (!quiet) console.log("БД уже містить дані — пропускаю (використайте --reset)"); return; }
  const r = rng(42);
  const H = 3_600_000;

  await db.transaction(async (trx) => {
    for (const [name, state, lat, lon] of CITIES) await trx("cities").insert({ name, state, lat, lon });
    const cities = await trx("cities").orderBy("id");
    const city = Object.fromEntries(cities.map((c) => [c.name, c]));

    const ins = async (table, row) => (await trx(table).insert(row))[0];
    const admin = await ins("users", { email: "admin@sprinterflow.local", full_name: "Адміністратор системи", role: "admin", password_hash: hashPassword("admin12345"), is_active: true });
    const disp1 = await ins("users", { email: "dispatcher@sprinterflow.local", full_name: "Ярослав Красівський", role: "dispatcher", password_hash: hashPassword("disp12345"), is_active: true });
    const disp2 = await ins("users", { email: "olena@sprinterflow.local", full_name: "Олена Гнатюк", role: "dispatcher", password_hash: hashPassword("disp12345"), is_active: true });
    void admin;

    const brokers = [];
    for (const [i, [name, mc, contact, email, terms]] of BROKERS.entries()) {
      brokers.push(await ins("brokers", { name, mc_number: mc, contact_name: contact, email, phone: `+1 (312) 555-0${101 + i}`, payment_terms_days: terms }));
    }

    const drivers = [];
    for (const [i, [name, cityName, rate]] of DRIVERS.entries()) {
      const high = i % 3 !== 2;
      const vehicle = await ins("vehicles", {
        unit_number: `SV-${101 + i}`, model: high ? "Mercedes-Benz Sprinter 170 High Roof" : "Ford Transit 148 EL",
        cargo_length_in: high ? 170 : 160, cargo_width_in: high ? 70 : 68, cargo_height_in: high ? 79 : 72,
        max_payload_lb: high ? 3500 : 3200, is_active: true,
      });
      const id = await ins("drivers", {
        full_name: name, phone: `+1 (614) 555-${String(1200 + i).padStart(4, "0")}`, email: `${name.split(" ")[0].toLowerCase()}@drivers.example`,
        home_city_id: city[cityName].id, current_city_id: city[cityName].id, rate_per_mile: rate,
        status: i === DRIVERS.length - 1 ? "off_duty" : "available", vehicle_id: vehicle,
      });
      drivers.push({ id, rate, vehicle });
    }
    await ins("users", { email: "driver@sprinterflow.local", full_name: DRIVERS[0][0], role: "driver", driver_id: drivers[0].id, password_hash: hashPassword("driver12345"), is_active: true });

    const now = new Date(); now.setSeconds(0, 0);
    const makeLoad = async (pickup, delivery, pickupAt, rpm, status) => {
      const miles = roadMiles(pickup.lat, pickup.lon, delivery.lat, delivery.lon);
      const row = {
        reference: `${r.pick(["L", "TQ", "GL", "EX"])}${r.int(100000, 999999)}`, broker_id: r.pick(brokers),
        source: r.pick(["DAT", "DAT", "DAT", "email", "phone"]), pickup_city_id: pickup.id, delivery_city_id: delivery.id,
        pickup_at: toDb(pickupAt), delivery_at: toDb(new Date(pickupAt.getTime() + (miles / 50 + 2) * H)), loaded_miles: miles,
        weight_lb: r.pick([350, 600, 900, 1200, 1500, 2100, 2600]), pieces: r.int(1, 6), length_in: r.pick([40, 48, 96]),
        width_in: 40, height_in: r.pick([36, 48, 60]), broker_rate: Math.round((miles * rpm) / 5) * 5, status,
        created_by_id: r.pick([disp1, disp2]), created_at: toDb(new Date(pickupAt.getTime() - r.int(2, 20) * H)),
      };
      return { id: await ins("loads", row), ...row };
    };
    const addTrip = async (load, driver, deadhead, dispatcher, status, bookedAt, stepsOverride) => {
      const e = pricing.calculate(load.broker_rate, driver.rate, load.loaded_miles, deadhead);
      const steps = stepsOverride || FLOW.slice(0, FLOW.indexOf(status) + 1);
      let t = bookedAt.getTime();
      const hist = [];
      let delivered = null; let closed = null; let prev = null;
      for (const s of steps) {
        hist.push({ from_status: prev, to_status: s, changed_by_id: dispatcher, changed_at: toDb(new Date(t)) });
        if (s === "delivered") delivered = toDb(new Date(t));
        if (s === "closed") closed = toDb(new Date(t));
        prev = s; t += r.uniform(0.5, 6) * H;
      }
      const id = await ins("trips", { load_id: load.id, driver_id: driver.id, vehicle_id: driver.vehicle, dispatcher_id: dispatcher,
        deadhead_miles: deadhead, broker_rate: e.broker_rate, driver_pay: e.driver_pay, margin_amount: e.margin_amount,
        margin_percent: e.margin_percent, status, booked_at: toDb(bookedAt), delivered_at: delivered, closed_at: closed });
      for (const h of hist) await trx("trip_status_history").insert({ trip_id: id, ...h });
    };

    // історичні рейси за останні 30 днів (для звітів)
    for (let day = 30; day >= 1; day -= 1) {
      const count = r.int(1, 3);
      for (let k = 0; k < count; k += 1) {
        const [a, b] = r.sample2(cities);
        if (roadMiles(a.lat, a.lon, b.lat, b.lon) < 150) continue;
        const pickupAt = new Date(now.getTime() - day * 24 * H - r.int(0, 10) * H);
        const load = await makeLoad(a, b, pickupAt, r.uniform(1.95, 2.5), "booked");
        const cancelled = r.next() < 0.06;
        const status = cancelled ? "cancelled" : day > 3 ? "closed" : r.pick(["delivered", "pod_received", "closed"]);
        if (cancelled) await trx("loads").where({ id: load.id }).update({ status: "cancelled" });
        await addTrip(load, r.pick(drivers.slice(0, -1)), r.int(0, 120), r.pick([disp1, disp2]), status,
          new Date(pickupAt.getTime() - r.int(1, 6) * H), cancelled ? ["booked", "dispatched", "cancelled"] : null);
      }
    }

    // активні рейси
    for (const [di, a, b, status] of [[1, "Dallas", "Memphis", "in_transit"], [3, "Atlanta", "Charlotte", "dispatched"], [6, "Detroit", "Pittsburgh", "loaded"]]) {
      const load = await makeLoad(city[a], city[b], new Date(now.getTime() - 3 * H), 2.3, "booked");
      await addTrip(load, drivers[di], 15, disp1, status, new Date(now.getTime() - 5 * H));
      await trx("drivers").where({ id: drivers[di].id }).update({ status: "on_trip" });
    }

    // нові вантажі з дошки DAT (ще не розподілені)
    const open = [["Chicago", "Atlanta", 2.15], ["Indianapolis", "Philadelphia", 2.3], ["Columbus", "Dallas", 2.05],
      ["Nashville", "Newark", 2.4], ["St. Louis", "Denver", 1.85], ["Charlotte", "Chicago", 2.2],
      ["Kansas City", "Columbus", 1.6], ["Houston", "Laredo", 2.6]];
    for (const [i, [a, b, rpm]] of open.entries()) {
      await makeLoad(city[a], city[b], new Date(now.getTime() + (6 + i * 3) * H), rpm, "new");
    }
  });

  if (!quiet) {
    console.log("Демо-дані створено. Облікові записи:");
    console.log("  admin@sprinterflow.local / admin12345");
    console.log("  dispatcher@sprinterflow.local / disp12345");
    console.log("  driver@sprinterflow.local / driver12345");
  }
}

module.exports = { run };

if (require.main === module) {
  run({ reset: process.argv.includes("--reset") })
    .then(() => db.destroy())
    .catch((e) => { console.error(e); process.exit(1); });
}

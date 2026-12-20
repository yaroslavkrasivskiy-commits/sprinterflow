// Інтеграційні тести REST API: ролі, вантажі, бронювання, статуси, документи, звіти.
require("./setup");
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const app = require("../src/app");
const db = require("../src/db");
const seed = require("../src/seed");

const http = () => request(app);
async function login(email, password) {
  const r = await http().post("/api/auth/login").send({ email, password });
  assert.equal(r.status, 200, r.text);
  return { Authorization: `Bearer ${r.body.access_token}` };
}
const H = {};

test.beforeEach(async () => {
  await seed.run({ reset: true, quiet: true });
  H.disp = await login("dispatcher@sprinterflow.local", "disp12345");
  H.admin = await login("admin@sprinterflow.local", "admin12345");
  H.driver = await login("driver@sprinterflow.local", "driver12345");
});
test.after(() => db.destroy());

async function newLoad(over = {}) {
  const cities = Object.fromEntries((await http().get("/api/cities").set(H.disp)).body.map((c) => [c.name, c.id]));
  const broker = (await http().get("/api/brokers").set(H.disp)).body[0].id;
  const pickup = new Date(Date.now() + 8 * 3600e3);
  return http().post("/api/loads").set(H.disp).send({ reference: "T-1001", broker_id: broker, source: "DAT",
    pickup_city_id: cities.Chicago, delivery_city_id: cities.Atlanta, pickup_at: pickup.toISOString(),
    delivery_at: new Date(pickup.getTime() + 15 * 3600e3).toISOString(), weight_lb: 900, broker_rate: 1500, ...over });
}

// ---------- автентифікація і ролі ----------
test("вхід з неправильним паролем → 401", async () => {
  const r = await http().post("/api/auth/login").send({ email: "admin@sprinterflow.local", password: "x" });
  assert.equal(r.status, 401);
});

test("запит без токена → 401", async () => assert.equal((await http().get("/api/loads")).status, 401));

test("змінений токен → 401", async () => {
  const bad = { Authorization: H.disp.Authorization.slice(0, -3) + "abc" };
  assert.equal((await http().get("/api/loads").set(bad)).status, 401);
});

test("водій не бачить вантажі та звіти → 403", async () => {
  assert.equal((await http().get("/api/loads").set(H.driver)).status, 403);
  assert.equal((await http().get("/api/reports/summary").set(H.driver)).status, 403);
});

test("керувати користувачами може лише адміністратор", async () => {
  assert.equal((await http().get("/api/users").set(H.disp)).status, 403);
  const body = { email: "new@sprinterflow.local", full_name: "Новий", password: "password1", role: "dispatcher" };
  assert.equal((await http().post("/api/users").set(H.admin).send(body)).status, 201);
  assert.equal((await http().post("/api/users").set(H.admin).send(body)).status, 409);
});

// ---------- вантажі ----------
test("пробіг вантажу рахується автоматично", async () => {
  const r = await newLoad();
  assert.equal(r.status, 201, r.text);
  assert.ok(r.body.loaded_miles > 650 && r.body.loaded_miles < 720);
});

test("валідація вантажу → 422", async () => {
  const cities = (await http().get("/api/cities").set(H.disp)).body;
  assert.equal((await newLoad({ pickup_city_id: cities[0].id, delivery_city_id: cities[0].id })).status, 422);
  assert.equal((await newLoad({ weight_lb: -5 })).status, 422);
});

test("валідація MC-номера брокера → 422", async () => {
  assert.equal((await http().post("/api/brokers").set(H.disp).send({ name: "Test", mc_number: "12AB" })).status, 422);
});

// ---------- повний цикл рейсу ----------
test("повний цикл рейсу від бронювання до закриття", async () => {
  const load = (await newLoad()).body;
  const cands = (await http().get(`/api/loads/${load.id}/candidates`).set(H.disp)).body;
  const best = cands[0];
  assert.equal(best.eligible, true);
  assert.equal(best.driver.full_name, "John Miller");
  const scores = cands.filter((c) => c.eligible).map((c) => c.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));

  let r = await http().post(`/api/loads/${load.id}/book`).set(H.disp).send({ driver_id: best.driver.id });
  assert.equal(r.status, 201, r.text);
  const tid = r.body.id;
  assert.equal(r.body.status, "booked");
  assert.equal((await http().get(`/api/loads/${load.id}`).set(H.disp)).body.status, "booked");
  assert.equal((await http().post(`/api/loads/${load.id}/book`).set(H.disp).send({ driver_id: best.driver.id })).status, 409);

  const status = (h, s) => http().post(`/api/trips/${tid}/status`).set(h).send({ status: s });
  assert.equal((await status(H.disp, "delivered")).status, 409);
  assert.equal((await status(H.disp, "dispatched")).status, 200);
  for (const s of ["at_pickup", "loaded", "in_transit", "delivered"]) {
    r = await status(H.driver, s);
    assert.equal(r.status, 200, r.text);
  }
  assert.equal(r.body.driver.status, "available");
  assert.equal(r.body.driver.current_city.name, "Atlanta");

  assert.ok([403, 409].includes((await status(H.driver, "pod_received")).status));
  assert.equal((await status(H.disp, "pod_received")).status, 409);

  r = await http().post(`/api/trips/${tid}/documents`).set(H.driver).field("doc_type", "pod").attach("file", Buffer.from("%PDF-1.4 test"), "pod.pdf");
  assert.equal(r.status, 201, r.text);
  const file = await http().get(`/api/trips/documents/${r.body.id}`).set(H.disp).buffer(true).parse((res, cb) => {
    const chunks = []; res.on("data", (c) => chunks.push(c)); res.on("end", () => cb(null, Buffer.concat(chunks)));
  });
  assert.equal(file.body.toString(), "%PDF-1.4 test");

  assert.equal((await status(H.disp, "pod_received")).status, 200);
  r = await status(H.disp, "closed");
  assert.equal(r.status, 200);
  assert.ok(r.body.closed_at);
  assert.equal(r.body.history.length, 8);
});

test("бронювання збиткового вантажу відхиляється", async () => {
  const load = (await newLoad({ broker_rate: 900 })).body;
  const cands = (await http().get(`/api/loads/${load.id}/candidates`).set(H.disp)).body;
  assert.ok(!cands.some((c) => c.eligible));
  const r = await http().post(`/api/loads/${load.id}/book`).set(H.disp).send({ driver_id: cands[0].driver.id });
  assert.equal(r.status, 409);
  assert.match(r.body.detail, /маржа/);
});

test("скасування рейсу звільняє водія і вантаж", async () => {
  const load = (await newLoad()).body;
  const best = (await http().get(`/api/loads/${load.id}/candidates`).set(H.disp)).body[0];
  const trip = (await http().post(`/api/loads/${load.id}/book`).set(H.disp).send({ driver_id: best.driver.id })).body;
  const r = await http().post(`/api/trips/${trip.id}/status`).set(H.disp).send({ status: "cancelled", comment: "брокер скасував" });
  assert.equal(r.status, 200);
  assert.equal(r.body.driver.status, "available");
  assert.equal((await http().get(`/api/loads/${load.id}`).set(H.disp)).body.status, "new");
});

test("водій бачить лише власні рейси", async () => {
  const mine = (await http().get("/api/trips?status=closed").set(H.driver)).body;
  const all = (await http().get("/api/trips?status=closed").set(H.disp)).body;
  assert.ok(mine.length < all.length);
  const me = (await http().get("/api/auth/me").set(H.driver)).body;
  assert.ok(mine.every((t) => t.driver.id === me.driver_id));
  const other = all.find((t) => t.driver.id !== me.driver_id);
  assert.equal((await http().get(`/api/trips/${other.id}`).set(H.driver)).status, 403);
});

test("файл .exe не приймається → 422", async () => {
  const tid = (await http().get("/api/trips?active=true").set(H.disp)).body[0].id;
  const r = await http().post(`/api/trips/${tid}/documents`).set(H.disp).field("doc_type", "pod").attach("file", Buffer.from("MZ"), "virus.exe");
  assert.equal(r.status, 422);
});

// ---------- звіти ----------
test("звіти узгоджені: дохід − оплата = маржа; сума за брокерами = загальна", async () => {
  const s = (await http().get("/api/reports/summary").set(H.disp)).body;
  assert.ok(s.trips > 20);
  assert.ok(Math.abs(s.revenue - s.driver_pay - s.margin) < 0.01);
  const brokers = (await http().get("/api/reports/brokers").set(H.disp)).body;
  assert.equal(brokers.reduce((a, b) => a + b.trips, 0), s.trips);
  assert.ok(Math.abs(brokers.reduce((a, b) => a + b.margin, 0) - s.margin) < 0.01);
});

test("експорт рейсів у CSV", async () => {
  const r = await http().get("/api/reports/trips.csv").set(H.disp);
  assert.equal(r.status, 200);
  assert.match(r.headers["content-type"], /text\/csv/);
  assert.ok(r.text.replace(/^\ufeff/, "").startsWith("Рейс;Вантаж;Брокер"));
});

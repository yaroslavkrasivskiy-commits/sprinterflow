// Модульні тести математичної моделі та алгоритмів.
require("./setup");
const test = require("node:test");
const assert = require("node:assert/strict");
const { haversineMiles, roadMiles } = require("../src/services/geo");
const pricing = require("../src/services/pricing");
const matching = require("../src/services/matching");
const { assertTransition } = require("../src/services/tripStatus");

test("відстань Чикаго — Атланта ≈ 588 миль", () => {
  const d = haversineMiles(41.8781, -87.6298, 33.749, -84.388);
  assert.ok(d > 580 && d < 595, `отримано ${d}`);
});

test("дорожня відстань = пряма × 1,17", () => {
  assert.equal(roadMiles(41.8781, -87.6298, 33.749, -84.388), Math.round(haversineMiles(41.8781, -87.6298, 33.749, -84.388) * 1.17));
});

test("еталонний приклад: $1500, 600 + 50 миль, $1,60/миля", () => {
  const e = pricing.calculate(1500, 1.6, 600, 50);
  assert.equal(e.total_miles, 650);
  assert.equal(e.driver_pay, 1040);
  assert.equal(e.margin_amount, 460);
  assert.equal(e.margin_percent, 30.67);
  assert.equal(e.broker_rpm, 2.5);
  assert.equal(e.max_driver_pay, 1350);
  assert.equal(e.meets_min_margin, true);
});

test("маржа нижче мінімуму", () => {
  const e = pricing.calculate(1000, 1.6, 600, 0);
  assert.equal(e.margin_percent, 4);
  assert.equal(e.meets_min_margin, false);
});

test("некоректні вхідні дані відхиляються", () => {
  assert.throws(() => pricing.calculate(1000, 1.6, 0, 0));
  assert.throws(() => pricing.calculate(0, 1.6, 100, 0));
});

const VAN = { cargo_length_in: 170, cargo_width_in: 70, cargo_height_in: 79, max_payload_lb: 3500, is_active: true };
for (const [l, w, h, ok, name] of [
  [48, 40, 48, true, "стандартний палет"], [96, 48, 60, true, "довгий палет"], [60, 160, 40, true, "лише з поворотом"],
  [180, 40, 40, false, "задовгий"], [48, 40, 85, false, "зависокий"],
]) {
  test(`габарити: ${name}`, () => assert.equal(matching.fitsDimensions({ length_in: l, width_in: w, height_in: h }, VAN), ok));
}

const load = (o = {}) => ({ pickup_city: { lat: 41.8781, lon: -87.6298 }, broker_rate: 1500, loaded_miles: 690, weight_lb: 900,
  length_in: 48, width_in: 40, height_in: 48, pickup_at: "2026-12-21 12:00:00", ...o });
const driver = (lat = 41.8781, lon = -87.6298, rate = 1.55, vehicle = VAN) => ({ current_city: { lat, lon }, rate_per_mile: rate, vehicle });
const NOW = new Date("2026-12-21T06:00:00");

test("водій у тому самому місті придатний", () => {
  const c = matching.evaluate(load(), driver(), NOW);
  assert.equal(c.eligible, true);
  assert.equal(c.deadhead_miles, 0);
  assert.ok(c.score > 0.5);
});

test("збираються всі причини відмови", () => {
  const c = matching.evaluate(load({ weight_lb: 4000, height_in: 90 }), driver(29.76, -95.37), NOW);
  const text = c.reasons.join(" ");
  for (const word of ["вага", "габарити", "порожній пробіг", "не встигає"]) assert.ok(text.includes(word), word);
});

test("низька маржа — водій непридатний", () => {
  const c = matching.evaluate(load({ broker_rate: 1100 }), driver(), NOW);
  assert.equal(c.eligible, false);
  assert.ok(c.reasons.some((r) => r.includes("маржа")));
});

test("ближчий водій має вищу оцінку", () => {
  const near = matching.evaluate(load(), driver(41.5, -87.6), NOW);
  const far = matching.evaluate(load(), driver(39.77, -86.16), NOW);
  assert.ok(near.score > far.score);
});

test("автомат статусів забороняє стрибок через етап", () => {
  const user = { role: "dispatcher" };
  assert.throws(() => assertTransition({ from: "booked", to: "delivered", user, tripDriverId: 1, hasPod: false }), /неможливий/);
  assert.doesNotThrow(() => assertTransition({ from: "booked", to: "dispatched", user, tripDriverId: 1, hasPod: false }));
});

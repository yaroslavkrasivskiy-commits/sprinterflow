// Алгоритм підбору водія для вантажу.
// Крок 1. Відбір кандидатів: водій вільний (available).
// Крок 2. Перевірка обмежень: вага ≤ вантажопідйомність; габарити вміщуються (з поворотом на 90°);
//         порожній пробіг D_dh ≤ D_max; водій встигає на завантаження D_dh / v ≤ t_pickup − t_now;
//         маржа M% ≥ M_min. Програма збирає ВСІ причини відмови.
// Крок 3. Інтегральна оцінка: S = w_m × M%/100 + w_d × (1 − D_dh / D_max).
// Крок 4. Сортування: придатні за спаданням S, непридатні — за зростанням D_dh.
const cfg = require("../config");
const pricing = require("./pricing");
const { roadMiles } = require("./geo");
const { fromDb } = require("../util");

function fitsDimensions(load, vehicle) {
  if (load.height_in > vehicle.cargo_height_in) return false;
  const straight = load.length_in <= vehicle.cargo_length_in && load.width_in <= vehicle.cargo_width_in;
  const rotated = load.width_in <= vehicle.cargo_length_in && load.length_in <= vehicle.cargo_width_in;
  return straight || rotated;
}

/**
 * load: { broker_rate, loaded_miles, weight_lb, length_in, width_in, height_in, pickup_at, pickup_city:{lat,lon} }
 * driver: { rate_per_mile, current_city:{lat,lon}, vehicle:{...}|null }
 */
function evaluate(load, driver, now = new Date()) {
  const from = driver.current_city;
  const to = load.pickup_city;
  const deadhead = roadMiles(from.lat, from.lon, to.lat, to.lon);
  const eco = pricing.calculate(load.broker_rate, driver.rate_per_mile, load.loaded_miles, deadhead);
  const hoursNeeded = deadhead / cfg.AVG_SPEED_MPH;
  const hoursLeft = (fromDb(load.pickup_at) - now) / 3_600_000;

  const reasons = [];
  const v = driver.vehicle;
  if (!v || !v.is_active) {
    reasons.push("немає активного фургона");
  } else {
    if (load.weight_lb > v.max_payload_lb) reasons.push(`вага ${load.weight_lb} lb > ${v.max_payload_lb} lb`);
    if (!fitsDimensions(load, v)) reasons.push("габарити не вміщуються в кузов");
  }
  if (deadhead > cfg.MAX_DEADHEAD_MILES) reasons.push(`порожній пробіг ${deadhead} mi > ${cfg.MAX_DEADHEAD_MILES} mi`);
  if (hoursNeeded > hoursLeft) {
    reasons.push(`не встигає на завантаження (${hoursNeeded.toFixed(1)} год > ${Math.max(hoursLeft, 0).toFixed(1)} год)`);
  }
  if (!eco.meets_min_margin) reasons.push(`маржа ${eco.margin_percent}% < ${cfg.MIN_MARGIN_PERCENT}%`);

  const score = cfg.WEIGHT_MARGIN * (eco.margin_percent / 100)
    + cfg.WEIGHT_DEADHEAD * (1 - Math.min(deadhead, cfg.MAX_DEADHEAD_MILES) / cfg.MAX_DEADHEAD_MILES);

  return {
    driver,
    deadhead_miles: deadhead,
    hours_to_pickup: Math.round(hoursNeeded * 10) / 10,
    economics: eco,
    score: Math.round(score * 10000) / 10000,
    eligible: reasons.length === 0,
    reasons,
  };
}

function rank(load, drivers, now = new Date()) {
  const list = drivers.map((d) => evaluate(load, d, now));
  list.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return a.eligible ? b.score - a.score : a.deadhead_miles - b.deadhead_miles;
  });
  return list;
}

module.exports = { fitsDimensions, evaluate, rank };

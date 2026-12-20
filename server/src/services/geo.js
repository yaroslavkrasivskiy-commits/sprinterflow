// Розрахунок відстаней між містами.
const { ROAD_FACTOR } = require("../config");

const EARTH_RADIUS_MILES = 3958.8;
const rad = (deg) => (deg * Math.PI) / 180;

/** Відстань по великому колу (формула гаверсинусів), милі. */
function haversineMiles(lat1, lon1, lat2, lon2) {
  const dPhi = rad(lat2 - lat1);
  const dLmb = rad(lon2 - lon1);
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLmb / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a));
}

/** Оцінка дорожньої відстані: пряма відстань × коефіцієнт звивистості доріг. */
function roadMiles(lat1, lon1, lat2, lon2) {
  return Math.round(haversineMiles(lat1, lon1, lat2, lon2) * ROAD_FACTOR);
}

module.exports = { haversineMiles, roadMiles };

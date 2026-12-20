// Розрахунок економіки рейсу (математична модель).
//   D_total  = D_loaded + D_dh
//   P_driver = r_driver × D_total
//   M        = R_broker − P_driver,   M% = M / R_broker × 100
//   RPM      = R_broker / D_loaded
//   P_max    = R_broker × (1 − M_min / 100)
const { MIN_MARGIN_PERCENT } = require("../config");
const { money } = require("../util");

function calculate(brokerRate, driverRatePerMile, loadedMiles, deadheadMiles, minMarginPercent = MIN_MARGIN_PERCENT) {
  if (!(loadedMiles > 0)) throw new Error("Завантажений пробіг має бути більшим за нуль");
  const rate = money(brokerRate);
  if (!(rate > 0)) throw new Error("Ставка брокера має бути більшою за нуль");

  const totalMiles = loadedMiles + deadheadMiles;
  // рахуємо в центах, щоб уникнути похибок чисел з плаваючою комою
  const payCents = Math.round(Math.round(Number(driverRatePerMile) * 100) * totalMiles);
  const rateCents = Math.round(rate * 100);
  const marginCents = rateCents - payCents;
  const marginPercent = Math.round((marginCents / rateCents) * 10000) / 100;

  return {
    loaded_miles: loadedMiles,
    deadhead_miles: deadheadMiles,
    total_miles: totalMiles,
    broker_rate: rate,
    driver_pay: payCents / 100,
    margin_amount: marginCents / 100,
    margin_percent: marginPercent,
    broker_rpm: money(rate / loadedMiles),
    max_driver_pay: money(rate * (1 - minMarginPercent / 100)),
    meets_min_margin: marginPercent >= minMarginPercent,
  };
}

module.exports = { calculate };

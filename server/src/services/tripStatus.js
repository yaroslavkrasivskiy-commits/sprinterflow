// Скінченний автомат статусів рейсу.
// booked → dispatched → at_pickup → loaded → in_transit → delivered → pod_received → closed
// Скасування (cancelled) — лише до завантаження вантажу.
const { HttpError } = require("../util");

const TRANSITIONS = {
  booked: ["dispatched", "cancelled"],
  dispatched: ["at_pickup", "cancelled"],
  at_pickup: ["loaded", "cancelled"],
  loaded: ["in_transit"],
  in_transit: ["delivered"],
  delivered: ["pod_received"],
  pod_received: ["closed"],
  closed: [],
  cancelled: [],
};

const DRIVER_ALLOWED = ["at_pickup", "loaded", "in_transit", "delivered"];

const LABELS = {
  booked: "Заброньовано", dispatched: "Відправлено водію", at_pickup: "На завантаженні",
  loaded: "Завантажено", in_transit: "В дорозі", delivered: "Доставлено",
  pod_received: "POD отримано", closed: "Закрито", cancelled: "Скасовано",
};

/** Перевіряє, чи дозволено перехід. Кидає HttpError з поясненням, якщо ні. */
function assertTransition({ from, to, user, tripDriverId, hasPod }) {
  if (!(to in TRANSITIONS)) throw new HttpError(422, `Невідомий статус: ${to}`);
  if (!TRANSITIONS[from].includes(to)) {
    throw new HttpError(409, `Перехід «${LABELS[from]}» → «${LABELS[to]}» неможливий`);
  }
  if (user.role === "driver" && (user.driver_id !== tripDriverId || !DRIVER_ALLOWED.includes(to))) {
    throw new HttpError(403, "Водій не може встановити цей статус");
  }
  if (to === "pod_received" && !hasPod) throw new HttpError(409, "Спершу завантажте документ POD");
}

module.exports = { TRANSITIONS, DRIVER_ALLOWED, LABELS, assertTransition };

// Форматування значень і довідники підписів.
export const money = (v) => (Number(v) < 0 ? "−$" : "$") + Math.abs(Number(v)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money0 = (v) => (Number(v) < 0 ? "−$" : "$") + Math.abs(Math.round(Number(v))).toLocaleString("en-US");
export const num = (v) => Number(v).toLocaleString("uk-UA");
export const dt = (v) => (v ? new Date(v).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
export const isoDate = (d) => d.toISOString().slice(0, 10);
export const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const ROLE = { admin: "Адміністратор", dispatcher: "Диспетчер", driver: "Водій" };
export const TRIP = {
  booked: ["Заброньовано", "info"], dispatched: ["Відправлено водію", "info"], at_pickup: ["На завантаженні", "warn"],
  loaded: ["Завантажено", "warn"], in_transit: ["В дорозі", "warn"], delivered: ["Доставлено", "ok"],
  pod_received: ["POD отримано", "ok"], closed: ["Закрито", "muted"], cancelled: ["Скасовано", "bad"],
};
export const FLOW = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received", "closed"];
export const LOAD = { new: ["Новий", "info"], booked: ["Заброньовано", "ok"], cancelled: ["Скасовано", "bad"], expired: ["Прострочено", "muted"] };
export const DRIVER = { available: ["Вільний", "ok"], on_trip: ["У рейсі", "warn"], off_duty: ["Не працює", "muted"] };
export const VEHICLE = { true: ["Активний", "ok"], false: ["Неактивний", "muted"] };
export const DOCS = { rate_con: "Rate Confirmation", bol: "BOL (накладна)", pod: "POD (підтвердження доставки)", photo: "Фото вантажу", invoice: "Рахунок" };

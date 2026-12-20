// Опис полів форм (для компонента FormModal).
import { DRIVER, ROLE, toLocalInput } from "./format.js";

export function loadFields(brokers, cities) {
  const c = cities.map((x) => [x.id, x.label]);
  const now = new Date(Date.now() + 4 * 3600e3);
  return [
    { row: 1, name: "reference", label: "Номер у брокера", required: true },
    { row: 1, name: "broker_id", label: "Брокер", type: "select", options: brokers.map((b) => [b.id, `${b.name} (${b.mc_number})`]), default: brokers[0]?.id },
    { row: 1, name: "source", label: "Джерело", type: "select", options: [["DAT", "DAT"], ["Truckstop", "Truckstop"], ["email", "Email"], ["phone", "Телефон"]], default: "DAT" },
    { row: 2, name: "pickup_city_id", label: "Звідки", type: "select", options: c, default: c[0]?.[0] },
    { row: 2, name: "pickup_at", label: "Час завантаження", type: "datetime-local", required: true, default: toLocalInput(now) },
    { row: 2, name: "delivery_city_id", label: "Куди", type: "select", options: c, default: c[1]?.[0] },
    { row: 2, name: "delivery_at", label: "Час доставки", type: "datetime-local", required: true, default: toLocalInput(new Date(now.getTime() + 14 * 3600e3)) },
    { row: 3, name: "broker_rate", label: "Ставка брокера, $", type: "number", step: 5, min: 1, required: true },
    { row: 3, name: "loaded_miles", label: "Пробіг, милі (порожньо = авто)", type: "number", min: 1 },
    { row: 3, name: "weight_lb", label: "Вага, lb", type: "number", min: 1, required: true, default: 800 },
    { row: 3, name: "pieces", label: "Місць", type: "number", min: 1, default: 1 },
    { row: 4, name: "length_in", label: "Довжина, in", type: "number", min: 1, default: 48 },
    { row: 4, name: "width_in", label: "Ширина, in", type: "number", min: 1, default: 40 },
    { row: 4, name: "height_in", label: "Висота, in", type: "number", min: 1, default: 48 },
    { row: 5, name: "notes", label: "Примітки", type: "textarea" },
  ];
}

export function loadInitial(l) {
  if (!l) return {};
  return { ...l, broker_id: l.broker.id, pickup_city_id: l.pickup_city.id, delivery_city_id: l.delivery_city.id,
    pickup_at: l.pickup_at.slice(0, 16), delivery_at: l.delivery_at.slice(0, 16) };
}

export function driverFields(cities, vehicles) {
  const c = cities.map((x) => [x.id, x.label]);
  return [
    { row: 1, name: "full_name", label: "ПІБ", required: true },
    { row: 1, name: "phone", label: "Телефон", required: true },
    { row: 1, name: "email", label: "Email", type: "email" },
    { row: 2, name: "home_city_id", label: "Місто проживання", type: "select", options: c, default: c[0]?.[0] },
    { row: 2, name: "current_city_id", label: "Поточне місто", type: "select", options: c, default: c[0]?.[0] },
    { row: 3, name: "rate_per_mile", label: "Ставка, $/миля", type: "number", step: 0.05, min: 0.1, required: true, default: "1.55" },
    { row: 3, name: "vehicle_id", label: "Фургон", type: "select", options: [["", "— без фургона —"], ...vehicles.map((v) => [v.id, `${v.unit_number} · ${v.model}`])] },
    { row: 3, name: "status", label: "Статус", type: "select", options: Object.entries(DRIVER).map(([k, [t]]) => [k, t]), default: "available" },
  ];
}

export const driverInitial = (d) => (d ? { ...d, home_city_id: d.home_city.id, current_city_id: d.current_city.id, vehicle_id: d.vehicle?.id ?? "" } : {});

export const brokerFields = [
  { row: 1, name: "name", label: "Назва компанії", required: true },
  { row: 1, name: "mc_number", label: "MC-номер", required: true, placeholder: "MC-123456" },
  { row: 2, name: "contact_name", label: "Контактна особа" },
  { row: 2, name: "email", label: "Email", type: "email" },
  { row: 2, name: "phone", label: "Телефон" },
  { row: 3, name: "payment_terms_days", label: "Термін оплати, днів", type: "number", min: 0, default: 30 },
  { row: 4, name: "notes", label: "Примітки", type: "textarea" },
];

export const vehicleFields = [
  { row: 1, name: "unit_number", label: "Номер", required: true },
  { row: 1, name: "model", label: "Модель", required: true, default: "Mercedes-Benz Sprinter 170" },
  { row: 2, name: "cargo_length_in", label: "Довжина, in", type: "number", required: true, default: 170 },
  { row: 2, name: "cargo_width_in", label: "Ширина, in", type: "number", required: true, default: 70 },
  { row: 2, name: "cargo_height_in", label: "Висота, in", type: "number", required: true, default: 79 },
  { row: 2, name: "max_payload_lb", label: "Вантажопідйомність, lb", type: "number", required: true, default: 3500 },
  { row: 3, name: "is_active", label: "Активний", type: "checkbox", default: true },
];

export function userFields(drivers) {
  return [
    { row: 1, name: "full_name", label: "Ім'я", required: true },
    { row: 1, name: "email", label: "Email", type: "email", required: true },
    { row: 1, name: "password", label: "Пароль (мін. 8 символів)", type: "password", minLength: 8, required: true },
    { row: 2, name: "role", label: "Роль", type: "select", options: Object.entries(ROLE), default: "dispatcher" },
    { row: 2, name: "driver_id", label: "Картка водія (для ролі «Водій»)", type: "select", options: [["", "—"], ...drivers.map((d) => [d.id, d.full_name])] },
  ];
}

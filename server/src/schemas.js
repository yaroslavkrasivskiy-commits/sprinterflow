// Схеми перевірки вхідних даних (zod). Некоректний запит → 422 з поясненням.
const { z } = require("zod");
const { HttpError } = require("./util");

const int = (min, max) => z.coerce.number().int().min(min).max(max);
const optStr = (max) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const email = z.string().trim().toLowerCase().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Некоректний email").max(120);

const login = z.object({ email: z.string().trim().toLowerCase(), password: z.string() });

const user = z.object({
  email,
  full_name: z.string().trim().min(2).max(120),
  password: z.string().min(8, "Пароль має містити щонайменше 8 символів"),
  role: z.enum(["admin", "dispatcher", "driver"]),
  driver_id: z.coerce.number().int().positive().optional().nullable(),
});

const broker = z.object({
  name: z.string().trim().min(2).max(120),
  mc_number: z.string().trim().regex(/^MC-?\d{5,8}$/, "MC-номер має вигляд MC-123456"),
  contact_name: optStr(120),
  email: z.union([email, z.literal(""), z.null()]).optional().transform((v) => v || null),
  phone: optStr(30),
  payment_terms_days: int(0, 120).default(30),
  notes: optStr(2000),
});

const vehicle = z.object({
  unit_number: z.string().trim().min(1).max(20),
  model: z.string().trim().min(1).max(80).default("Mercedes-Benz Sprinter 170"),
  cargo_length_in: int(1, 300),
  cargo_width_in: int(1, 120),
  cargo_height_in: int(1, 120),
  max_payload_lb: int(1, 10000),
  is_active: z.coerce.boolean().default(true),
});

const driver = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  email: z.union([email, z.literal(""), z.null()]).optional().transform((v) => v || null),
  home_city_id: z.coerce.number().int().positive(),
  current_city_id: z.coerce.number().int().positive(),
  rate_per_mile: z.coerce.number().positive().max(10),
  status: z.enum(["available", "on_trip", "off_duty"]).default("available"),
  vehicle_id: z.union([z.coerce.number().int().positive(), z.literal(""), z.null()]).optional()
    .transform((v) => (v === "" || v == null ? null : v)),
});

const load = z.object({
  reference: z.string().trim().min(1).max(40),
  broker_id: z.coerce.number().int().positive(),
  source: z.enum(["DAT", "Truckstop", "email", "phone"]).default("DAT"),
  pickup_city_id: z.coerce.number().int().positive(),
  delivery_city_id: z.coerce.number().int().positive(),
  pickup_at: z.coerce.date(),
  delivery_at: z.coerce.date(),
  loaded_miles: z.union([int(1, 5000), z.literal(""), z.null()]).optional().transform((v) => (v === "" ? null : v ?? null)),
  weight_lb: int(1, 10000),
  pieces: int(1, 100).default(1),
  length_in: int(1, 300).default(48),
  width_in: int(1, 120).default(40),
  height_in: int(1, 120).default(48),
  broker_rate: z.coerce.number().positive().max(100000),
  notes: optStr(2000),
}).refine((d) => d.pickup_city_id !== d.delivery_city_id, { message: "Місто завантаження і доставки не можуть збігатися" })
  .refine((d) => d.delivery_at > d.pickup_at, { message: "Доставка має бути пізніше за завантаження" });

const book = z.object({ driver_id: z.coerce.number().int().positive() });
const status = z.object({ status: z.string(), comment: z.string().max(255).optional().nullable() });

/** Перевіряє дані за схемою; при помилці кидає 422 з переліком причин. */
function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const msg = r.error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ");
    throw new HttpError(422, msg);
  }
  return r.data;
}

module.exports = { login, user, broker, vehicle, driver, load, book, status, parse };
